// Sealwork core: the cryptography of a delivery, shared by the browser app and the end-to-end scripts.
//
// A delivery is the work encrypted with AES-256-GCM under CK = SHAKE-256("sealwork-ck-v1" | K1 | K2).
//   K1 travels sealed with ML-KEM-1024 (+X25519, QoreSeal hybrid mode) to the client, the arbiter and the
//      freelancer's own key, inside the delivery itself.
//   K2 is only committed to on chain (keccak256). The freelancer is paid by revealing it, in the same transaction.
//      A copy sealed to the freelancer alone rides along so they can claim from any device.
// Neither half opens anything alone: K2 becomes public at payment, K1 stays under ML-KEM, so the ciphertext can
// sit in a public event log for decades without opening.
import { seal, open, recipientOf, sealKeysFromSeed } from '@qorechain/qoreseal';
import { shake256 } from '@qorechain/pqc';
import { keccak256, concat, toBytes, toHex, hexToBytes, bytesToHex } from 'viem';

export const CHAIN_ID = 'qorechain-diana';
const enc = new TextEncoder();
const dec = new TextDecoder();
const PURPOSE_K1 = 'sealwork-k1-v1';
const PURPOSE_K2 = 'sealwork-k2-v1';
const PURPOSE_NOTE = 'sealwork-review-note-v1';
export const SEAL_KEY_MESSAGE = 'Sealwork encryption key v1\n\nSigning this derives your Sealwork encryption keys. Only sign it on Sealwork.';

const subtle = globalThis.crypto.subtle;
const random = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

// ---------------------------------------------------------------- keys
export function sealKeysFrom(seed32) { return sealKeysFromSeed(seed32); }
/** seed for the encryption keys, from a deterministic wallet signature (or any 32+ secret bytes) */
export function seedFromSecret(bytes) { return shake256(concat([enc.encode('sealwork-seed-v1'), bytes]), 32); }
/** the bytes bound on chain: ML-KEM-1024 public key (1568) | X25519 public key (32) */
export function recipientBytes(keys) { const r = recipientOf(keys); return concat([r.mlkemPublicKey, r.x25519PublicKey]); }
export function recipientFromBytes(b) {
  const u = typeof b === 'string' ? hexToBytes(b) : b;
  if (u.length !== 1600) throw new Error('bad recipient key');
  return { mlkemPublicKey: u.slice(0, 1568), x25519PublicKey: u.slice(1568) };
}

// ---------------------------------------------------------------- delivery
const ck = (k1, k2) => shake256(concat([enc.encode('sealwork-ck-v1'), k1, k2]), 32);

async function aes(key, data, iv, decrypt = false) {
  const k = await subtle.importKey('raw', key, 'AES-GCM', false, [decrypt ? 'decrypt' : 'encrypt']);
  return new Uint8Array(await (decrypt ? subtle.decrypt : subtle.encrypt).call(subtle, { name: 'AES-GCM', iv }, k, data));
}

/** pack a file as name | type | bytes so the client gets it back as it was */
function packFile({ name, type, bytes }) {
  const head = enc.encode(JSON.stringify({ name, type, size: bytes.length }));
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, head.length);
  return concat([len, head, bytes]);
}
function unpackFile(u) {
  const n = new DataView(u.buffer, u.byteOffset).getUint32(0);
  const meta = JSON.parse(dec.decode(u.slice(4, 4 + n)));
  return { ...meta, bytes: u.slice(4 + n) };
}

/** length-prefixed fields: [u32 len][bytes]... */
function packFields(fields) { return concat(fields.flatMap((f) => { const l = new Uint8Array(4); new DataView(l.buffer).setUint32(0, f.length); return [l, f]; })); }
function unpackFields(u) {
  const out = [];
  for (let i = 0; i < u.length;) { const n = new DataView(u.buffer, u.byteOffset + i).getUint32(0); out.push(u.slice(i + 4, i + 4 + n)); i += 4 + n; }
  return out;
}

/**
 * Seal a file for a milestone.
 * @param file {name,type,bytes}
 * @param to {client, arbiter, self}: recipient keys ({mlkemPublicKey, x25519PublicKey})
 * @param ctx {jobId, milestone, version}: bound into the AES associated data
 */
export async function sealDelivery(file, to, ctx, preview = null) {
  const k1 = random(32), k2 = random(32), iv = random(12);
  const ad = enc.encode(`sealwork|${ctx.jobId}|${ctx.milestone}|${ctx.version}`);
  const body = await (async () => { const k = await subtle.importKey('raw', ck(k1, k2), 'AES-GCM', false, ['encrypt']); return new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: ad }, k, packFile(file))); })();
  const envK1 = seal({ chainId: CHAIN_ID, purpose: PURPOSE_K1, recipients: [to.client, to.arbiter, to.self], plaintext: k1 });
  const envK2self = seal({ chainId: CHAIN_ID, purpose: PURPOSE_K2, recipients: [to.self], plaintext: k2 });
  // the public preview rides in the envelope, so the delivery hash, and the freelancer's ML-DSA-87 receipt over it, cover it
  const envelope = packFields([enc.encode('sealwork-env-v1'), envK1, envK2self, ...(preview ? [enc.encode(JSON.stringify(preview))] : [])]);
  const ciphertext = concat([iv, body]);
  const keyPart = bytesToHex(k2);
  return { envelope, ciphertext, keyPart, keyCommit: keccak256(keyPart), delivery: deliveryHash(envelope, ciphertext) };
}

export function deliveryHash(envelope, ciphertext) { return keccak256(concat([keccak256(envelope), keccak256(ciphertext)])); }

function parseEnvelope(envelope) {
  const [tag, envK1, envK2self, pv] = unpackFields(typeof envelope === 'string' ? hexToBytes(envelope) : envelope);
  if (dec.decode(tag) !== 'sealwork-env-v1') throw new Error('not a Sealwork envelope');
  return { envK1, envK2self, pv };
}

/** the public preview the freelancer signed with the delivery: {name, type, size, note, kind: 'image'|'text'|'none', data} */
export function previewOf(envelope) {
  try { const { pv } = parseEnvelope(envelope); return pv ? JSON.parse(dec.decode(pv)) : null; } catch { return null; }
}

/** K1 as a recipient (client, arbiter or the freelancer) */
export function openK1(envelope, keys) { return open({ chainId: CHAIN_ID, purpose: PURPOSE_K1, envelope: parseEnvelope(envelope).envK1, keys }); }
/** K2 from the freelancer's own sealed copy */
export function openOwnK2(envelope, keys) { return bytesToHex(open({ chainId: CHAIN_ID, purpose: PURPOSE_K2, envelope: parseEnvelope(envelope).envK2self, keys })); }
/** the freelancer hands K2 to the arbiter in a dispute */
export function sealK2To(keyPart, recipient) { return seal({ chainId: CHAIN_ID, purpose: PURPOSE_K2, recipients: [recipient], plaintext: hexToBytes(keyPart) }); }
export function openSealedK2(env, keys) { return bytesToHex(open({ chainId: CHAIN_ID, purpose: PURPOSE_K2, envelope: typeof env === 'string' ? hexToBytes(env) : env, keys })); }

/** decrypt with both halves: K1 from your ML-KEM key, K2 from the chain (or from the freelancer, as arbiter) */
export async function openDelivery({ envelope, ciphertext, keyPart, keys, ctx }) {
  const k1 = openK1(envelope, keys);
  const ct = typeof ciphertext === 'string' ? hexToBytes(ciphertext) : ciphertext;
  const ad = enc.encode(`sealwork|${ctx.jobId}|${ctx.milestone}|${ctx.version}`);
  const k = await subtle.importKey('raw', ck(k1, hexToBytes(keyPart)), 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: ct.slice(0, 12), additionalData: ad }, k, ct.slice(12)));
  return unpackFile(plain);
}

/** what an outsider who harvested the chain can try: K2 is public after payment, K1 is not */
export async function tryWithoutK1({ ciphertext, keyPart, ctx }) {
  const ct = typeof ciphertext === 'string' ? hexToBytes(ciphertext) : ciphertext;
  const ad = enc.encode(`sealwork|${ctx.jobId}|${ctx.milestone}|${ctx.version}`);
  try {
    const k = await subtle.importKey('raw', ck(new Uint8Array(32), hexToBytes(keyPart)), 'AES-GCM', false, ['decrypt']);
    await subtle.decrypt({ name: 'AES-GCM', iv: ct.slice(0, 12), additionalData: ad }, k, ct.slice(12));
    return true;
  } catch { return false; }
}

export { aes, toHex, toBytes };

/** a rating's private note: sealed with ML-KEM-1024 to the freelancer (and the client's own copy); only they can read it */
export function sealNote(text, recipients) { return bytesToHex(seal({ chainId: CHAIN_ID, purpose: PURPOSE_NOTE, recipients, plaintext: new TextEncoder().encode(text) })); }
export function openNote(env, keys) { return new TextDecoder().decode(open({ chainId: CHAIN_ID, purpose: PURPOSE_NOTE, envelope: hexToBytes(env), keys })); }

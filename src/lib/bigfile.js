// Large sealed deliveries: the AES-256-GCM ciphertext is stored in parts off chain (Vercel Blob) and the chain
// stores a small manifest in its place: the part URLs, the total size and keccak256 of the whole ciphertext.
// The delivery hash, and so the freelancer's ML-DSA-87 receipt, cover the manifest; opening re-checks the hash.
import { keccak256, toHex, hexToBytes } from 'viem';

const MAGIC = 'SWX1';
const PART = 3.5 * 1024 * 1024;
export const ONCHAIN_MAX = 90 * 1024;   // smaller ciphertexts stay in calldata, as before
export const DELIVERY_MAX = 10 * 1024 * 1024;
const enc = new TextEncoder(), dec = new TextDecoder();
const asBytes = (x) => (typeof x === 'string' ? hexToBytes(x) : x);

export function manifestOf(ct) {
  const b = asBytes(ct);
  if (b.length > 4096 || dec.decode(b.slice(0, 4)) !== MAGIC) return null;
  try { return JSON.parse(dec.decode(b.slice(4))); } catch { return null; }
}

export async function storeCiphertext(ct, onProgress = () => {}) {
  const parts = [];
  for (let i = 0; i < ct.length; i += PART) {
    onProgress(i / ct.length);
    const r = await fetch('/api/upload?kind=part', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: ct.slice(i, i + PART) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Error(j.error || 'Uploading the sealed file failed.');
    parts.push(j.url);
  }
  onProgress(1);
  const m = { v: 1, n: ct.length, h: keccak256(ct), parts };
  return new Uint8Array([...enc.encode(MAGIC), ...enc.encode(JSON.stringify(m))]);
}

/** the real ciphertext: from calldata, or fetched from its parts and checked against the hash on chain */
export async function resolveCiphertext(ctOnChain) {
  const m = manifestOf(ctOnChain);
  if (!m) return asBytes(ctOnChain);
  const bufs = await Promise.all(m.parts.map(async (u) => {
    if (!/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(u)) throw new Error('Untrusted storage location in the delivery manifest.');
    const r = await fetch(u); if (!r.ok) throw new Error('Could not download the sealed file.');
    return new Uint8Array(await r.arrayBuffer());
  }));
  const all = new Uint8Array(m.n); let o = 0;
  for (const b of bufs) { all.set(b, o); o += b.length; }
  if (o !== m.n || keccak256(all) !== m.h) throw new Error('The downloaded file doesn’t match the hash on chain. It may have been tampered with.');
  return all;
}

export const sealedSize = (ctOnChain) => manifestOf(ctOnChain)?.n ?? (typeof ctOnChain === 'string' ? (ctOnChain.length - 2) / 2 : ctOnChain.length);
export { toHex };

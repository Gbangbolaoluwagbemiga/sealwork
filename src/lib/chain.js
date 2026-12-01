// Contract reads, event lookups and key handling for the app. The cryptography lives in ../core.js,
// QoreChain plumbing in ../net.js, wallets in ../wallet.js.
import { encodeFunctionData, decodeEventLog, formatEther, formatUnits, hexToBytes, keccak256 } from 'viem';
import * as C from '../core.js';
import { pub, kemKeyOf, FUSD, ERC20_ABI, scopeWindowsTo } from '../net.js';

import { abi, ADDRESS, DEPLOY, EXPLORER, txUrl, addrUrl, short } from './lite.js';
export { abi, ADDRESS, DEPLOY, EXPLORER, txUrl, addrUrl, short };
export const ZERO = '0x0000000000000000000000000000000000000000';
export const STATE = ['None', 'Open', 'Delivered', 'Accepted', 'Disputed', 'Ruled', 'Paid', 'Refunded'];
export { FUSD, ERC20_ABI };
scopeWindowsTo([ADDRESS]);

export const isUsd = (token) => !!token && token.toLowerCase() === FUSD.toLowerCase();
export const money = (token, v) => (isUsd(token) ? `${Number(formatUnits(v, 6)).toLocaleString(undefined, { maximumFractionDigits: 2 })} fUSD` : `${Number(formatEther(v)).toLocaleString(undefined, { maximumFractionDigits: 4 })} QOR`);

export const read = (functionName, args = []) => pub.readContract({ address: ADDRESS, abi, functionName, args });
export const sendTx = (W, functionName, args, value) => W.send({ to: ADDRESS, data: encodeFunctionData({ abi, functionName, args }), value });
export const eventsOf = (rc) => rc.logs.filter((l) => l.address.toLowerCase() === ADDRESS.toLowerCase()).map((l) => decodeEventLog({ abi, data: l.data, topics: l.topics }));

/** Public RPCs cap eth_getLogs at 10,000 blocks; the contract records the blocks that hold each thing. */
export async function logsInBlocks(blocks) {
  const uniq = [...new Set(blocks.map((b) => BigInt(b)))].filter((b) => b > 0n);
  const raw = (await Promise.all(uniq.map((b) => pub.getLogs({ address: ADDRESS, fromBlock: b, toBlock: b })))).flat();
  const out = [];
  for (const l of raw) { try { const d = decodeEventLog({ abi, data: l.data, topics: l.topics }); out.push({ name: d.eventName, args: d.args, transactionHash: l.transactionHash, blockNumber: l.blockNumber, logIndex: l.logIndex }); } catch { /* not ours */ } }
  return out.sort((x, y) => Number(x.blockNumber - y.blockNumber) || x.logIndex - y.logIndex);
}
export async function milestoneEvents(id, m) {
  const blocks = await read('milestoneBlocks', [id, BigInt(m)]);
  return (await logsInBlocks(blocks)).filter((e) => e.args.id === id && Number(e.args.milestone) === m);
}
export async function recipientOf(addr) {
  const b = await read('sealKeyBlock', [addr]);
  const last = (await logsInBlocks([b])).filter((e) => e.name === 'SealKeyBound' && e.args.account.toLowerCase() === addr.toLowerCase()).at(-1);
  if (!last) throw new Error(`${short(addr)} has no encryption key bound yet`);
  return C.recipientFromBytes(last.args.recipient);
}

/** titles carry the public brief after a blank line; the brief is checked against the terms hash stored at creation */
export function splitTitle(raw, terms) {
  const i = raw.indexOf('\n\n');
  const title = i < 0 ? raw : raw.slice(0, i);
  const brief = i < 0 ? '' : raw.slice(i + 2);
  return { title, brief, briefOk: !!brief && !!terms && keccak256(new TextEncoder().encode(brief)) === terms };
}
export const isOpenJob = (j) => j.freelancer.toLowerCase() === ZERO;

/** active arbiters from the on-chain registry */
export async function arbiters() {
  const [who, names, fees] = await read('arbiters');
  return who.map((a, i) => ({ address: a, name: names[i], feeBps: Number(fees[i]) }));
}
export async function applicants(id) {
  const [who, pitches] = await read('getApplicants', [BigInt(id)]);
  return who.map((a, i) => ({ address: a, pitch: pitches[i] }));
}

export async function openJobs() {
  const ids = [...(await read('openJobs'))].reverse();
  return Promise.all(ids.map(async (id) => {
    const [j, title, ms] = await Promise.all([read('jobs', [id]), read('titles', [id]), read('getMilestones', [id])]);
    return { id, client: j[0], freelancer: j[1], arbiter: j[2], review: Number(j[3]), terms: j[5], token: j[6], feeBps: Number(j[7]), ...splitTitle(title, j[5]), milestones: ms, total: ms.reduce((a, m) => a + m.amount, 0n) };
  }));
}

export async function loadJob(id) {
  const idn = BigInt(id);
  const [job, ms, title, createdBlock] = await Promise.all([read('jobs', [idn]), read('getMilestones', [idn]), read('titles', [idn]), read('createdBlock', [idn])]);
  const [client, freelancer, arbiter, review, , terms, token, feeBps] = job;
  const evs = await Promise.all(ms.map((_, i) => milestoneEvents(idn, i)));
  let createdTx = null;
  try { createdTx = (await logsInBlocks([createdBlock])).find((e) => e.name === 'JobCreated' && e.args.id === idn)?.transactionHash ?? null; } catch { /* fine */ }
  return { id: idn, client, freelancer, arbiter, review: Number(review), terms, token, feeBps: Number(feeBps), ...splitTitle(title, terms), milestones: ms, events: evs, createdTx };
}

export async function jobsOf(addr) {
  const ids = [...new Set(await read('jobsOf', [addr]))].reverse();
  return Promise.all(ids.map(async (id) => {
    const [j, title, ms] = await Promise.all([read('jobs', [id]), read('titles', [id]), read('getMilestones', [id])]);
    return { id, client: j[0], freelancer: j[1], arbiter: j[2], token: j[6], ...splitTitle(title, j[5]), milestones: ms, total: ms.reduce((a, m) => a + m.amount, 0n) };
  }));
}

export function roleIn(job, addr) {
  const me = addr?.toLowerCase();
  return me === job.client.toLowerCase() ? 'client' : me === job.freelancer.toLowerCase() ? 'freelancer' : me === job.arbiter.toLowerCase() ? 'arbiter' : 'viewer';
}

// ---------------------------------------------------------------- keys
const LS = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
export { LS };
const toHexStr = (u) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('');
const fromHexStr = (s) => Uint8Array.from(s.match(/../g).map((x) => parseInt(x, 16)));
const ZERO32 = '0x' + '0'.repeat(64);

/** This wallet's Sealwork encryption keys, checked against the key bound on chain. */
export async function identity(W, { derive = false } = {}) {
  const [ready, bound, reg] = await Promise.all([read('pqReady', [W.evm]).catch(() => false), read('sealKeyHash', [W.evm]), kemKeyOf(W.qor)]);
  const cacheKey = `sw-seed-${W.evm}`;
  let keys = null;
  const tryKeys = (seed) => { const k = C.sealKeysFrom(seed); return { k, hash: keccak256(C.recipientBytes(k)) }; };
  const cached = LS.get(cacheKey);
  if (cached) { const t = tryKeys(fromHexStr(cached)); if (bound === ZERO32 || t.hash === bound) keys = t.k; }
  if (!keys && (W.kind === 'demo' || W.kind === 'guest' || derive || bound !== ZERO32)) {
    const seed = C.seedFromSecret(await W.sealSecret());
    const t = tryKeys(seed);
    if (bound !== ZERO32 && t.hash !== bound) throw new Error('This wallet derived different encryption keys than the ones bound on chain. Use the device where you bound them.');
    keys = t.k;
    LS.set(cacheKey, toHexStr(seed));
  }
  const boundOk = !!keys && bound !== ZERO32 && keccak256(C.recipientBytes(keys)) === bound;
  const inRegistry = !!(reg?.registered && keys && C.toHex(reg.publicKey) === C.toHex(keys.mlkemPublicKey));
  return { ready, bound, boundOk, keys, registry: reg, inRegistry };
}

export async function bindKey(W, keys) {
  const r = C.recipientBytes(keys);
  const text = await read('sealKeyText', [keccak256(r)]);
  const sig = await signChecked(W, text);
  return sendTx(W, 'bindSealKey', [C.toHex(r), sig]);
}

export async function stats() {
  const n = Number(await read('jobCount'));
  return { jobs: n };
}

// QoreSign checks every ML-DSA-87 signature in the browser before it is sent, against the key the chain holds for the
// signer (precompile 0x0a02): a wrong key or a bad signature is caught here, for free, instead of as a reverted tx.
const KEY_ABI = [{ type: 'function', name: 'pqcKeyStatus', stateMutability: 'view', inputs: [{ type: 'address' }], outputs: [{ type: 'bool' }, { type: 'uint8' }, { type: 'bytes' }, { type: 'bool' }] }];
export async function signChecked(W, text) {
  const [sig, status, qs] = await Promise.all([W.signPq(text), pub.readContract({ address: '0x0000000000000000000000000000000000000a02', abi: KEY_ABI, functionName: 'pqcKeyStatus', args: [W.evm] }), import('@qorechain/qoresign')]);
  const [registered, , pk] = status;
  if (!registered) throw new Error('No ML-DSA-87 key registered for this address yet.');
  const ok = qs.pqVerify(hexToBytes(pk), qs.messagePqSignBytes('qorechain-diana', text), hexToBytes(sig));
  if (!ok) throw new Error('Your wallet’s ML-DSA-87 signature does not verify against the key registered on chain (checked with QoreSign before sending). Nothing was sent.');
  return sig;
}

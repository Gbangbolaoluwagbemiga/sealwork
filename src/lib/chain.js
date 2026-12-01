// Contract reads, event lookups and key handling for the app. The cryptography lives in ../core.js,
// QoreChain plumbing in ../net.js, wallets in ../wallet.js.
import { encodeFunctionData, decodeEventLog, formatEther, formatUnits, keccak256 } from 'viem';
import ART from '../../contracts/out/Sealwork.sol/Sealwork.json';
import DEP from '../../deployments/testnet.json';
import * as C from '../core.js';
import { pub, kemKeyOf, FUSD, ERC20_ABI, scopeWindowsTo } from '../net.js';

export const abi = ART.abi;
export const ADDRESS = DEP.Sealwork;
export const DEPLOY = DEP;
export const EXPLORER = 'https://explore.qore.network';
export const ZERO = '0x0000000000000000000000000000000000000000';
export const STATE = ['None', 'Open', 'Delivered', 'Accepted', 'Disputed', 'Ruled', 'Paid', 'Refunded'];
export { FUSD, ERC20_ABI };
scopeWindowsTo([ADDRESS]);

export const txUrl = (h) => `${EXPLORER}/tx/${h}`;
export const addrUrl = (a) => `${EXPLORER}/address/${a}`;
export const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');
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

export async function loadJob(id) {
  const idn = BigInt(id);
  const [job, ms, title, createdBlock] = await Promise.all([read('jobs', [idn]), read('getMilestones', [idn]), read('titles', [idn]), read('createdBlock', [idn])]);
  const [client, freelancer, arbiter, review, , terms, token] = job;
  const evs = await Promise.all(ms.map((_, i) => milestoneEvents(idn, i)));
  let createdTx = null;
  try { createdTx = (await logsInBlocks([createdBlock])).find((e) => e.name === 'JobCreated' && e.args.id === idn)?.transactionHash ?? null; } catch { /* fine */ }
  return { id: idn, client, freelancer, arbiter, review: Number(review), terms, token, title, milestones: ms, events: evs, createdTx };
}

export async function jobsOf(addr) {
  const ids = [...new Set(await read('jobsOf', [addr]))].reverse();
  return Promise.all(ids.map(async (id) => {
    const [j, title, ms] = await Promise.all([read('jobs', [id]), read('titles', [id]), read('getMilestones', [id])]);
    return { id, client: j[0], freelancer: j[1], arbiter: j[2], token: j[6], title, milestones: ms, total: ms.reduce((a, m) => a + m.amount, 0n) };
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
  if (!keys && (W.kind === 'demo' || derive || bound !== ZERO32)) {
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
  const sig = await W.signPq(text);
  return sendTx(W, 'bindSealKey', [C.toHex(r), sig]);
}

export async function stats() {
  const n = Number(await read('jobCount'));
  return { jobs: n };
}

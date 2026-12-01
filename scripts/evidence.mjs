// Read-only check of everything the README claims, straight from the QoreChain testnet. No keys needed.
//   npm run evidence
import fs from 'node:fs';
import { createPublicClient, http, defineChain, decodeEventLog, keccak256 } from 'viem';
import * as C from '../src/core.js';

const DEP = JSON.parse(fs.readFileSync(new URL('../deployments/testnet.json', import.meta.url)));
const { abi } = JSON.parse(fs.readFileSync(new URL('../contracts/out/Sealwork.sol/Sealwork.json', import.meta.url)));
const chain = defineChain({ id: 9800, name: 'QoreChain Diana', nativeCurrency: { name: 'QOR', symbol: 'QOR', decimals: 18 }, rpcUrls: { default: { http: ['https://evm-testnet.qore.host'] } } });
const pub = createPublicClient({ chain, transport: http() });
const address = DEP.Sealwork;
const read = (functionName, args = []) => pub.readContract({ address, abi, functionName, args });
let fails = 0;
const ok = (cond, label) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) fails++; };

console.log(`Sealwork ${address} on qorechain-diana (EVM ${await pub.getChainId()})\n`);
ok(((await pub.getCode({ address })) || '0x').length > 2, 'contract code is deployed');
ok((await read('msgDomain')) === '0x' + Buffer.from('qorechain-msg-v1|qorechain-diana|').toString('hex'), 'signatures are domain-bound to qorechain-diana');
const n = Number(await read('jobCount'));
ok(n > 0, `${n} jobs on chain`);
const [arbs, names] = await read('arbiters');
ok(arbs.length > 0, `arbiter registry lists ${arbs.length}: ${names.join(', ')}`);
for (const [role, a] of Object.entries(DEP.demo || {})) {
  ok(await read('pqReady', [a]), `${role} has an ML-DSA-87 key with proof of possession (precompile 0x0a02)`);
  ok((await read('sealKeyHash', [a])) !== '0x' + '0'.repeat(64), `${role} has an ML-KEM-1024 key bound by an ML-DSA-87 signature`);
}

// the demo faucet that funds Try-it-live guests still has QOR (each guest costs about 0.72 QOR with gas)
if (DEP.faucet?.qor) {
  const r = await (await fetch(`https://api-testnet.qore.host/cosmos/bank/v1beta1/balances/${DEP.faucet.qor}`)).json();
  const q = Number(r.balances?.find((b) => b.denom === 'uqor')?.amount ?? 0) / 1e6;
  ok(q >= 3, `demo faucet ${DEP.faucet.qor} holds ${q.toFixed(2)} QOR (about ${Math.floor(q / 0.72)} guest runs left; top up below 3)`);
}

// every transaction linked in the e2e report succeeded
const hashes = [...new Set(fs.readFileSync(new URL('../e2e-report.md', import.meta.url), 'utf8').match(/0x[0-9a-f]{64}/g) || [])];
let good = 0;
for (const h of hashes) { try { if ((await pub.getTransactionReceipt({ hash: h })).status === 'success') good++; } catch { /* missing */ } }
ok(good === hashes.length, `${good}/${hashes.length} transactions in e2e-report.md succeeded on chain`);

// harvest now, decrypt never: take the proof delivery and its revealed K2, try to open it without K1
const { id, milestone } = DEP.proof;
const blocks = await read('milestoneBlocks', [BigInt(id), BigInt(milestone)]);
const logs = (await Promise.all([...new Set(blocks)].map((b) => pub.getLogs({ address, fromBlock: b, toBlock: b })))).flat();
const evs = logs.map((l) => { try { return decodeEventLog({ abi, data: l.data, topics: l.topics }); } catch { return null; } }).filter((e) => e && e.args.id === BigInt(id) && Number(e.args.milestone) === milestone);
const d = evs.filter((e) => e.eventName === 'Delivered').at(-1);
const k = evs.find((e) => e.eventName === 'KeyReleased');
ok(!!d && !!k, `proof job ${id}: delivery (${(d?.args.ciphertext.length - 2) / 2} B ciphertext) and the K2 revealed at payment are public`);
if (d && k) {
  ok(keccak256(k.args.keyPart) === d.args.keyCommit, 'keccak256(K2 revealed at payment) equals the commitment made at delivery');
  ok(!(await C.tryWithoutK1({ ciphertext: d.args.ciphertext, keyPart: k.args.keyPart, ctx: { jobId: id, milestone, version: Number(d.args.version) } })), 'an attacker with the whole chain and K2 still cannot decrypt (K1 is under ML-KEM-1024)');
}
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed.');
process.exit(fails ? 1 : 0);

// Sets up the live target for the Q-Day Attacker page (no redeploy): three private accounts the public demo
// personas can't touch, a job with one disputed milestone (forged and replayed rulings aim here) and one open
// milestone (forged deliveries aim here), plus a genuine ruling on a second job whose signature the page replays.
// Mnemonics go to .env (gitignored) and are never printed.
import fs from 'node:fs';
import { encodeFunctionData, decodeEventLog, parseEther, keccak256 } from 'viem';
import { generateMnemonic } from '@qorechain/sdk';
import * as Q from './qore.mjs';
import * as C from '../src/core.js';

const ENV = new URL('../.env', import.meta.url);
for (const n of ['QDAY_CLIENT', 'QDAY_FREELANCER', 'QDAY_ARBITER']) {
  if (!new RegExp(`^${n}_MNEMONIC=`, 'm').test(fs.readFileSync(ENV, 'utf8'))) fs.appendFileSync(ENV, `\n${n}_MNEMONIC="${generateMnemonic()}"\n`);
}
const ART = JSON.parse(fs.readFileSync(new URL('../contracts/out/Sealwork.sol/Sealwork.json', import.meta.url)));
const abi = ART.abi;
const DEP = new URL('../deployments/testnet.json', import.meta.url);
const dep = JSON.parse(fs.readFileSync(DEP));
const address = dep.Sealwork;
Q.scopeWindowsTo([address]);
const read = (fn, args = []) => Q.pub.readContract({ address, abi, functionName: fn, args });
const call = (who, fn, args, value) => Q.evmSend(who, { to: address, data: encodeFunctionData({ abi, functionName: fn, args }), value });
const events = (rc) => rc.logs.filter((l) => l.address.toLowerCase() === address.toLowerCase()).map((l) => decodeEventLog({ abi, ...l }));

const owner = await Q.account('deployer');
const [cl, fr, ar] = await Promise.all(['qday_client', 'qday_freelancer', 'qday_arbiter'].map(Q.account));
const keys = {};
for (const a of [cl, fr, ar]) {
  if ((await Q.balance(a.cosmos)) < 800_000n) console.log(`fund ${a.name}: ${await Q.send(owner, a.cosmos, 1_500_000)}`);
  console.log(`${a.name} PQ key: ${await Q.ensureRegistered(a)}`);
  keys[a.name] = C.sealKeysFrom(C.seedFromSecret(Q.privBytes(a)));
  const r = C.recipientBytes(keys[a.name]);
  if ((await read('sealKeyHash', [a.evm])) !== keccak256(r)) { await call(a, 'bindSealKey', [C.toHex(r), Q.signPq(a, await read('sealKeyText', [keccak256(r)]))]); console.log(`${a.name} bound its ML-KEM key`); }
}
const rcp = (n) => C.recipientFromBytes(C.recipientBytes(keys[n]));
const now = BigInt(Math.floor(Date.now() / 1000));
const REVIEW = 30n * 86400n;
const mkJob = async (n, title) => events(await call(cl, 'createJob', ['0x0000000000000000000000000000000000000000', fr.evm, ar.evm, Array(n).fill(parseEther('0.01')), Array(n).fill(now + 60n * 86400n), REVIEW, keccak256('0x'), title], parseEther(String(0.01 * n)))).find((e) => e.eventName === 'JobCreated').args.id;
const deliverAndDispute = async (id) => {
  const d = await C.sealDelivery({ name: 'target.txt', type: 'text/plain', bytes: new TextEncoder().encode('Q-Day target delivery') }, { client: rcp('qday_client'), arbiter: rcp('qday_arbiter'), self: rcp('qday_freelancer') }, { jobId: Number(id), milestone: 0, version: 1 });
  await call(fr, 'deliver', [id, 0n, C.toHex(d.envelope), C.toHex(d.ciphertext), d.keyCommit, Q.signPq(fr, await read('deliveryText', [id, 0n, 1, d.delivery, d.keyCommit]))]);
  await call(cl, 'dispute', [id, 0n, 'Q-Day target: kept in dispute on purpose']);
  return d;
};
const target = await mkJob(2, 'Q-Day target (do not touch)');
await deliverAndDispute(target);
console.log(`target job ${target}: milestone 0 disputed, milestone 1 open`);
const source = await mkJob(1, 'Q-Day replay source');
const ds = await deliverAndDispute(source);
const rc = await call(ar, 'rule', [source, 0n, 5000, Q.signPq(ar, await read('rulingText', [source, 0n, ds.delivery, 5000]))]);
console.log(`replay source job ${source}: genuine 50/50 ruling ${rc.transactionHash}`);
dep.qday = { target: Number(target), client: cl.evm, freelancer: fr.evm, arbiter: ar.evm, replay: { id: Number(source), tx: rc.transactionHash, bps: 5000 } };
fs.writeFileSync(DEP, JSON.stringify(dep, null, 2));
console.log('wrote deployments/testnet.json qday');
process.exit(0);

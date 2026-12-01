// Deploy Sealwork to the QoreChain testnet (if needed) and run the whole story on chain with real ML-DSA-87 signatures
// checked by the 0x0a01 precompile and real ML-KEM-1024 envelopes. Writes deployments/testnet.json and e2e-report.md.
//   node scripts/e2e.mjs            deploy if missing, then run
//   node scripts/e2e.mjs --setup    only register and fund the accounts
import fs from 'node:fs';
import { encodeFunctionData, encodeDeployData, decodeEventLog, parseEther, formatEther, keccak256 } from 'viem';
import * as Q from './qore.mjs';
import * as C from '../src/core.js';

const ART = JSON.parse(fs.readFileSync(new URL('../contracts/out/Sealwork.sol/Sealwork.json', import.meta.url)));
const abi = ART.abi;
const DEP = new URL('../deployments/testnet.json', import.meta.url);
const log = [];
const say = (s) => { console.log(s); log.push(s); };
const tx = (h) => `[${h.slice(0, 10)}…](https://explore.qore.network/tx/${h})`;

const dep = await Q.account('deployer');
const [client, dev, arb] = await Promise.all(['client', 'freelancer', 'arbiter'].map(Q.account));

// 1. accounts: fund from the deployer, register ML-DSA-87 keys
say(`deployer ${dep.cosmos} balance ${Number(await Q.balance(dep.cosmos)) / 1e6} QOR`);
await Q.ensureRegistered(dep).then((r) => say(`deployer PQ key: ${r}`));
for (const a of [client, dev, arb]) {
  if ((await Q.balance(a.cosmos)) < 3_000_000n) say(`fund ${a.name}: ${await Q.send(dep, a.cosmos, 8_000_000)}`);
  say(`${a.name} PQ key: ${await Q.ensureRegistered(a)}`);
}
{
  const depUsd = await Q.pub.readContract({ address: Q.FUSD, abi: Q.ERC20_ABI, functionName: 'balanceOf', args: [dep.evm] });
  const cUsd = await Q.pub.readContract({ address: Q.FUSD, abi: Q.ERC20_ABI, functionName: 'balanceOf', args: [client.evm] });
  if (cUsd < 250_000000n && depUsd >= 300_000000n) say(`fund client with 300 fUSD: ${await Q.sendDenom(dep, client.cosmos, `erc20:${Q.FUSD}`, 300_000000)}`);
}
if (process.argv.includes('--setup')) process.exit(0);

// 2. deploy once
const prevDep = fs.existsSync(DEP) ? JSON.parse(fs.readFileSync(DEP)) : null;
let address = process.argv.includes('--redeploy') ? null : prevDep?.Sealwork;
if (!address || (await Q.pub.getCode({ address })) === undefined) {
  const rc = await Q.evmSend(dep, { data: encodeDeployData({ abi, bytecode: ART.bytecode.object, args: ['qorechain-diana'] }), gas: 6_000_000n });
  address = rc.contractAddress;
  fs.mkdirSync(new URL('../deployments/', import.meta.url), { recursive: true });
  fs.writeFileSync(DEP, JSON.stringify({ chainId: 9800, network: 'qorechain-diana', Sealwork: address, deployTx: rc.transactionHash, block: Number(rc.blockNumber), ...(prevDep?.Sealwork && prevDep.Sealwork !== address ? { previous: [prevDep.Sealwork, ...(prevDep.previous || [])] } : {}) }, null, 2));
  say(`deployed Sealwork at ${address} ${tx(rc.transactionHash)}`);
} else say(`Sealwork at ${address}`);

Q.scopeWindowsTo([address]); // later windows are scoped to the contract that checks our ML-DSA-87 signatures
const read = (fn, args = []) => Q.pub.readContract({ address, abi, functionName: fn, args });
const call = async (who, fn, args, value) => {
  const rc = await Q.evmSend(who, { to: address, data: encodeFunctionData({ abi, functionName: fn, args }), value });
  return rc;
};
const call2 = (who, to, abi2, fn, args) => Q.evmSend(who, { to, data: encodeFunctionData({ abi: abi2, functionName: fn, args }) });
const events = (rc) => rc.logs.filter((l) => l.address.toLowerCase() === address.toLowerCase()).map((l) => decodeEventLog({ abi, ...l }));

for (const a of [dep, client, dev, arb]) say(`${a.name} pqReady on chain (0x0a02): ${await read('pqReady', [a.evm])}`);

// 3. each party binds an ML-KEM-1024 encryption key with an ML-DSA-87 signature
const keysOf = {};
for (const a of [client, dev, arb]) {
  const keys = C.sealKeysFrom(C.seedFromSecret(Q.privBytes(a))); // demo accounts: seed from the account key; the app uses a wallet signature
  keysOf[a.name] = keys;
  const r = C.recipientBytes(keys);
  if ((await read('sealKeyHash', [a.evm])) === keccak256(r)) { say(`${a.name} encryption key already bound`); continue; }
  const sig = Q.signPq(a, await read('sealKeyText', [keccak256(r)]));
  const rc = await call(a, 'bindSealKey', [C.toHex(r), sig]);
  say(`${a.name} bound its ML-KEM-1024 key, ML-DSA-87 signature verified on chain ${tx(rc.transactionHash)} (gas ${rc.gasUsed})`);
}
// ...and publishes the same ML-KEM-1024 key in QoreChain's official KEM registry, so any app can seal to it
for (const a of [client, dev, arb]) {
  const r = await Q.registerKem(a, keysOf[a.name].mlkemPublicKey);
  say(`${a.name} ML-KEM-1024 key in the QoreChain KEM registry: ${r === 'already' ? 'already registered' : tx(r)}`);
}
const rcp = (n) => C.recipientFromBytes(C.recipientBytes(keysOf[n]));

// 3b. Ngozi offers to arbitrate: the registry needs her ML-DSA-87 key (0x0a02) and her bound ML-KEM key
{
  const info = await read('arbiterInfo', [arb.evm]);
  if (!info[2]) { const r = await call(arb, 'registerArbiter', ['Ngozi · Sealwork demo arbiter', 100]); say(`arbiter registered on chain: Ngozi, 1% fee on disputed milestones ${tx(r.transactionHash)}`); }
  else say('Ngozi already in the arbiter registry');
}

// 4. client funds a two-milestone job
const now = BigInt(Math.floor(Date.now() / 1000));
const usdBal = await Q.pub.readContract({ address: Q.FUSD, abi: Q.ERC20_ABI, functionName: 'balanceOf', args: [client.evm] });
const useUsd = usdBal >= 250_000000n;
const brief = keccak256(new TextEncoder().encode('Brief: brand kit, logo in SVG and PNG, 3 colourways.'));
const dues = [now + 86400n, now + 172800n];
let rc;
if (useUsd) {
  const a = await call2(client, Q.FUSD, Q.ERC20_ABI, 'approve', [address, 250_000000n]);
  say(`client approved 250 fUSD ${tx(a.transactionHash)}`);
  rc = await call(client, 'createJob', [Q.FUSD, dev.evm, arb.evm, [150_000000n, 100_000000n], dues, 120n, brief, 'Brand kit for a Lagos bakery']);
} else {
  rc = await call(client, 'createJob', ['0x0000000000000000000000000000000000000000', dev.evm, arb.evm, [parseEther('0.6'), parseEther('0.4')], dues, 120n, brief, 'Brand kit for a Lagos bakery'], parseEther('1'));
}
const unit = useUsd ? 'fUSD' : 'QOR';
const fmt = (v) => (useUsd ? (Number(v) / 1e6).toFixed(2) : formatEther(v));
const id = events(rc).find((e) => e.eventName === 'JobCreated').args.id;
say(`job ${id} created, ${useUsd ? '250 fUSD' : '1 QOR'} escrowed ${tx(rc.transactionHash)}`);

// 5. milestone 0: deliver, accept, claim (payment and key in one transaction), client opens the file
const file = { name: 'brand-kit-v1.txt', type: 'text/plain', bytes: new TextEncoder().encode('Sealwork e2e deliverable: logo.svg, palette.pdf, usage-guide.md\n'.repeat(40)) };
const previewFor = (f, note) => ({ v: 1, name: f.name, type: f.type, size: f.bytes.length, note, kind: 'text', data: new TextDecoder().decode(f.bytes).split('\n').slice(0, 2).join('\n') });
const deliverIt = async (m, f, note = 'Logo files and the palette, as listed in the brief.') => {
  const ms = await read('getMilestones', [id]);
  const version = ms[m].deliveries + 1;
  const d = await C.sealDelivery(f, { client: rcp('client'), arbiter: rcp('arbiter'), self: rcp('freelancer') }, { jobId: Number(id), milestone: m, version }, previewFor(f, note));
  const sig = Q.signPq(dev, await read('deliveryText', [id, BigInt(m), version, d.delivery, d.keyCommit]));
  const r = await call(dev, 'deliver', [id, BigInt(m), C.toHex(d.envelope), C.toHex(d.ciphertext), d.keyCommit, sig]);
  say(`milestone ${m} delivered (v${version}): ${d.ciphertext.length} B ciphertext + ${d.envelope.length} B ML-KEM envelope in the event log, receipt signed with ML-DSA-87 ${tx(r.transactionHash)} (gas ${r.gasUsed})`);
  return { ...d, version, rc: r };
};
const deliverIt2 = async (jid) => {
  const d = await C.sealDelivery({ name: 'attack.txt', type: 'text/plain', bytes: new TextEncoder().encode('x'.repeat(200)) }, { client: rcp('client'), arbiter: rcp('arbiter'), self: rcp('freelancer') }, { jobId: Number(jid), milestone: 0, version: 1 });
  const sig = Q.signPq(dev, await read('deliveryText', [jid, 0n, 1, d.delivery, d.keyCommit]));
  await call(dev, 'deliver', [jid, 0n, C.toHex(d.envelope), C.toHex(d.ciphertext), d.keyCommit, sig]);
  return d;
};
const d0 = await deliverIt(0, file);
const ev0 = events(d0.rc).find((e) => e.eventName === 'Delivered').args;
{ const p = C.previewOf(ev0.envelope); say(`client reads the signed public preview: "${p.name}", ${p.size} B, first lines shown, covered by the ML-DSA-87 receipt over delivery ${ev0.delivery.slice(0, 10)}…`); }
// the client can see a hash-bound delivery but cannot open it yet
let early = false;
try { await C.openDelivery({ envelope: ev0.envelope, ciphertext: ev0.ciphertext, keyPart: '0x' + '00'.repeat(32), keys: keysOf.client, ctx: { jobId: Number(id), milestone: 0, version: 1 } }); early = true; } catch {}
say(`client tries to open before paying: ${early ? 'OPENED (bad)' : 'refused (needs K2)'}`);
rc = await call(client, 'accept', [id, 0n]);
say(`client accepted milestone 0 ${tx(rc.transactionHash)}`);
const k2 = C.openOwnK2(ev0.envelope, keysOf.freelancer); // the freelancer recovers K2 from chain with its own key

rc = await call(dev, 'claim', [id, 0n, k2]);
const rel = events(rc).find((e) => e.eventName === 'KeyReleased').args;
say(`freelancer claimed: paid ${fmt(rel.paid)} ${unit} and released K2 in the same tx ${tx(rc.transactionHash)}`);
const opened = await C.openDelivery({ envelope: ev0.envelope, ciphertext: ev0.ciphertext, keyPart: rel.keyPart, keys: keysOf.client, ctx: { jobId: Number(id), milestone: 0, version: 1 } });
say(`client opened "${opened.name}" (${opened.bytes.length} B) with K1 (ML-KEM) + K2 (chain): ${new TextDecoder().decode(opened.bytes) === new TextDecoder().decode(file.bytes) ? 'matches' : 'MISMATCH'}`);
say(`an outsider with the whole chain history and K2: ${(await C.tryWithoutK1({ ciphertext: ev0.ciphertext, keyPart: rel.keyPart, ctx: { jobId: Number(id), milestone: 0, version: 1 } })) ? 'OPENED (bad)' : 'cannot open (K1 is under ML-KEM-1024)'}`);

// 6. milestone 1: dispute, the freelancer seals K2 to the arbiter, the arbiter opens it and rules 70/30
const d1 = await deliverIt(1, { name: 'brand-kit-v2.txt', type: 'text/plain', bytes: new TextEncoder().encode('half of the colourways\n'.repeat(30)) });
const ev1 = events(d1.rc).find((e) => e.eventName === 'Delivered').args;
rc = await call(client, 'dispute', [id, 1n, 'Only one of the three colourways was delivered.']);
say(`client disputed milestone 1 ${tx(rc.transactionHash)}`);
const evid = C.sealK2To(C.openOwnK2(ev1.envelope, keysOf.freelancer), rcp('arbiter'));
rc = await call(dev, 'evidence', [id, 1n, C.toHex(evid)]);
say(`freelancer sealed K2 to the arbiter (ML-KEM-1024) ${tx(rc.transactionHash)}`);
const arbView = await C.openDelivery({ envelope: ev1.envelope, ciphertext: ev1.ciphertext, keyPart: C.openSealedK2(evid, keysOf.arbiter), keys: keysOf.arbiter, ctx: { jobId: Number(id), milestone: 1, version: 1 } });
say(`arbiter opened the disputed work: "${arbView.name}" (${arbView.bytes.length} B)`);
const rsig = Q.signPq(arb, await read('rulingText', [id, 1n, ev1.delivery, 7000]));
rc = await call(arb, 'rule', [id, 1n, 7000, rsig]);
const ruled = events(rc).find((e) => e.eventName === 'Ruled').args;
const fee = events(rc).find((e) => e.eventName === 'ArbiterPaid')?.args.fee ?? 0n;
say(`arbiter ruled 70% to the freelancer, ML-DSA-87 signature verified on chain; arbiter paid its ${fmt(fee)} ${unit} fee, client refunded ${fmt(ruled.refunded)} ${unit} ${tx(rc.transactionHash)}`);
rc = await call(dev, 'claim', [id, 1n, C.openOwnK2(ev1.envelope, keysOf.freelancer)]);
say(`freelancer claimed the 70% by releasing K2 ${tx(rc.transactionHash)}`);

// 6b. an arbiter who never rules: open a dispute now, reclaim after the ruling window (2 x a 60 s review) at the end
rc = await call(client, 'createJob', ['0x0000000000000000000000000000000000000000', dev.evm, arb.evm, [parseEther('0.1')], [now + 86400n], 60n, brief, 'Absent arbiter'], parseEther('0.1'));
const id3 = events(rc).find((e) => e.eventName === 'JobCreated').args.id;
await deliverIt2(id3);
rc = await call(client, 'dispute', [id3, 0n, 'testing an arbiter who never rules']);
say(`job ${id3}: client disputed, and the arbiter will stay silent ${tx(rc.transactionHash)}`);
const ruleBy3 = Number(await read('ruleBy', [id3, 0n]));

// 7. attacks the contract must refuse (simulated, so nothing is spent); each must fail for the stated reason
const attempt = async (label, fn, args, account, want) => {
  try { await Q.pub.simulateContract({ address, abi, functionName: fn, args, account }); say(`${label}: ACCEPTED (bad)`); }
  catch (e) { const got = e.cause?.data?.errorName || e.cause?.reason || (e.shortMessage || '').split('\n')[0]; say(`${label}: refused (${got})${want && got !== want ? ` — expected ${want}` : ''}`); }
};
// 6c. the job board: posted openly, freelancers apply with an ML-DSA-87 signature over the terms and the arbiter
rc = await call(client, 'postJob', ['0x0000000000000000000000000000000000000000', arb.evm, [parseEther('0.1')], [now + 86400n], 120n, brief, 'Menu design for the bakery'], parseEther('0.1'));
const id4 = events(rc).find((e) => e.eventName === 'JobCreated').args.id;
say(`job ${id4} posted on the job board with Ngozi as arbiter ${tx(rc.transactionHash)}`);
const applyText = await read('applyText', [id4]);
await attempt('the client applying for their own job', 'applyFor', [id4, 'me', Q.signPq(client, applyText)], client.evm, 'NotParty');
await attempt('applying with someone else\'s ML-DSA-87 signature', 'applyFor', [id4, 'forged', Q.signPq(client, applyText)], dev.evm, 'BadSignature');
await attempt('the client assigning someone who never applied', 'assign', [id4, dep.evm], client.evm, 'BadInput');
rc = await call(dev, 'applyFor', [id4, 'I have designed menus for three Lagos bakeries.', Q.signPq(dev, applyText)]);
say(`freelancer applied, signing "${applyText.slice(0, 52)}…" with ML-DSA-87, verified on chain ${tx(rc.transactionHash)}`);
rc = await call(client, 'assign', [id4, dev.evm]);
say(`client assigned job ${id4} to the applicant; deadlines start now ${tx(rc.transactionHash)}`);
rc = await call(client, 'postJob', ['0x0000000000000000000000000000000000000000', arb.evm, [parseEther('0.1')], [now + 86400n], 120n, brief, 'Open job nobody took'], parseEther('0.1'));
const id5 = events(rc).find((e) => e.eventName === 'JobCreated').args.id;
rc = await call(client, 'cancelOpen', [id5]);
say(`job ${id5}: nobody was assigned, the client cancelled and got the escrow back ${tx(rc.transactionHash)}`);

// a fresh dispute to attack: a third milestone-less trick is not possible, so open a one-milestone job and dispute it
rc = await call(client, 'createJob', ['0x0000000000000000000000000000000000000000', dev.evm, arb.evm, [parseEther('0.1')], [now + 86400n], 120n, brief, 'Attack surface'], parseEther('0.1'));
const id2 = events(rc).find((e) => e.eventName === 'JobCreated').args.id;
const d2 = await deliverIt2(id2);
await call(client, 'dispute', [id2, 0n, 'testing forged rulings']);
const realSig = Q.signPq(arb, await read('rulingText', [id2, 0n, d2.delivery, 10000]));
await attempt('ruling whose signature says 100% but the call says 40%', 'rule', [id2, 0n, 4000, realSig], arb.evm, 'BadSignature');
await attempt('the arbiter\'s signature replayed on another job', 'rule', [id, 1n, 10000, realSig], arb.evm, 'BadState');
await attempt('a ruling signed by the client, sent by the arbiter', 'rule', [id2, 0n, 10000, Q.signPq(client, await read('rulingText', [id2, 0n, d2.delivery, 10000]))], arb.evm, 'BadSignature');
await attempt('the client trying to rule for themselves', 'rule', [id2, 0n, 0, realSig], client.evm, 'NotParty');
await attempt('the freelancer claiming a disputed milestone', 'claim', [id2, 0n, d2.keyPart], dev.evm, 'BadState');
await attempt('a stranger accepting someone else\'s delivery', 'accept', [id2, 0n], dep.evm, 'NotParty');
const fair = Q.signPq(arb, await read('rulingText', [id2, 0n, d2.delivery, 5000]));
rc = await call(arb, 'rule', [id2, 0n, 5000, fair]);
say(`the honest 50/50 ruling on job ${id2} went through ${tx(rc.transactionHash)}`);
await attempt('the client reclaiming before the arbiter\'s deadline', 'refundUnruled', [id3, 0n], client.evm, 'TooEarly');
await attempt('the client cancelling a job already assigned', 'cancelOpen', [id4], client.evm, 'BadState');
await attempt('claiming with a guessed key', 'claim', [id2, 0n, keccak256('0x01')], dev.evm, 'WrongKey');
rc = await call(dev, 'claim', [id2, 0n, d2.keyPart]);
say(`freelancer claimed its 50% with the real key ${tx(rc.transactionHash)}`);

{
  const wait = ruleBy3 - Math.floor(Date.now() / 1000) + 8;
  if (wait > 0) { console.log(`waiting ${wait}s for the ruling deadline…`); await new Promise((ok) => setTimeout(ok, wait * 1000)); }
  rc = await call(client, 'refundUnruled', [id3, 0n]);
  const t = events(rc).find((e) => e.eventName === 'ArbiterTimedOut').args;
  say(`job ${id3}: the arbiter missed the ruling deadline, the client took back ${formatEther(t.amount)} QOR and K2 was never revealed ${tx(rc.transactionHash)}`);
  await attempt(`the freelancer claiming job ${id3} after the timeout`, 'claim', [id3, 0n, keccak256('0x01')], dev.evm, 'BadState');
}

const depj = JSON.parse(fs.readFileSync(DEP));
depj.demo = { client: client.evm, freelancer: dev.evm, arbiter: arb.evm };
depj.proof = { id: Number(id), milestone: 0 };
fs.writeFileSync(DEP, JSON.stringify(depj, null, 2));
fs.writeFileSync(new URL('../e2e-report.md', import.meta.url), `# Sealwork on the QoreChain testnet: end-to-end run\n\nRun ${new Date().toISOString()} by \`node scripts/e2e.mjs\`. Contract \`${address}\` on qorechain-diana (EVM chain 9800).\n\n${log.map((l) => `- ${l}`).join('\n')}\n`);
say('wrote e2e-report.md');
process.exit(0);

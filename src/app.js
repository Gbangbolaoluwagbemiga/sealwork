import { encodeFunctionData, decodeEventLog, parseEther, formatEther, parseUnits, formatUnits, keccak256, toBytes, isAddress, getAddress } from 'viem';
import ART from '../contracts/out/Sealwork.sol/Sealwork.json';
import DEP from '../deployments/testnet.json';
import * as C from './core.js';
import { pub, kemKeyOf, FUSD, ERC20_ABI, scopeWindowsTo } from './net.js';
import { hasQoreX, connectQoreX, connectPersona, PERSONAS } from './wallet.js';

const abi = ART.abi;
const ADDRESS = DEP.Sealwork;
const FROM_BLOCK = BigInt(DEP.block || 0);
const EXPLORER = 'https://explore.qore.network';
const STATE = ['None', 'Open', 'Delivered', 'Accepted', 'Disputed', 'Ruled', 'Paid', 'Refunded'];
const $ = (s, el = document) => el.querySelector(s);
const h = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');
const txLink = (hash, label = 'tx') => `<a class="tx" href="${EXPLORER}/tx/${hash}" target="_blank" rel="noopener">${label} ↗</a>`;
const app = $('#app');
scopeWindowsTo([ADDRESS]);
const ZERO = '0x0000000000000000000000000000000000000000';
const isUsd = (token) => token && token.toLowerCase() === FUSD.toLowerCase();
const money = (token, v) => (isUsd(token) ? `${Number(formatUnits(v, 6)).toLocaleString(undefined, { maximumFractionDigits: 2 })} fUSD` : `${formatEther(v)} QOR`);

let W = null; // connected wallet
let KEYS = null; // this wallet's ML-KEM/X25519 keys
const read = (functionName, args = []) => pub.readContract({ address: ADDRESS, abi, functionName, args });
const LS = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

function toast(msg, kind = 'info') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.innerHTML = msg;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), kind === 'error' ? 9000 : 5000);
}
async function busy(btn, label, fn) {
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spin"></span>${label}`;
  try { return await fn(); } catch (e) { console.error(e); toast(h(e.shortMessage || e.message || String(e)), 'error'); } finally { btn.disabled = false; btn.innerHTML = old; }
}
const send = (functionName, args, value) => W.send({ to: ADDRESS, data: encodeFunctionData({ abi, functionName, args }), value });
const eventsOf = (rc) => rc.logs.filter((l) => l.address.toLowerCase() === ADDRESS.toLowerCase()).map((l) => decodeEventLog({ abi, ...l }));

/** Public RPCs cap eth_getLogs at 10,000 blocks, so the contract records which blocks hold each thing and we read
 *  exactly those blocks. */
async function logsInBlocks(blocks) {
  const uniq = [...new Set(blocks.map((b) => BigInt(b)))].filter((b) => b > 0n);
  const raw = (await Promise.all(uniq.map((b) => pub.getLogs({ address: ADDRESS, fromBlock: b, toBlock: b })))).flat();
  const out = [];
  for (const l of raw) { try { const d = decodeEventLog({ abi, data: l.data, topics: l.topics }); out.push({ name: d.eventName, args: d.args, transactionHash: l.transactionHash, blockNumber: l.blockNumber, logIndex: l.logIndex }); } catch { /* not ours */ } }
  return out.sort((x, y) => Number(x.blockNumber - y.blockNumber) || x.logIndex - y.logIndex);
}
async function milestoneEvents(id, m) {
  const blocks = await read('milestoneBlocks', [id, BigInt(m)]);
  return (await logsInBlocks(blocks)).filter((e) => e.args.id === id && Number(e.args.milestone) === m);
}

// ---------------------------------------------------------------- keys
async function loadKeys() {
  const bound = await read('sealKeyHash', [W.evm]);
  const cacheKey = `sw-seed-${W.evm}`;
  const tryKeys = (seed) => { const k = C.sealKeysFrom(seed); return { k, hash: keccak256(C.recipientBytes(k)) }; };
  const cached = LS.get(cacheKey);
  if (cached) { const t = tryKeys(Uint8Array.from(cached.match(/../g).map((x) => parseInt(x, 16)))); if (t.hash === bound || bound === '0x' + '0'.repeat(64)) { KEYS = t.k; return { bound, ok: t.hash === bound }; } }
  if (W.kind === 'demo' || bound !== '0x' + '0'.repeat(64)) {
    const seed = C.seedFromSecret(await W.sealSecret());
    const t = tryKeys(seed);
    if (bound === '0x' + '0'.repeat(64) || t.hash === bound) { KEYS = t.k; LS.set(cacheKey, Array.from(seed, (b) => b.toString(16).padStart(2, '0')).join('')); return { bound, ok: t.hash === bound }; }
    throw new Error('Your wallet produced different encryption keys than the ones bound on chain. Use the device where you bound them.');
  }
  return { bound, ok: false };
}

async function bindKey(btn) {
  await busy(btn, 'Binding…', async () => {
    if (!KEYS) {
      const seed = C.seedFromSecret(await W.sealSecret());
      KEYS = C.sealKeysFrom(seed);
      LS.set(`sw-seed-${W.evm}`, Array.from(seed, (b) => b.toString(16).padStart(2, '0')).join(''));
    }
    const r = C.recipientBytes(KEYS);
    const text = await read('sealKeyText', [keccak256(r)]);
    const sig = await W.signPq(text);
    const rc = await send('bindSealKey', [C.toHex(r), sig]);
    toast(`Encryption key bound. ML-DSA-87 signature verified on chain. ${txLink(rc.transactionHash)}`, 'ok');
    route();
  });
}

// ---------------------------------------------------------------- views
function landing() {
  app.innerHTML = `
  <section class="hero">
    <div class="eyebrow">Built for Q-Day · QoreChain testnet</div>
    <h1>Get paid the moment<br>they <em>unlock</em> it.</h1>
    <p class="lede">Sealwork is escrow for digital work. The client sees a signed, hash-bound delivery but can't open it. The freelancer is paid only by revealing the last piece of the key, in the same transaction that lets the client open it. Neither side can walk away with both.</p>
    <div class="cta">
      ${hasQoreX() ? '<button class="btn primary" id="cx">Connect QoreX</button>' : '<a class="btn primary" href="https://docs.qorechain.io/qorex" target="_blank" rel="noopener">Get QoreX</a>'}
      <span class="or">or try it now as</span>
      ${Object.entries(PERSONAS).map(([r, p]) => `<button class="btn persona" data-role="${r}">${h(p.label)}</button>`).join('')}
    </div>
  </section>
  <section class="how">
    <div class="step"><span class="n">1</span><h3>Sealed twice</h3><p>The work is encrypted with AES-256. Half of its key is sealed with <b>ML-KEM-1024</b> to the client and the arbiter. The other half is only committed to on chain.</p></div>
    <div class="step"><span class="n">2</span><h3>Signed for good</h3><p>The delivery receipt carries an <b>ML-DSA-87</b> signature from the freelancer's wallet. The contract checks it against the key QoreChain has on record, so it stays valid after secp256k1 falls.</p></div>
    <div class="step"><span class="n">3</span><h3>Pay = unlock</h3><p>Accept, and the freelancer claims the money by revealing the last key half. If the client stays silent past the review window, that counts as acceptance. Disputes go to an arbiter whose ruling is also ML-DSA-signed.</p></div>
  </section>
  <section class="hndl">
    <h2>Harvest now, decrypt never</h2>
    <p>The ciphertext lives in the public event log, exactly where a future quantum attacker would harvest it. After payment, the revealed half key is public too. It is useless without the half under ML-KEM-1024. <a href="#/proof">See it on chain →</a></p>
  </section>`;
  $('#cx')?.addEventListener('click', (e) => connect(e.currentTarget, () => connectQoreX()));
  app.querySelectorAll('.persona').forEach((b) => b.addEventListener('click', (e) => connect(e.currentTarget, () => connectPersona(b.dataset.role))));
}

async function connect(btn, fn) {
  await busy(btn, 'Connecting…', async () => {
    W = await fn();
    KEYS = null;
    renderNav();
    location.hash = '#/jobs';
    route();
  });
}

function renderNav() {
  const personaSwitch = W?.kind === 'demo'
    ? `<div class="seg">${Object.entries(PERSONAS).map(([r, p]) => `<button class="${W.role === r ? 'on' : ''}" data-switch="${r}" title="${h(p.label)}">${h(p.label.split(',')[0])}</button>`).join('')}</div>`
    : '';
  $('#who').innerHTML = W
    ? `${personaSwitch}<span class="chip ${W.kind}">${W.kind === 'demo' ? 'demo' : 'QoreX'}</span><code title="${W.qor}">${short(W.evm)}</code><button class="btn ghost sm" id="out">${W.kind === 'demo' ? 'Exit' : 'Disconnect'}</button>`
    : '';
  $('#out')?.addEventListener('click', () => { W = null; KEYS = null; renderNav(); location.hash = '#/'; route(); });
  document.querySelectorAll('[data-switch]').forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.switch === W.role) return;
    b.disabled = true;
    W = await connectPersona(b.dataset.switch);
    KEYS = null;
    renderNav();
    route();
    toast(`You are now ${h(W.name)}.`);
  }));
}

/** an in-page dialog instead of window.prompt */
function ask(title, placeholder, cta = 'Send') {
  return new Promise((resolve) => {
    const d = document.createElement('div');
    d.className = 'modal';
    d.innerHTML = `<div class="sheet"><h3>${h(title)}</h3><textarea rows="3" placeholder="${h(placeholder)}"></textarea><div class="acts"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-ok>${h(cta)}</button></div></div>`;
    document.body.append(d);
    const ta = d.querySelector('textarea');
    ta.focus();
    const done = (v) => { d.remove(); resolve(v); };
    d.querySelector('[data-x]').onclick = () => done(null);
    d.addEventListener('click', (e) => { if (e.target === d) done(null); });
    d.querySelector('[data-ok]').onclick = () => done(ta.value.trim() || null);
    ta.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(null); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) done(ta.value.trim() || null); });
  });
}

async function identityCard() {
  const [ready, st, reg] = await Promise.all([read('pqReady', [W.evm]).catch(() => false), loadKeys().catch((e) => ({ error: e.message })), kemKeyOf(W.qor)]);
  const boundOk = st.ok;
  const inRegistry = !!(reg?.registered && KEYS && C.toHex(reg.publicKey) === C.toHex(KEYS.mlkemPublicKey));
  return `<div class="card id">
    <div><div class="lbl">Post-quantum signing key</div><div class="${ready ? 'good' : 'bad'}">${ready ? 'ML-DSA-87 registered, possession proven' : 'Not registered yet'}</div>
      ${ready ? '' : '<p class="hint">QoreX registers it with your first transfer. Send yourself a little test QOR, then come back.</p>'}</div>
    <div><div class="lbl">Encryption key</div><div class="${boundOk ? 'good' : 'bad'}">${boundOk ? 'ML-KEM-1024 key bound to this address' : st.error ? h(st.error) : 'Not bound yet'}</div>
      ${boundOk ? `<p class="hint">${inRegistry ? '✓ Same key published in the QoreChain KEM registry' : reg?.registered ? 'Your wallet publishes a different key in the QoreChain KEM registry. Sealwork uses the key bound here, which your wallet signed with ML-DSA-87.' : 'Bound by an ML-DSA-87 signature checked on chain.'}</p>` : ''}
      ${!boundOk && ready && !st.error ? '<button class="btn primary sm" id="bind">Bind my encryption key</button><p class="hint">Your wallet signs one message to derive the keys, then signs the binding with ML-DSA-87.</p>' : ''}</div>
  </div>`;
}

async function jobsView() {
  app.innerHTML = '<div class="loading">Reading the chain…</div>';
  const [idc, ids] = await Promise.all([identityCard(), read('jobsOf', [W.evm])]);
  const mine = (await Promise.all([...new Set(ids)].reverse().map(async (id) => {
    const [j, title, ms] = await Promise.all([read('jobs', [id]), read('titles', [id]), read('getMilestones', [id])]);
    return { args: { id, client: j[0], freelancer: j[1], arbiter: j[2], token: j[6], title, total: ms.reduce((a, m) => a + m.amount, 0n) } };
  })));
  const role = (l) => (l.args.client.toLowerCase() === W.evm.toLowerCase() ? 'client' : l.args.freelancer.toLowerCase() === W.evm.toLowerCase() ? 'freelancer' : 'arbiter');
  app.innerHTML = `${idc}
  <div class="row-head"><h2>Your jobs</h2><button class="btn primary" id="new">New job</button></div>
  ${mine.length ? `<div class="jobs">${mine.map((l) => `<a class="job" href="#/job/${l.args.id}"><div><b>${h(l.args.title)}</b><span class="role ${role(l)}">${role(l)}</span></div><div class="meta">#${l.args.id} · ${money(l.args.token, l.args.total)} · client ${short(l.args.client)} · freelancer ${short(l.args.freelancer)}</div></a>`).join('')}</div>` : '<p class="empty">No jobs yet. Create one as the client, or switch persona.</p>'}`;
  $('#bind')?.addEventListener('click', (e) => bindKey(e.currentTarget));
  $('#new').addEventListener('click', () => { location.hash = '#/new'; });
}

function newJobView() {
  const demo = W.kind === 'demo';
  app.innerHTML = `<div class="card form">
    <h2>New job</h2>
    <label>Title<input id="title" maxlength="80" value="${demo ? 'Brand kit for a Lagos bakery' : ''}" placeholder="What is being made"></label>
    <label>Brief and acceptance criteria<textarea id="brief" rows="4" placeholder="What counts as done. Its hash is stored on chain.">${demo ? 'Logo in SVG and PNG, a palette PDF and 3 colourways.' : ''}</textarea></label>
    <div class="two">
      <label>Freelancer address<input id="fl" placeholder="0x…" value="${demo ? DEP.demo?.freelancer || '' : ''}"></label>
      <label>Arbiter address<input id="ar" placeholder="0x…" value="${demo ? DEP.demo?.arbiter || '' : ''}"></label>
    </div>
    <label>Pay in<select id="cur"><option value="qor" selected>QOR</option><option value="usd">fUSD (testnet stablecoin)</option></select></label>
    <div id="ms"></div>
    <button class="btn ghost sm" id="addms">+ Milestone</button>
    <label>Review window<select id="rev"><option value="300">5 minutes (demo)</option><option value="86400">1 day</option><option value="259200" selected>3 days</option><option value="604800">7 days</option></select></label>
    <div class="total">Escrow: <b id="tot">0</b></div>
    <button class="btn primary" id="create">Fund escrow</button>
  </div>`;
  if (demo) $('#rev').value = '300';
  const ms = $('#ms');
  const addMs = (amt = '', days = 3) => {
    const d = document.createElement('div');
    d.className = 'two ms';
    d.innerHTML = `<label>Milestone amount<input class="amt" type="number" step="0.01" min="0.01" value="${amt}"></label><label>Due in (days)<input class="due" type="number" min="1" value="${days}"></label>`;
    ms.append(d);
    d.querySelector('.amt').addEventListener('input', total);
  };
  const total = () => { $('#tot').textContent = `${[...app.querySelectorAll('.amt')].reduce((s, i) => s + (+i.value || 0), 0).toFixed(2)} ${$('#cur').value === 'usd' ? 'fUSD' : 'QOR'}`; };
  $('#cur').addEventListener('change', total);
  addMs(demo ? '0.3' : '', 3);
  addMs(demo ? '0.2' : '', 7);
  pub.readContract({ address: FUSD, abi: ERC20_ABI, functionName: 'balanceOf', args: [W.evm] }).then((b) => {
    if (b >= 1_000000n) { $('#cur').value = 'usd'; if (demo) { const a = app.querySelectorAll('.amt'); a[0].value = '150'; a[1].value = '100'; } }
    else $('#cur').value = 'qor';
    total();
  }).catch(() => {});
  total();
  $('#addms').addEventListener('click', () => addMs());
  $('#create').addEventListener('click', (e) => busy(e.currentTarget, 'Funding…', async () => {
    const fl = $('#fl').value.trim(), ar = $('#ar').value.trim();
    if (!isAddress(fl) || !isAddress(ar)) throw new Error('Enter valid 0x addresses for the freelancer and the arbiter.');
    const usd = $('#cur').value === 'usd';
    const amts = [...app.querySelectorAll('.amt')].map((i) => (usd ? parseUnits(i.value || '0', 6) : parseEther(i.value || '0')));
    if (amts.some((a) => a <= 0n)) throw new Error('Every milestone needs an amount.');
    const now = BigInt(Math.floor(Date.now() / 1000));
    const dues = [...app.querySelectorAll('.due')].map((i) => now + BigInt(Math.max(1, +i.value || 1)) * 86400n);
    const total = amts.reduce((a, b) => a + b, 0n);
    if (usd) {
      const [bal, allow] = await Promise.all([pub.readContract({ address: FUSD, abi: ERC20_ABI, functionName: 'balanceOf', args: [W.evm] }), pub.readContract({ address: FUSD, abi: ERC20_ABI, functionName: 'allowance', args: [W.evm, ADDRESS] })]);
      if (bal < total) throw new Error(`You hold ${money(FUSD, bal)}. Get fUSD from the QoreChain faucet first.`);
      if (allow < total) { toast('Step 1 of 2: approve fUSD for the escrow.'); await W.send({ to: FUSD, data: encodeFunctionData({ abi: ERC20_ABI, functionName: 'approve', args: [ADDRESS, total] }) }); }
    }
    const rc = await send('createJob', [usd ? FUSD : ZERO, getAddress(fl), getAddress(ar), amts, dues, BigInt($('#rev').value), keccak256(toBytes($('#brief').value)), $('#title').value.trim() || 'Untitled'], usd ? 0n : total);
    const id = eventsOf(rc).find((x) => x.eventName === 'JobCreated').args.id;
    LS.set(`sw-brief-${id}`, $('#brief').value);
    toast(`Job #${id} funded. ${txLink(rc.transactionHash)}`, 'ok');
    location.hash = `#/job/${id}`;
  }));
}

async function jobView(id) {
  app.innerHTML = '<div class="loading">Reading the chain…</div>';
  await loadKeys().catch(() => null);
  const idn = BigInt(id);
  const [job, ms, title] = await Promise.all([read('jobs', [idn]), read('getMilestones', [idn]), read('titles', [idn])]);
  const [client, freelancer, arbiter, review] = job;
  const token = job[6];
  const me = W.evm.toLowerCase();
  const role = me === client.toLowerCase() ? 'client' : me === freelancer.toLowerCase() ? 'freelancer' : me === arbiter.toLowerCase() ? 'arbiter' : 'viewer';
  const evs = Object.fromEntries(await Promise.all(ms.map(async (_, i) => [i, await milestoneEvents(idn, i)])));
  const now = Math.floor(Date.now() / 1000);
  const c = { title };
  app.innerHTML = `
  <a href="#/jobs" class="back">← Jobs</a>
  <div class="card job-head">
    <div class="row-head"><h2>${h(c?.title || `Job #${id}`)}</h2><span class="role ${role}">You are the ${role}</span></div>
    <div class="parties"><div><span class="lbl">Client</span><code>${short(client)}</code></div><div><span class="lbl">Freelancer</span><code>${short(freelancer)}</code></div><div><span class="lbl">Arbiter</span><code>${short(arbiter)}</code></div><div><span class="lbl">Review window</span>${Number(review) >= 86400 ? `${Number(review) / 86400} days` : `${Number(review) / 60} min`}</div></div>
    ${LS.get(`sw-brief-${id}`) ? `<p class="brief">${h(LS.get(`sw-brief-${id}`))}</p>` : ''}
  </div>
  ${ms.map((m, i) => milestoneCard(idn, i, m, evs[i] || [], { role, review: Number(review), now, token })).join('')}`;
  wire(idn, ms, evs, { role });
}

function milestoneCard(id, i, m, evs, { role, review, now, token }) {
  const st = STATE[m.state];
  const last = [...evs].reverse().find((e) => e.name === 'Delivered');
  const reviewEnds = Number(m.deliveredAt) + review;
  const left = reviewEnds - now;
  const released = evs.find((e) => e.name === 'KeyReleased');
  const evidence = [...evs].reverse().find((e) => e.name === 'Evidence');
  const acts = [];
  if (role === 'freelancer' && st === 'Open') acts.push(`<label class="drop">Drop the work here, or pick a file<input type="file" data-act="deliver" data-m="${i}"></label>`);
  if (role === 'client' && st === 'Delivered' && left > 0) acts.push(`<button class="btn primary" data-act="accept" data-m="${i}">Accept</button><button class="btn ghost" data-act="changes" data-m="${i}">Ask for changes</button><button class="btn danger" data-act="dispute" data-m="${i}">Dispute</button>`);
  if (role === 'freelancer' && (st === 'Accepted' || st === 'Ruled' || (st === 'Delivered' && left <= 0))) acts.push(`<button class="btn primary" data-act="claim" data-m="${i}">Claim ${st === 'Ruled' ? (Number(m.freelancerBps) / 100) + '%' : money(token, m.amount)} and unlock the work</button>`);
  if (role === 'freelancer' && st === 'Disputed' && !evidence) acts.push(`<button class="btn ghost" data-act="evidence" data-m="${i}">Seal the key half to the arbiter</button>`);
  if (role === 'arbiter' && st === 'Disputed') acts.push(`${evidence ? `<button class="btn ghost" data-act="arbopen" data-m="${i}">Open the disputed work</button>` : '<span class="hint">Waiting for the freelancer to seal the key half to you.</span>'}<div class="rule"><input type="range" min="0" max="100" step="5" value="50" data-m="${i}" class="bps"><span class="bpsv">50% to the freelancer</span><button class="btn primary" data-act="rule" data-m="${i}">Sign ruling</button></div>`);
  if (role === 'client' && st === 'Open' && now > Number(m.dueBy)) acts.push(`<button class="btn ghost" data-act="late" data-m="${i}">Refund (deadline passed)</button>`);
  if (released && (role === 'client' || role === 'freelancer')) acts.push(`<button class="btn primary" data-act="open" data-m="${i}">Open the delivered work</button>`);
  if (st === 'Delivered' && role === 'client' && last) acts.push(`<button class="btn ghost" data-act="peek" data-m="${i}">Try to open it now</button>`);
  return `<div class="card ms st-${st.toLowerCase()}">
    <div class="row-head"><h3>Milestone ${i + 1} · ${money(token, m.amount)}</h3><span class="state">${st}${st === 'Delivered' ? (left > 0 ? ` · review <span data-deadline="${reviewEnds}">${fmtLeft(left)}</span> left` : ' · review over') : ''}</span></div>
    ${stepper(st, evs)}
    ${last ? proof(last, m) : `<p class="hint">Due ${new Date(Number(m.dueBy) * 1000).toLocaleString()}</p>`}
    <div class="acts">${acts.join('')}</div>
    <div class="out" id="out-${i}"></div>
    ${evs.length ? `<ol class="tl">${evs.map((e) => `<li><b>${label(e, token)}</b> ${txLink(e.transactionHash)}</li>`).join('')}</ol>` : ''}
  </div>`;
}

function stepper(st, evs = []) {
  const disputed = ['Disputed', 'Ruled'].includes(st) || evs.some((e) => e.name === 'Disputed') || (st === 'Refunded' && !evs.length);
  const steps = ['Funded', 'Delivered, sealed', disputed ? 'Arbiter' : 'Accepted', st === 'Refunded' ? 'Refunded' : 'Paid & unlocked'];
  const at = { Open: 0, Delivered: 1, Accepted: 2, Disputed: 2, Ruled: 2, Paid: 4, Refunded: 4 }[st] ?? 0;
  return `<ol class="stepper">${steps.map((t, k) => `<li class="${k < at ? 'done' : k === at ? 'now' : ''}${disputed && k === 2 ? ' warn' : ''}"><span></span>${t}</li>`).join('')}</ol>`;
}
setInterval(() => {
  const now = Math.floor(Date.now() / 1000);
  document.querySelectorAll('[data-deadline]').forEach((el) => {
    const left = +el.dataset.deadline - now;
    el.textContent = fmtLeft(Math.max(0, left));
    if (left <= 0 && !el.dataset.fired) { el.dataset.fired = '1'; setTimeout(route, 1500); }
  });
}, 1000);
const fmtLeft = (s) => (s > 86400 ? `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h` : s > 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.max(0, Math.floor(s / 60))}m ${s % 60}s`);
function label(e, token) {
  const a = e.args;
  switch (e.name) {
    case 'Delivered': return `Delivered v${a.version}: ${a.ciphertext.length / 2 - 1} B sealed, receipt ML-DSA-87 verified`;
    case 'ChangesRequested': return `Changes requested: “${h(a.note)}”`;
    case 'Accepted': return 'Accepted by the client';
    case 'Disputed': return `Disputed: “${h(a.reason)}”`;
    case 'Evidence': return 'Key half sealed to the arbiter (ML-KEM-1024)';
    case 'Ruled': return `Ruling: ${Number(a.freelancerBps) / 100}% to the freelancer, ML-DSA-87 verified; ${money(token, a.refunded)} refunded`;
    case 'KeyReleased': return `Paid ${money(token, a.paid)} and released the key half <code>${a.keyPart.slice(0, 12)}…</code>`;
    case 'Refunded': return `Refunded ${money(token, a.amount)}`;
    default: return e.name;
  }
}
function proof(d, m) {
  const a = d.args;
  return `<details class="proof"><summary>What is on chain for this delivery</summary>
    <dl>
      <dt>Ciphertext</dt><dd>${(a.ciphertext.length / 2 - 1).toLocaleString()} bytes of AES-256-GCM in the event log, public forever</dd>
      <dt>Key half K1</dt><dd>sealed with ML-KEM-1024 + X25519 to the client, the arbiter and the freelancer (${(a.envelope.length / 2 - 1).toLocaleString()} B envelope)</dd>
      <dt>Key half K2</dt><dd>${STATE[m.state] === 'Paid' ? 'revealed at payment (public, useless without K1)' : `committed: <code>${a.keyCommit.slice(0, 18)}…</code>`}</dd>
      <dt>Receipt</dt><dd>ML-DSA-87 signature over “Sealwork: I deliver job … ${a.delivery.slice(0, 10)}…”, checked by the 0x0a01 precompile against the freelancer's registered key</dd>
    </dl></details>`;
}

function wire(id, ms, evs, { role }) {
  const lastDelivery = (m) => [...(evs[m] || [])].reverse().find((e) => e.name === 'Delivered');
  const ctx = (m) => ({ jobId: Number(id), milestone: m, version: Number(lastDelivery(m).args.version) });
  const show = (m, html) => { $(`#out-${m}`).innerHTML = html; };
  const download = (f) => { const url = URL.createObjectURL(new Blob([f.bytes], { type: f.type || 'application/octet-stream' })); return `<a class="btn primary sm" download="${h(f.name)}" href="${url}">Download ${h(f.name)}</a>`; };
  const preview = (f) => (f.type?.startsWith('image/') ? `<img class="pv" src="${URL.createObjectURL(new Blob([f.bytes], { type: f.type }))}">` : f.type?.startsWith('text/') || /\.(md|txt|json|svg)$/i.test(f.name) ? `<pre class="pv">${h(new TextDecoder().decode(f.bytes.slice(0, 4000)))}</pre>` : '');
  const need = () => { if (!KEYS) throw new Error('Bind your encryption key first (Jobs page).'); };

  app.querySelectorAll('input[type=file][data-act=deliver]').forEach((inp) => inp.addEventListener('change', async () => {
    const f = inp.files[0];
    if (!f) return;
    const m = +inp.dataset.m;
    if (f.size > 96 * 1024) { toast('For the testnet demo, keep files under 96 KB. They travel in calldata.', 'error'); return; }
    const lbl = inp.closest('.drop');
    lbl.classList.add('busy');
    lbl.firstChild.textContent = `Sealing ${f.name}…`;
    try {
      need();
      const [job] = [await read('jobs', [id])];
      const [cKey, aKey] = await Promise.all([job[0], job[2]].map(recipientOf));
      const version = ms[m].deliveries + 1;
      const d = await C.sealDelivery({ name: f.name, type: f.type, bytes: new Uint8Array(await f.arrayBuffer()) }, { client: cKey, arbiter: aKey, self: C.recipientFromBytes(C.recipientBytes(KEYS)) }, { jobId: Number(id), milestone: m, version });
      lbl.firstChild.textContent = 'Sign the delivery receipt in your wallet…';
      const sig = await W.signPq(await read('deliveryText', [id, BigInt(m), version, d.delivery, d.keyCommit]));
      lbl.firstChild.textContent = 'Sending…';
      const rc = await send('deliver', [id, BigInt(m), C.toHex(d.envelope), C.toHex(d.ciphertext), d.keyCommit, sig]);
      toast(`Delivered. Receipt verified on chain with ML-DSA-87. ${txLink(rc.transactionHash)}`, 'ok');
      route();
    } catch (e) { console.error(e); toast(h(e.shortMessage || e.message), 'error'); lbl.classList.remove('busy'); lbl.firstChild.textContent = 'Drop the work here, or pick a file'; }
  }));

  app.querySelectorAll('.bps').forEach((r) => r.addEventListener('input', () => { r.nextElementSibling.textContent = `${r.value}% to the freelancer`; }));

  app.querySelectorAll('[data-act]').forEach((b) => {
    if (b.tagName === 'INPUT') return;
    const m = +b.dataset.m;
    b.addEventListener('click', () => busy(b, 'Working…', async () => {
      switch (b.dataset.act) {
        case 'accept': { const rc = await send('accept', [id, BigInt(m)]); toast(`Accepted. The freelancer can now claim, which unlocks the work for you. ${txLink(rc.transactionHash)}`, 'ok'); break; }
        case 'changes': { const note = await ask('What should change?', 'Be specific: the freelancer redelivers against this note.', 'Ask for changes'); if (!note) return; const rc = await send('requestChanges', [id, BigInt(m), note]); toast(`Changes requested. ${txLink(rc.transactionHash)}`, 'ok'); break; }
        case 'dispute': { const reason = await ask('Why are you disputing this delivery?', 'The arbiter reads this, opens the work and rules.', 'Open dispute'); if (!reason) return; const rc = await send('dispute', [id, BigInt(m), reason]); toast(`Disputed. The arbiter will rule. ${txLink(rc.transactionHash)}`, 'ok'); break; }
        case 'claim': {
          need();
          const k2 = C.openOwnK2(lastDelivery(m).args.envelope, KEYS);
          const rc = await send('claim', [id, BigInt(m), k2]);
          const rel = eventsOf(rc).find((x) => x.eventName === 'KeyReleased').args;
          toast(`Paid ${money((await read('jobs', [id]))[6], rel.paid)}. The key half is public now, so the client can open the work. ${txLink(rc.transactionHash)}`, 'ok');
          break;
        }
        case 'evidence': {
          need();
          const k2 = C.openOwnK2(lastDelivery(m).args.envelope, KEYS);
          const job = await read('jobs', [id]);
          const env = C.sealK2To(k2, await recipientOf(job[2]));
          const rc = await send('evidence', [id, BigInt(m), C.toHex(env)]);
          toast(`Key half sealed to the arbiter with ML-KEM-1024. ${txLink(rc.transactionHash)}`, 'ok');
          break;
        }
        case 'arbopen': {
          need();
          const ev = [...evs[m]].reverse().find((e) => e.name === 'Evidence');
          const f = await C.openDelivery({ ...lastDelivery(m).args, keyPart: C.openSealedK2(ev.args.envelope, KEYS), keys: KEYS, ctx: ctx(m) });
          show(m, `<div class="opened"><b>Opened as arbiter:</b> ${h(f.name)} (${f.bytes.length.toLocaleString()} B) ${download(f)}${preview(f)}</div>`);
          return;
        }
        case 'rule': {
          const pct = +app.querySelector(`.bps[data-m="${m}"]`).value;
          const bps = pct * 100;
          const sig = await W.signPq(await read('rulingText', [id, BigInt(m), ms[m].delivery, bps]));
          const rc = await send('rule', [id, BigInt(m), bps, sig]);
          toast(`Ruling signed with ML-DSA-87 and verified on chain. ${txLink(rc.transactionHash)}`, 'ok');
          break;
        }
        case 'late': { const rc = await send('refundLate', [id, BigInt(m)]); toast(`Refunded. ${txLink(rc.transactionHash)}`, 'ok'); break; }
        case 'open': {
          need();
          const rel = evs[m].find((e) => e.name === 'KeyReleased');
          const f = await C.openDelivery({ ...lastDelivery(m).args, keyPart: rel.args.keyPart, keys: KEYS, ctx: ctx(m) });
          show(m, `<div class="opened"><b>Unlocked:</b> ${h(f.name)} (${f.bytes.length.toLocaleString()} B), with K1 from your ML-KEM key and K2 from the chain. ${download(f)}${preview(f)}</div>`);
          return;
        }
        case 'peek': {
          need();
          try { await C.openDelivery({ ...lastDelivery(m).args, keyPart: '0x' + '00'.repeat(32), keys: KEYS, ctx: ctx(m) }); show(m, '<div class="opened bad">Opened?! (should not happen)</div>'); } catch {
            show(m, '<div class="opened locked">🔒 Still locked. You hold K1, since your ML-KEM key opens the envelope, but K2 is only committed on chain. It is revealed when the freelancer is paid.</div>');
          }
          return;
        }
      }
      route();
    }));
  });
}

async function recipientOf(addr) {
  const b = await read('sealKeyBlock', [addr]);
  const last = (await logsInBlocks([b])).filter((e) => e.name === 'SealKeyBound' && e.args.account.toLowerCase() === addr.toLowerCase()).at(-1);
  if (!last) throw new Error(`${short(addr)} has no encryption key bound`);
  return C.recipientFromBytes(last.args.recipient);
}

async function proofView() {
  app.innerHTML = '<div class="loading">Reading the chain…</div>';
  const pj = DEP.proof;
  const evs = pj ? await milestoneEvents(BigInt(pj.id), pj.milestone) : [];
  const r = evs.findLast((e) => e.name === 'KeyReleased');
  if (!r) { app.innerHTML = '<p class="empty">No paid deliveries on chain yet.</p>'; return; }
  const d = evs.findLast((e) => e.name === 'Delivered');
  const ok = await C.tryWithoutK1({ ciphertext: d.args.ciphertext, keyPart: r.args.keyPart, ctx: { jobId: Number(r.args.id), milestone: Number(r.args.milestone), version: Number(d.args.version) } });
  app.innerHTML = `<a href="#/" class="back">← Home</a><div class="card"><h2>Harvest-now, decrypt-later: a live attempt</h2>
  <p>This page has just done what an attacker with the whole chain history can do. It took the latest paid delivery (job #${r.args.id}, milestone ${Number(r.args.milestone) + 1}), its ${(d.args.ciphertext.length / 2 - 1).toLocaleString()}-byte ciphertext ${txLink(d.transactionHash, 'delivery')}, and the key half revealed at payment ${txLink(r.transactionHash, 'payment')}, and tried to decrypt.</p>
  <div class="opened ${ok ? 'bad' : 'locked'}">${ok ? 'Decrypted (this would be a bug)' : '🔒 Failed. The other half of the key is sealed with ML-KEM-1024, and only the client and the arbiter hold the keys that open it.'}</div>
  <p class="hint">Contract <code>${ADDRESS}</code> on QoreChain testnet (EVM chain 9800). <a href="${EXPLORER}/address/${ADDRESS}" target="_blank" rel="noopener">Explorer ↗</a></p></div>`;
}

// ---------------------------------------------------------------- router
async function route() {
  const hash = location.hash || '#/';
  try {
    if (hash.startsWith('#/proof')) return proofView();
    if (!W) return landing();
    if (hash.startsWith('#/job/')) return jobView(hash.split('/')[2]);
    if (hash.startsWith('#/new')) return newJobView();
    return jobsView();
  } catch (e) { console.error(e); app.innerHTML = `<div class="card"><p class="bad">${h(e.shortMessage || e.message)}</p></div>`; }
}
window.addEventListener('hashchange', route);
renderNav();
route();

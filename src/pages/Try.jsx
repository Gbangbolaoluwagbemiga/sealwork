import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Braces, Check, Copy, Droplets, ExternalLink, FileLock2, KeyRound, Loader2, PenLine, RotateCcw, Send, ShieldCheck, Sparkles, Unlock, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { parseEther, keccak256 } from 'viem';
import { Button } from '@/components/ui/button.jsx';
import { Badge } from '@/components/ui/badge.jsx';
import { Card } from '@/components/ui/card.jsx';
import { useWallet } from '@/lib/wallet-context.jsx';
import { go } from '@/lib/router.js';
import { cn } from '@/lib/utils';

// A real end-to-end run with a brand-new account made in this browser: fund, register, bind, post, deliver, pay, open.
// Every step is a real testnet transaction, logged with explorer and JSON links.
const REST = 'https://api-testnet.qore.host';
const EXPLORER = 'https://explore.qore.network';
const FAUCET = 'https://dashboard.qorechain.io/faucet';
const LSK = 'sw-try-state';
const load = () => { try { return JSON.parse(localStorage.getItem(LSK) || '{}'); } catch { return {}; } };
const save = (s) => { try { localStorage.setItem(LSK, JSON.stringify(s)); } catch { /* private mode */ } };
const json = (o) => JSON.stringify(o, (_, v) => (typeof v === 'bigint' ? v.toString() : v), 2);

const STEPS = [
  { key: 'create', icon: UserPlus, title: 'Create a guest account', what: 'A fresh QoreChain account is generated in your browser: an ML-DSA-87 key pair and a secp256k1 key from one seed phrase. Testnet only; it lives in this browser.' },
  { key: 'fund', icon: Droplets, title: 'Get test QOR', what: 'Let the Sealwork demo faucet send you 0.6 QOR, or use the QoreChain faucet with your qor1 address.' },
  { key: 'register', icon: KeyRound, title: 'Register your post-quantum key', what: 'A hybrid-signed native transaction registers your ML-DSA-87 public key with proof of possession. The contract reads it from precompile 0x0a02.' },
  { key: 'bind', icon: ShieldCheck, title: 'Bind your encryption key', what: 'Your ML-KEM-1024 key is derived in the browser and bound to your address by an ML-DSA-87 signature the contract verifies. This also opens an EVM window scoped to Sealwork.' },
  { key: 'post', icon: PenLine, title: 'Post a tiny job', what: 'You escrow 0.05 QOR for one milestone and hire Tunde, the demo designer, with Ngozi from the arbiter registry.' },
  { key: 'deliver', icon: FileLock2, title: 'Tunde delivers, sealed', what: 'Tunde’s browser seals a file to your ML-KEM key and signs the receipt with ML-DSA-87. You can see it, but not open it yet.' },
  { key: 'accept', icon: Check, title: 'Review it, then decide', what: 'You can’t open the file yet, and Tunde can’t be paid yet. Judge his signed preview (or ask the AI to check it against the brief), then accept, or ask for changes and he redelivers. In the full app you can also dispute, and the arbiter rules.' },
  { key: 'claim', icon: Send, title: 'Tunde gets paid, the key goes public', what: 'Tunde claims by revealing the second key half. Payment and unlock happen in one transaction.' },
  { key: 'open', icon: Unlock, title: 'Open your file', what: 'Your browser combines K1 (from your ML-KEM key) with K2 (from the payment transaction) and decrypts the delivery.' },
];

export default function Try() {
  const { connect } = useWallet();
  const [st, setSt] = useState(load);
  const [acct, setAcct] = useState(null);
  const [bal, setBal] = useState(null);
  const [busy, setBusy] = useState('');
  const [log, setLog] = useState(() => load().log || []);
  const [file, setFile] = useState(null);
  const [pv, setPv] = useState(null);
  const [note, setNote] = useState('');
  const [aiNote, setAiNote] = useState(null);
  const [faucetBal, setFaucetBal] = useState(null);
  const FAUCET_MIN = 1; // 0.6 QOR for the guest plus the hybrid-signed send's gas, with margin
  const ctx = useRef({});
  const done = st.done || {};
  const set = (patch) => setSt((s) => { const n = { ...s, ...patch }; save({ ...n, log }); return n; });
  const mark = (key, extra = {}) => setSt((s) => { const n = { ...s, ...extra, done: { ...(s.done || {}), [key]: true } }; save({ ...n, log: ctx.current.log || log }); return n; });
  const addTx = (label, hash, type, receipt) => setLog((l) => { const n = [...l, { label, hash, type, receipt: receipt ? json(receipt) : null, at: Date.now() }]; ctx.current.log = n; save({ ...load(), log: n }); return n; });

  const mods = useCallback(async () => {
    if (ctx.current.m) return ctx.current.m;
    const [net, wallet, chain, C] = await Promise.all([import('@/net.js'), import('@/wallet.js'), import('@/lib/chain.js'), import('@/core.js')]);
    net.scopeWindowsTo([chain.ADDRESS]);
    ctx.current.m = { net, wallet, chain, C };
    return ctx.current.m;
  }, []);

  // restore an existing guest
  useEffect(() => { (async () => { const { wallet } = await mods(); if (wallet.hasGuest()) setAcct(await wallet.guestAccount()); })(); }, [mods]);
  // load the signed preview for the review step
  useEffect(() => { (async () => { if (!st.jobId || !done.deliver || done.accept || pv) return; const { chain, C } = await mods(); const job = await chain.loadJob(st.jobId); const last = job.events[0].findLast((e) => e.name === 'Delivered'); if (last) setPv(C.previewOf(last.args.envelope)); })().catch(() => {}); }, [st.jobId, done.deliver, done.accept, pv, mods]);
  // how much the demo faucet has left; when it runs low we point to the QoreChain faucet instead of failing
  useEffect(() => { (async () => { try { const { net, chain } = await mods(); const q = chain.DEPLOY.faucet?.qor; setFaucetBal(q ? Number(await net.balance(q)) / 1e6 : 0); } catch { setFaucetBal(0); } })(); }, [mods, done.fund]);
  // poll the balance
  useEffect(() => {
    if (!acct) return;
    let on = true;
    const tick = async () => { try { const { net } = await mods(); const b = Number(await net.balance(acct.cosmos)) / 1e6; if (on) { setBal(b); if (b >= 0.3 && !load().done?.fund) mark('fund'); } } catch { /* retry */ } };
    tick();
    const t = setInterval(tick, 5000);
    return () => { on = false; clearInterval(t); };
  }, [acct, mods]);

  const run = async (label, fn) => { setBusy(label); try { await fn(); } catch (e) { console.error(e); toast.error('That step didn’t go through', { description: e.shortMessage || e.message }); } finally { setBusy(''); } };
  const guestW = async () => { const { wallet } = await mods(); return wallet.connectGuest(); };

  const steps = {
    create: () => run('Generating keys…', async () => {
      const { wallet } = await mods();
      const a = await wallet.guestAccount({ create: true });
      setAcct(a); mark('create');
      toast.success('Guest account created', { description: a.cosmos });
    }),
    fund: () => run('Sending 0.6 QOR from the demo faucet…', async () => {
      const { net, wallet, chain } = await mods();
      const left = Number(await net.balance(chain.DEPLOY.faucet.qor)) / 1e6;
      setFaucetBal(left);
      if (left < FAUCET_MIN) throw new Error('The demo faucet is running low. Use the QoreChain faucet link instead with your qor1 address; this step completes on its own when the QOR arrives.');
      try {
        const h = await net.send(await wallet.personaAccount('faucet'), acct.cosmos, 600_000);
        addTx('Sealwork demo faucet sent you 0.6 QOR', h, 'native');
      } catch (e) { throw new Error(`The demo faucet couldn’t send right now (${e.shortMessage || e.message}). Use the QoreChain faucet link instead.`); }
    }),
    register: () => run('Registering your ML-DSA-87 key…', async () => {
      const { net } = await mods();
      const h = await net.ensureRegistered(acct);
      if (h !== 'already') addTx('ML-DSA-87 key registered with proof of possession', h, 'native');
      mark('register');
    }),
    bind: () => run('Deriving and binding your ML-KEM-1024 key…', async () => {
      const { chain } = await mods();
      const W = await guestW();
      const id = await chain.identity(W, { derive: true });
      if (!id.boundOk) { const rc = await chain.bindKey(W, id.keys); addTx('Encryption key bound (ML-DSA-87 verified on chain)', rc.transactionHash, 'evm', rc); }
      mark('bind');
    }),
    post: () => run('Funding the escrow…', async () => {
      const { chain } = await mods();
      const W = await guestW();
      const arbs = await chain.arbiters();
      const arb = arbs[0]?.address || chain.DEPLOY.demo.arbiter;
      const brief = 'A short welcome note, as a text file. Done means: it opens and says hello.';
      const now = BigInt(Math.floor(Date.now() / 1000));
      const rc = await chain.sendTx(W, 'createJob', [chain.ZERO, chain.DEPLOY.demo.freelancer, arb, [parseEther('0.05')], [now + 86400n * 3n], 300n, keccak256(new TextEncoder().encode(brief)), `Guest test job\n\n${brief}`], parseEther('0.05'));
      const id = Number(chain.eventsOf(rc).find((x) => x.eventName === 'JobCreated').args.id);
      addTx(`Job #${id} funded with 0.05 QOR`, rc.transactionHash, 'evm', rc);
      mark('post', { jobId: id });
    }),
    deliver: () => run('Tunde is sealing the file to your key…', async () => {
      const { chain, wallet, C } = await mods();
      const tunde = await wallet.connectPersona('freelancer', { confirm: false });
      const tid = await chain.identity(tunde);
      const id = BigInt(st.jobId);
      const [mine, arbKey, job] = await Promise.all([chain.recipientOf(acct.evm), chain.loadJob(id).then((j) => chain.recipientOf(j.arbiter)), chain.loadJob(id)]);
      const version = Number(job.milestones[0].deliveries) + 1;
      const change = st.change ? `\n\nVersion ${version}: updated as you asked: "${st.change}".` : '';
      const text = `Hello from Tunde!\n\nThis file was sealed with ML-KEM-1024 to your guest key ${acct.evm}\nand only opened once I was paid. Job #${st.jobId}, ${new Date().toUTCString()}.${change}`;
      const f = { name: 'welcome.txt', type: 'text/plain', bytes: new TextEncoder().encode(text) };
      const preview = { v: 1, name: f.name, type: f.type, size: f.bytes.length, note: st.change ? `Version ${version}, with your change: ${st.change}` : 'A short welcome note, as promised.', kind: 'text', data: 'Hello from Tunde!' };
      const d = await C.sealDelivery(f, { client: mine, arbiter: arbKey, self: C.recipientFromBytes(C.recipientBytes(tid.keys)) }, { jobId: Number(id), milestone: 0, version }, preview);
      const sig = await tunde.signPq(await chain.read('deliveryText', [id, 0n, version, d.delivery, d.keyCommit]));
      const rc = await chain.sendTx(tunde, 'deliver', [id, 0n, C.toHex(d.envelope), C.toHex(d.ciphertext), d.keyCommit, sig]);
      addTx(`Tunde delivered${version > 1 ? ` version ${version}` : ''}, sealed to your ML-KEM key (receipt ML-DSA-87 verified)`, rc.transactionHash, 'evm', rc);
      setPv(preview); setAiNote(null);
      mark('deliver');
    }),
    accept: () => run('Accepting…', async () => {
      const { chain } = await mods();
      const rc = await chain.sendTx(await guestW(), 'accept', [BigInt(st.jobId), 0n]);
      addTx('You accepted the delivery', rc.transactionHash, 'evm', rc);
      mark('accept');
    }),
    changes: () => run('Asking for changes…', async () => {
      const { chain } = await mods();
      const rc = await chain.sendTx(await guestW(), 'requestChanges', [BigInt(st.jobId), 0n, note.trim()]);
      addTx(`You asked for changes: “${note.trim()}”`, rc.transactionHash, 'evm', rc);
      setSt((s) => { const d = { ...(s.done || {}) }; delete d.deliver; delete d.accept; const n = { ...s, change: note.trim(), done: d }; save({ ...n, log: ctx.current.log || log }); return n; });
      setNote(''); setPv(null); setAiNote(null);
      toast.success('Sent back to Tunde', { description: 'The review window restarts when he redelivers. He still can’t be paid.' });
    }),
    aicheck: () => run('Asking the AI…', async () => {
      const { askAI } = await import('@/lib/ai.js');
      try { setAiNote(await askAI('preview', { preview: pv, criteria: 'A short welcome note, as a text file. Done means: it opens and says hello.', milestone: 'Welcome note' })); } catch (e) { setAiNote({ verdict: 'unclear', summary: e.message }); }
    }),
    claim: () => run('Tunde is claiming…', async () => {
      const { chain, wallet, C } = await mods();
      const tunde = await wallet.connectPersona('freelancer', { confirm: false });
      const tid = await chain.identity(tunde);
      const job = await chain.loadJob(st.jobId);
      const last = job.events[0].findLast((e) => e.name === 'Delivered');
      const rc = await chain.sendTx(tunde, 'claim', [BigInt(st.jobId), 0n, C.openOwnK2(last.args.envelope, tid.keys)]);
      addTx('Tunde paid 0.05 QOR and K2 released, in one transaction', rc.transactionHash, 'evm', rc);
      mark('claim');
    }),
    open: () => run('Decrypting in your browser…', async () => {
      const { chain, C } = await mods();
      const W = await guestW();
      const id = await chain.identity(W);
      const job = await chain.loadJob(st.jobId);
      const last = job.events[0].findLast((e) => e.name === 'Delivered');
      const rel = job.events[0].find((e) => e.name === 'KeyReleased');
      const f = await C.openDelivery({ ...last.args, keyPart: rel.args.keyPart, keys: id.keys, ctx: { jobId: Number(st.jobId), milestone: 0, version: Number(last.args.version) } });
      setFile(new TextDecoder().decode(f.bytes));
      mark('open');
    }),
  };

  const order = STEPS.map((s) => s.key);
  const next = order.find((k) => !done[k]);
  const restart = async () => { const { wallet } = await mods(); wallet.forgetGuest(); localStorage.removeItem(LSK); setSt({}); setLog([]); setAcct(null); setBal(null); setFile(null); };
  const copy = (t) => { navigator.clipboard?.writeText(t); toast.success('Copied'); };

  return (
    <div className="container max-w-6xl py-12">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl">
        <Badge variant="jade"><Sparkles className="mr-1 h-3 w-3" /> Try it live</Badge>
        <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Your own account, the whole flow, in five minutes.</h1>
        <p className="mt-3 text-muted-foreground">No wallet or personas needed. We make a fresh post-quantum account in your browser, fund it, and run a real job end to end. Every step is a testnet transaction you can inspect.</p>
      </motion.div>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-3">
          {STEPS.map((s, i) => {
            const isDone = !!done[s.key];
            const isNext = next === s.key;
            const I = s.icon;
            return (
              <motion.div key={s.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                <Card className={cn('p-5 transition', isNext ? 'border-gold-500/40 bg-gold-500/[0.03]' : isDone ? 'opacity-80' : 'opacity-50')}>
                  <div className="flex items-start gap-4">
                    <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1', isDone ? 'bg-jade-500/10 ring-jade-500/30' : isNext ? 'bg-gold-500/10 ring-gold-500/30' : 'bg-white/[0.03] ring-white/10')}>{isDone ? <Check className="h-5 w-5 text-jade-400" /> : <I className={cn('h-5 w-5', isNext ? 'text-gold-400' : 'text-muted-foreground')} />}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-muted-foreground">Step {i + 1}</div>
                      <div className="font-semibold">{s.title}</div>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.what}</p>
                      {s.key === 'create' && acct && (
                        <div className="mt-3 space-y-1 rounded-lg bg-black/30 p-3 text-xs">
                          <div className="flex items-center gap-2"><span className="w-10 text-muted-foreground">qor1</span><span className="hex truncate">{acct.cosmos}</span><button onClick={() => copy(acct.cosmos)} className="text-muted-foreground hover:text-foreground"><Copy className="h-3.5 w-3.5" /></button></div>
                          <div className="flex items-center gap-2"><span className="w-10 text-muted-foreground">EVM</span><span className="hex truncate">{acct.evm}</span></div>
                        </div>
                      )}
                      {s.key === 'fund' && acct && <div className="mt-2 text-xs text-muted-foreground">Balance: <span className="font-mono text-foreground">{bal == null ? '…' : `${bal.toFixed(3)} QOR`}</span> · checks every 5 s</div>}
                      {s.key === 'open' && file && <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-black/40 p-3 font-mono text-xs text-jade-200">{file}</pre>}
                      {isNext && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {s.key === 'accept' ? (
                            <div className="w-full space-y-3">
                              {pv && (
                                <div className="rounded-lg border border-white/[0.08] bg-black/30 p-3 text-sm">
                                  <div className="text-xs text-muted-foreground">Signed public preview · covered by Tunde’s ML-DSA-87 receipt</div>
                                  <div className="mt-1 font-medium">{pv.name} <span className="text-muted-foreground">· {pv.size} B</span></div>
                                  <div className="text-zinc-300">{pv.note}</div>
                                  <pre className="mt-2 rounded bg-black/40 p-2 font-mono text-xs text-zinc-400">{pv.data}…</pre>
                                </div>
                              )}
                              {aiNote && <div className="rounded-lg border border-violet-400/25 bg-violet-400/[0.05] p-3 text-xs text-violet-100"><span className="font-semibold capitalize">{aiNote.verdict}:</span> {aiNote.summary}{Array.isArray(aiNote.checks) && <ul className="mt-1 list-disc pl-4">{aiNote.checks.map((c, k) => <li key={k}>{c}</li>)}</ul>}</div>}
                              <div className="flex flex-wrap gap-2">
                                <Button onClick={steps.accept} disabled={!!busy} data-act="try-accept">{busy ? <><Loader2 className="animate-spin" /> {busy}</> : <><Check /> Accept</>}</Button>
                                <Button variant="ghost" onClick={steps.aicheck} disabled={!!busy || !pv}><Sparkles /> AI check</Button>
                              </div>
                              <div className="flex flex-col gap-2 sm:flex-row">
                                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={160} placeholder="Not happy? e.g. Please add today’s date" className="h-10 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 text-sm outline-none focus:border-gold-500/50" />
                                <Button variant="secondary" onClick={steps.changes} disabled={!!busy || !note.trim()} data-act="try-changes"><RotateCcw /> Ask for changes</Button>
                              </div>
                            </div>
                          ) : s.key === 'fund' ? (faucetBal != null && faucetBal < FAUCET_MIN ? (
                            <div className="w-full space-y-2">
                              <div className="rounded-lg border border-gold-500/30 bg-gold-500/[0.06] p-3 text-xs text-gold-100">The Sealwork demo faucet is running low. Use the QoreChain faucet link instead: paste your qor1 address there, and this step completes on its own when the QOR arrives.</div>
                              <div className="flex flex-wrap gap-2"><Button asChild><a href={FAUCET} target="_blank" rel="noreferrer"><ExternalLink /> Use the QoreChain faucet</a></Button><Button variant="secondary" onClick={() => copy(acct.cosmos)}><Copy /> Copy my qor1 address</Button></div>
                            </div>
                          ) : (<>
                            <Button onClick={steps.fund} disabled={!!busy || faucetBal == null} data-act="try-fund">{busy ? <Loader2 className="animate-spin" /> : <Droplets />} Send me 0.6 QOR</Button>
                            <Button variant="secondary" asChild><a href={FAUCET} target="_blank" rel="noreferrer"><ExternalLink /> QoreChain faucet</a></Button>
                            {faucetBal != null && <span className="self-center text-xs text-muted-foreground">demo faucet: {faucetBal.toFixed(1)} QOR left</span>}
                          </>)) : (
                            <Button onClick={steps[s.key]} disabled={!!busy || (s.key !== 'create' && !acct)} data-act={`try-${s.key}`}>{busy ? <><Loader2 className="animate-spin" /> {busy}</> : <>{s.title} <ArrowRight /></>}</Button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              </motion.div>
            );
          })}
          <AnimatePresence>
            {done.open && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <Card className="glow flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
                  <div className="flex-1"><div className="font-semibold">Done: you ran Sealwork end to end with your own keys.</div><p className="mt-1 text-sm text-muted-foreground">Keep going as this guest: post on the job board, apply to jobs, or become an arbiter.</p></div>
                  <Button onClick={async () => { await connect('guest'); go('/app'); }}>Continue in the app <ArrowRight /></Button>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3">
              <div className="text-sm font-semibold">Transactions</div>
              {acct && <button onClick={restart} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><RotateCcw className="h-3.5 w-3.5" /> Start over</button>}
            </div>
            <div className="max-h-[70vh] space-y-2 overflow-auto p-4">
              {log.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Each step’s transaction appears here, with explorer and JSON links.</p>}
              {log.map((t, k) => <TxRow key={k} t={t} />)}
            </div>
          </Card>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Testnet only. The guest phrase is stored in this browser’s localStorage so you can come back; “Start over” forgets it.</p>
        </div>
      </div>
    </div>
  );
}

function TxRow({ t }) {
  const [open, setOpen] = useState(false);
  const native = t.type === 'native';
  return (
    <div className="rounded-xl border border-white/[0.07] bg-black/20 p-3">
      <div className="text-sm">{t.label}</div>
      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
        <span className="hex text-muted-foreground">{String(t.hash).slice(0, 18)}…</span>
        <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">{native ? 'native · hybrid-signed' : 'EVM'}</span>
        <a href={`${EXPLORER}/tx/${t.hash}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-gold-400 hover:underline">Explorer <ExternalLink className="h-3 w-3" /></a>
        {native
          ? <a href={`${REST}/cosmos/tx/v1beta1/txs/${t.hash}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-gold-400 hover:underline"><Braces className="h-3 w-3" /> JSON</a>
          : t.receipt && <button onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-gold-400 hover:underline"><Braces className="h-3 w-3" /> {open ? 'Hide' : 'JSON'}</button>}
      </div>
      {open && t.receipt && <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-black/50 p-2 font-mono text-[10px] text-zinc-400">{t.receipt}</pre>}
    </div>
  );
}

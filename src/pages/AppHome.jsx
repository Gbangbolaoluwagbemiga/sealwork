import { motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Briefcase, Gavel, Sparkles, CheckCircle2, CircleAlert, KeyRound, Loader2, Plus, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.jsx';
import { Badge } from '@/components/ui/badge.jsx';
import { Card } from '@/components/ui/card.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs.jsx';
import { Avatar } from '@/components/Avatar.jsx';
import { useWallet } from '@/lib/wallet-context.jsx';
import { ZERO, DEPLOY, read, sendTx, bindKey, jobsOf, money, roleIn, short, STATE, txUrl } from '@/lib/chain.js';
import { go } from '@/lib/router.js';

const PERSONA_CARDS = [
  { role: 'client', name: 'Ada', title: 'The client', blurb: 'Runs a Lagos bakery. Needs a brand kit and won’t pay for files she can’t check.' },
  { role: 'freelancer', name: 'Tunde', title: 'The designer', blurb: 'Delivers the brand kit, sealed. Gets paid the moment Ada can open it.' },
  { role: 'arbiter', name: 'Ngozi', title: 'The arbiter', blurb: 'Opens the work only if there is a dispute, and signs a ruling the contract verifies.' },
];

export default function AppHome() {
  const { W, restoring } = useWallet();
  if (!W && restoring) return <div className="container grid place-items-center py-40 text-sm text-muted-foreground"><Loader2 className="h-6 w-6 animate-spin" /><div className="mt-3">Reconnecting your wallet…</div></div>;
  return W ? <Dashboard /> : <Connect />;
}

function Connect() {
  const { connect, qorex, connecting, step, redetect } = useWallet();
  useEffect(() => { const t = setTimeout(() => { import('../wallet.js'); import('@/lib/chain.js'); }, 300); return () => clearTimeout(t); }, []); // warm the crypto bundle while the person decides
  const [checking, setChecking] = useState(false);
  const retry = async () => { setChecking(true); const ok = await redetect(); setChecking(false); if (!ok) toast.error('Still no QoreX here', { description: 'Unlock QoreX, check it is installed in this browser profile, then try again. You can also reload the page.' }); };
  return (
    <div className="container max-w-5xl py-16">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-center">
        <Badge>Sealwork app</Badge>
        <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Choose how to enter</h1>
        <p className="mx-auto mt-3 max-w-xl text-muted-foreground">Use your own post-quantum keys with QoreX, or step into one of three funded testnet personas and play the whole story yourself.</p>
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
        <Card className="mx-auto mt-10 flex max-w-2xl flex-col items-center justify-between gap-4 p-6 sm:flex-row">
          <div className="flex items-center gap-4">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-sky-400/10 ring-1 ring-sky-400/30"><Wallet className="h-6 w-6 text-sky-300" /></span>
            <div><div className="font-semibold">QoreX wallet</div><div className="text-sm text-muted-foreground">{connecting === 'qorex' && step ? <span className="text-gold-300">{step}</span> : qorex ? 'Detected. Switch it to Testnet first.' : 'Not detected yet. Unlock it, or check it’s installed in this browser profile.'}</div></div>
          </div>
          {qorex ? <Button onClick={() => connect('qorex')} disabled={!!connecting}>{connecting === 'qorex' ? <Loader2 className="animate-spin" /> : <Wallet />} Connect QoreX</Button> : <div className="flex gap-2"><Button variant="secondary" onClick={retry} disabled={checking}>{checking ? <Loader2 className="animate-spin" /> : <RefreshCw />} Try again</Button><Button variant="ghost" asChild><a href="https://docs.qorechain.io/qorex" target="_blank" rel="noreferrer">Get QoreX</a></Button></div>}
        </Card>
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <Card className="mx-auto mt-4 flex max-w-2xl flex-col items-center justify-between gap-4 p-6 sm:flex-row">
          <div className="flex items-center gap-4">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-jade-500/10 ring-1 ring-jade-500/30"><Sparkles className="h-6 w-6 text-jade-300" /></span>
            <div><div className="font-semibold">Fresh guest account</div><div className="text-sm text-muted-foreground">New post-quantum keys made in your browser, funded on testnet, guided step by step.</div></div>
          </div>
          <Button variant="secondary" onClick={() => go('/try')}>Try it live <ArrowRight /></Button>
        </Card>
      </motion.div>
      <div className="my-10 flex items-center gap-4 text-xs uppercase tracking-widest text-muted-foreground"><span className="h-px flex-1 bg-white/10" />or play a persona<span className="h-px flex-1 bg-white/10" /></div>
      <div className="grid gap-4 md:grid-cols-3">
        {PERSONA_CARDS.map((p, i) => (
          <motion.button key={p.role} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 + i * 0.06 }} whileHover={{ y: -4 }} onClick={() => connect(p.role)} disabled={!!connecting} className="group text-left">
            <Card className="h-full p-6 transition group-hover:border-gold-500/40">
              <div className="flex items-center gap-3"><Avatar role={p.role} size={44} /><div><div className="font-semibold">{p.name}</div><div className="text-xs text-muted-foreground">{p.title}</div></div></div>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{p.blurb}</p>
              <div className="mt-5 flex items-center gap-1.5 text-sm font-semibold text-gold-400">{connecting === p.role ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Enter as {p.name} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></div>
            </Card>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

function Dashboard() {
  const { W, id, refreshIdentity } = useWallet();
  const [jobs, setJobs] = useState(null);
  const [tab, setTab] = useState('all');
  const load = useCallback(async () => { setJobs(null); try { setJobs(await jobsOf(W.evm)); } catch (e) { toast.error('Could not read jobs', { description: e.message }); setJobs([]); } }, [W]);
  useEffect(() => { load(); }, [load]);
  const shown = (jobs || []).filter((j) => tab === 'all' || roleIn(j, W.evm) === tab);
  const needsAction = (j) => {
    const r = roleIn(j, W.evm);
    return j.milestones.some((m) => { const s = STATE[m.state]; return (r === 'freelancer' && ['Open', 'Accepted', 'Ruled'].includes(s)) || (r === 'client' && s === 'Delivered') || (r === 'arbiter' && s === 'Disputed'); });
  };

  return (
    <div className="container py-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="text-sm text-muted-foreground">Welcome back</div>
          <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight">{W.kind === 'demo' ? W.name.split(',')[0] : 'Your workspace'}</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={load}><RefreshCw /> Refresh</Button>
          <Button variant="secondary" onClick={() => go('/board')}><Briefcase /> Job board</Button>
          <Button onClick={() => go('/new')}><Plus /> Post a job</Button>
        </div>
      </div>

      <IdentityPanel W={W} id={id} onChange={() => refreshIdentity(W)} />
      {id?.boundOk && id?.ready && <ArbiterCard W={W} />}

      <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold">Jobs</h2>
        <Tabs value={tab} onValueChange={setTab}><TabsList>{['all', 'client', 'freelancer', 'arbiter'].map((t) => <TabsTrigger key={t} value={t} className="capitalize">{t === 'all' ? 'All' : `As ${t}`}</TabsTrigger>)}</TabsList></Tabs>
      </div>
      <div className="mt-5 grid gap-3">
        {jobs === null && [0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.02]" />)}
        {jobs && shown.length === 0 && (
          <Card className="grid place-items-center p-12 text-center">
            <KeyRound className="h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-muted-foreground">No jobs here yet. Post one, or take one from the job board.</p>
            <div className="mt-5 flex gap-2"><Button onClick={() => go('/new')}><Plus /> Post a job</Button><Button variant="secondary" onClick={() => go('/board')}><Briefcase /> Job board</Button></div>
          </Card>
        )}
        {shown.map((j, i) => {
          const r = roleIn(j, W.evm);
          const done = j.milestones.filter((m) => ['Paid', 'Refunded'].includes(STATE[m.state])).length;
          const act = needsAction(j);
          return (
            <motion.a key={String(j.id)} href={`#/job/${j.id}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="group">
              <Card className="flex flex-col gap-4 p-5 transition group-hover:border-white/20 sm:flex-row sm:items-center">
                <Avatar role={r} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="truncate font-semibold">{j.title}</span><Badge variant={{ client: 'blue', freelancer: 'default', arbiter: 'violet' }[r] || 'outline'}>{r}</Badge>{act && <Badge variant="jade">Your move</Badge>}{j.milestones.length > 0 && done === j.milestones.length && <Badge variant="jade">✓ Completed</Badge>}</div>
                  <div className="mt-1 text-xs text-muted-foreground">#{String(j.id)} · client <span className="hex">{short(j.client)}</span> · freelancer <span className="hex">{j.freelancer.toLowerCase() === ZERO ? 'open, on the job board' : short(j.freelancer)}</span></div>
                </div>
                <div className="flex items-center gap-5">
                  <div className="text-right"><div className="font-semibold">{money(j.token, j.total)}</div><div className="text-xs text-muted-foreground">{done}/{j.milestones.length} milestones settled</div></div>
                  <div className="flex gap-1">{j.milestones.map((m, k) => <span key={k} className={`h-8 w-1.5 rounded-full ${{ Paid: 'bg-jade-500', Refunded: 'bg-zinc-500', Delivered: 'bg-gold-500', Accepted: 'bg-jade-500/60', Disputed: 'bg-red-400', Ruled: 'bg-violet-400' }[STATE[m.state]] || 'bg-white/10'}`} />)}</div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-foreground" />
                </div>
              </Card>
            </motion.a>
          );
        })}
      </div>
    </div>
  );
}

function IdentityPanel({ W, id, onChange }) {
  const [busy, setBusy] = useState(false);
  const bind = async () => {
    setBusy(true);
    try {
      const { identity } = await import('@/lib/chain.js');
      const cur = id?.keys ? id : await identity(W, { derive: true });
      const rc = await bindKey(W, cur.keys);
      toast.success('Encryption key bound', { description: 'Your ML-DSA-87 signature was verified on chain.', action: { label: 'View tx', onClick: () => window.open(txUrl(rc.transactionHash)) } });
      onChange();
    } catch (e) { toast.error('Binding failed', { description: e.shortMessage || e.message }); } finally { setBusy(false); }
  };
  const Row = ({ ok, title, desc, children }) => (
    <div className="flex gap-3">
      {ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-jade-400" /> : <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-gold-400" />}
      <div><div className="text-sm font-semibold">{title}</div><div className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{desc}</div>{children}</div>
    </div>
  );
  return (
    <Card className="mt-8 grid gap-6 p-6 md:grid-cols-[auto_1fr_1fr_1fr] md:items-start">
      <span className="hidden h-12 w-12 place-items-center rounded-2xl bg-jade-500/10 ring-1 ring-jade-500/30 md:grid"><ShieldCheck className="h-6 w-6 text-jade-400" /></span>
      {!id ? <div className="col-span-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Reading your post-quantum identity…</div> : id.error ? <div className="col-span-3 text-sm text-red-300">{id.error}</div> : (
        <>
          <Row ok={id.ready} title="ML-DSA-87 signing key" desc={id.ready ? 'Registered on QoreChain with proof of possession. The contract reads it from 0x0a02.' : W.mismatch ? `QoreX signs website transactions with its Ethereum account (coin 60) ${short(W.evm)}, a different account from ${W.qor.slice(0, 10)}…. Fund it and register its key: in QoreX tap “MetaMask on QoreChain · Tap to see how”, send it test QOR at the address below, then make one transfer from it.` : 'Not registered yet. QoreX registers it with your first transfer: send yourself a little test QOR.'}>
            {!id.ready && W.mismatch && W.evmQor && <button onClick={() => { navigator.clipboard?.writeText(W.evmQor); toast.success('Copied', { description: W.evmQor }); }} className="hex mt-2 block break-all rounded-lg border border-gold-500/30 bg-gold-500/[0.06] px-2 py-1.5 text-left text-[11px] text-gold-200 hover:bg-gold-500/10">{W.evmQor} · copy</button>}
          </Row>
          <Row ok={id.boundOk} title="ML-KEM-1024 encryption key" desc={id.boundOk ? 'Bound to your address by an ML-DSA-87 signature, verified on chain.' : 'Not bound yet. One signature derives your keys, a second binds them.'}>
            {!id.boundOk && id.ready && <Button size="sm" className="mt-3" onClick={bind} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <KeyRound />} Bind my encryption key</Button>}
          </Row>
          <Row ok={id.inRegistry || id.boundOk} title="QoreChain KEM registry" desc={id.inRegistry ? 'The same key is published in the chain’s KEM registry.' : id.registry?.registered ? 'Your wallet publishes its own key in the registry. Sealwork uses the key bound here, which your wallet signed.' : 'Optional. Personas publish here; QoreX manages your registry entry itself.'} />
        </>
      )}
    </Card>
  );
}

function ArbiterCard({ W }) {
  const [info, setInfo] = useState(null);
  const [name, setName] = useState('');
  const [fee, setFee] = useState('1');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => read('arbiterInfo', [W.evm]).then(([n, f, active]) => { setInfo({ name: n, feeBps: Number(f), active }); if (n) { setName(n); setFee(String(Number(f) / 100)); } }).catch(() => setInfo({})), [W]);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    setBusy(true);
    try {
      const bps = Math.round(parseFloat(fee || '0') * 100);
      if (!name.trim() || bps < 0 || bps > 1000) throw new Error('Give a name and a fee between 0% and 10%.');
      const rc = await sendTx(W, 'registerArbiter', [name.trim(), bps]);
      toast.success(info?.active ? 'Arbiter profile updated' : 'You’re in the arbiter registry', { description: 'Clients can now pick you when they create a job.', action: { label: 'View tx', onClick: () => window.open(txUrl(rc.transactionHash)) } });
      await load();
    } catch (e) { toast.error('Could not register', { description: e.shortMessage || e.message }); } finally { setBusy(false); }
  };
  // arbitrating is by invitation: the admin lists invited addresses in deployments/testnet.json (arbiterInvites);
  // people already in the on-chain registry keep seeing their card so they can update or retire
  const invited = (DEPLOY.arbiterInvites || []).some((a) => a.toLowerCase() === W.evm.toLowerCase());
  if (!info || (!info.active && !invited)) return null;
  return (
    <Card className="mt-4 flex flex-col gap-4 p-6 md:flex-row md:items-center">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-400/10 ring-1 ring-violet-400/30"><Gavel className="h-5 w-5 text-violet-300" /></span>
      <div className="flex-1">
        <div className="font-semibold">{info.active ? `You arbitrate as “${info.name}” · ${info.feeBps / 100}% fee` : 'You’re invited to arbitrate on Sealwork'}</div>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Arbiters open disputed work with their ML-KEM key and sign rulings with ML-DSA-87. Your fee is paid only on a milestone you rule on.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={48} placeholder="Display name" className="w-44" />
        <div className="relative w-24"><Input type="number" min="0" max="10" step="0.5" value={fee} onChange={(e) => setFee(e.target.value)} className="pr-7" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span></div>
        <Button variant="secondary" onClick={save} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Gavel />} {info.active ? 'Update' : 'Join registry'}</Button>
      </div>
    </Card>
  );
}

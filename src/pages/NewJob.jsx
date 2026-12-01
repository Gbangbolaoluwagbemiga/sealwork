import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Sparkles, Wand2, Globe2, Loader2, Lock, Plus, Trash2, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { encodeFunctionData, getAddress, isAddress, keccak256, parseEther, parseUnits, toBytes } from 'viem';
import { Button } from '@/components/ui/button.jsx';
import { Card } from '@/components/ui/card.jsx';
import { Input, Label, Textarea } from '@/components/ui/input.jsx';
import { Select } from '@/components/ui/select.jsx';
import { Avatar } from '@/components/Avatar.jsx';
import { useWallet } from '@/lib/wallet-context.jsx';
import { abi, ADDRESS, DEPLOY, ERC20_ABI, arbiters as loadArbiters, FUSD, LS, ZERO, eventsOf, money, sendTx, short, txUrl } from '@/lib/chain.js';
import { pub } from '@/net.js';
import { go } from '@/lib/router.js';
import { askAI } from '@/lib/ai.js';

export default function NewJob() {
  const { W, restoring } = useWallet();
  const demo = W?.kind === 'demo';
  const [title, setTitle] = useState(demo ? 'Brand kit for Kneaded & Co.' : '');
  const [brief, setBrief] = useState(demo ? 'Logo in SVG and PNG, a one-page palette PDF, and three colourways. Done means: files open, colours match the palette.' : '');
  const [who, setWho] = useState('open');
  const [fl, setFl] = useState(demo ? DEPLOY.demo?.freelancer || '' : '');
  const [arbs, setArbs] = useState(null);
  const [arMode, setArMode] = useState('custom');
  const [ar, setAr] = useState('');
  useEffect(() => { loadArbiters().then((list) => { const mine = list.filter((a) => a.address.toLowerCase() !== W?.evm.toLowerCase()); setArbs(mine); if (mine.length) setArMode(mine[0].address); }).catch(() => setArbs([])); }, [W]);
  const open = who === 'open';
  const arAddr = arMode === 'custom' ? ar : arMode;
  const arPick = (arbs || []).find((a) => a.address === arMode);
  const [cur, setCur] = useState('qor');
  const [usdBal, setUsdBal] = useState(0n);
  const [ms, setMs] = useState([{ amt: demo ? '0.3' : '', days: 3, label: 'Logo + palette' }, { amt: demo ? '0.2' : '', days: 7, label: 'Colourways' }]);
  const [review, setReview] = useState(demo ? '300' : '259200');
  const [busy, setBusy] = useState('');
  const [ask, setAsk] = useState('');
  const [budget, setBudget] = useState('');
  const [ai, setAi] = useState({ busy: false, tips: [] });
  const autopilot = async () => {
    setAi({ busy: true, tips: [] });
    try {
      const o = await askAI('brief', { request: ask, budget, unit });
      const b = parseFloat(budget) || 0;
      if (o.title) setTitle(o.title.slice(0, 80));
      if (o.brief) setBrief(o.brief);
      if (Array.isArray(o.milestones) && o.milestones.length) setMs(o.milestones.slice(0, 4).map((m) => ({ label: String(m.label || '').slice(0, 40), days: Math.min(60, Math.max(1, Math.round(+m.days || 7))), amt: b ? String(Math.round(b * (+m.share || 0) * 1e4) / 1e4) : '' })));
      setAi({ busy: false, tips: o.tips || [] });
      toast.success('Draft ready', { description: 'Review and edit it before you fund anything. The AI never touches your money.' });
    } catch (e) { setAi({ busy: false, tips: [] }); toast.error('Autopilot is unavailable', { description: e.message }); }
  };

  useEffect(() => { if (!W && !restoring) go('/app'); }, [W, restoring]);
  useEffect(() => { if (W) pub.readContract({ address: FUSD, abi: ERC20_ABI, functionName: 'balanceOf', args: [W.evm] }).then((b) => { setUsdBal(b); if (b >= 1_000000n) setCur('usd'); }).catch(() => {}); }, [W]);

  const unit = cur === 'usd' ? 'fUSD' : 'QOR';
  const total = useMemo(() => ms.reduce((s, m) => s + (+m.amt || 0), 0), [ms]);
  if (!W) return null;

  const create = async () => {
    try {
      if (!title.trim()) throw new Error('Give the job a title.');
      const [ready, myKey] = await Promise.all([pub.readContract({ address: ADDRESS, abi, functionName: 'pqReady', args: [W.evm] }).catch(() => false), pub.readContract({ address: ADDRESS, abi, functionName: 'sealKeyHash', args: [W.evm] })]);
      if (!ready) throw new Error(W.kind === 'qorex' ? (W.mismatch ? `QoreX signs website transactions with its Ethereum account (coin 60) ${short(W.evm)}, which has no post-quantum key yet. Your key is on ${W.qor.slice(0, 10)}…, a different account. Open My jobs: it shows the address to fund, then follow “MetaMask on QoreChain · Tap to see how” in QoreX.` : 'Your QoreX account has no post-quantum key on chain yet, so QoreChain won’t accept EVM transactions from it. In QoreX, send yourself 0.01 test QOR (that registers your ML-DSA-87 key), then bind your encryption key on My jobs.') : 'This account has no post-quantum key registered yet.');
      if (/^0x0+$/.test(myKey)) throw new Error('Bind your encryption key first: open My jobs and click “Bind my encryption key”. The contract needs it so deliveries can be sealed to you.');
      if (!open && !isAddress(fl)) throw new Error('Enter a valid 0x address for the freelancer, or post the job openly.');
      if (!isAddress(arAddr)) throw new Error('Enter a valid 0x address for the arbiter, or use the Sealwork testnet arbiter.');
      if ([...(open ? [] : [fl]), arAddr].some((a) => a.toLowerCase() === W.evm.toLowerCase())) throw new Error('You can’t be the freelancer or the arbiter on your own job.');
      if (!open && fl.toLowerCase() === arAddr.toLowerCase()) throw new Error('The freelancer and the arbiter must be different people.');
      const parties = [...(open ? [] : [[fl, 'freelancer']]), [arAddr, 'arbiter']];
      const keysOf = await Promise.all(parties.map(([a]) => pub.readContract({ address: ADDRESS, abi, functionName: 'sealKeyHash', args: [getAddress(a)] })));
      const unbound = parties.filter((_, k) => /^0x0+$/.test(keysOf[k])).map(([, r]) => r);
      if (unbound.length) throw new Error(`The ${unbound.join(' and the ')} hasn’t bound a Sealwork encryption key yet. Ask them to open Sealwork, connect QoreX and click “Bind my encryption key”, then try again.`);
      const usd = cur === 'usd';
      const amts = ms.map((m) => (usd ? parseUnits(m.amt || '0', 6) : parseEther(m.amt || '0')));
      if (amts.some((a) => a <= 0n)) throw new Error('Every milestone needs an amount.');
      const now = BigInt(Math.floor(Date.now() / 1000));
      const dues = ms.map((m) => now + BigInt(Math.max(1, +m.days || 1)) * 86400n);
      const sum = amts.reduce((a, b) => a + b, 0n);
      if (usd) {
        if (usdBal < sum) throw new Error(`You hold ${money(FUSD, usdBal)}. Get fUSD from the QoreChain faucet first.`);
        const allow = await pub.readContract({ address: FUSD, abi: ERC20_ABI, functionName: 'allowance', args: [W.evm, ADDRESS] });
        if (allow < sum) { setBusy('Approving fUSD…'); await W.send({ to: FUSD, data: encodeFunctionData({ abi: ERC20_ABI, functionName: 'approve', args: [ADDRESS, sum] }) }); }
      }
      setBusy('Funding escrow…');
      // the brief rides after the title so freelancers can read it on the job board; the terms hash proves it is the agreed one
      const fullTitle = title.trim() + (brief.trim() ? `\n\n${brief}` : '');
      const rc = open
        ? await sendTx(W, 'postJob', [usd ? FUSD : ZERO, getAddress(arAddr), amts, dues, BigInt(review), keccak256(toBytes(brief)), fullTitle], usd ? 0n : sum)
        : await sendTx(W, 'createJob', [usd ? FUSD : ZERO, getAddress(fl), getAddress(arAddr), amts, dues, BigInt(review), keccak256(toBytes(brief)), fullTitle], usd ? 0n : sum);
      const id = eventsOf(rc).find((x) => x.eventName === 'JobCreated').args.id;
      LS.set(`sw-brief-${id}`, brief);
      LS.set(`sw-labels-${id}`, JSON.stringify(ms.map((m) => m.label)));
      toast.success(open ? `Job #${id} posted to the job board` : `Job #${id} funded`, { description: `${total.toFixed(2)} ${unit} in escrow.${open ? ' Freelancers can apply now; you pick one.' : ''}`, action: { label: 'View tx', onClick: () => window.open(txUrl(rc.transactionHash)) } });
      go(`/job/${id}`);
    } catch (e) { toast.error('Could not create the job', { description: e.shortMessage || e.message }); } finally { setBusy(''); }
  };

  return (
    <div className="container max-w-6xl py-10">
      <a href="#/app" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back</a>
      <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight">New job</h1>
      <p className="mt-2 text-muted-foreground">Escrow the money now. The freelancer is paid only by unlocking the work for you.</p>
      <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="space-y-6 p-6">
          <div className="rounded-xl border border-violet-400/25 bg-violet-400/[0.04] p-4">
            <div className="flex items-center gap-2 text-sm font-semibold"><Wand2 className="h-4 w-4 text-violet-300" /> Brief Autopilot <span className="rounded-full border border-violet-400/30 px-2 py-0.5 text-[10px] font-medium text-violet-200">AI · optional</span></div>
            <p className="mt-1 text-xs text-muted-foreground">Describe what you need in plain words. It drafts the title, acceptance criteria and milestones. You edit everything before posting, and the AI never touches funds or sealed files.</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Input value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={600} placeholder="e.g. Logo and Instagram templates for my bakery in Lagos" className="sm:flex-1" />
              <div className="relative sm:w-32"><Input type="number" min="0" step="0.1" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Budget" className="pr-12" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unit}</span></div>
              <Button variant="secondary" onClick={autopilot} disabled={ai.busy || ask.trim().length < 8} data-act="autopilot">{ai.busy ? <Loader2 className="animate-spin" /> : <Sparkles />} Draft it</Button>
            </div>
            {ai.tips.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-violet-100/80">{ai.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>}
          </div>
          <div className="space-y-2"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="What is being made" /></div>
          <div className="space-y-2"><Label>Brief and acceptance criteria</Label><Textarea value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="What counts as done. Its hash is stored on chain, so neither side can change it later." /></div>
          <div className="space-y-2">
            <Label>Who does it?</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {[['open', Globe2, 'Post it on the job board', 'Freelancers apply by signing your brief and arbiter with ML-DSA-87. You pick one.'], ['direct', UserCheck, 'A freelancer I know', 'Name their address. They must have bound a Sealwork key.']].map(([v, I, t, d]) => (
                <button key={v} type="button" onClick={() => setWho(v)} className={`rounded-xl border p-4 text-left transition ${who === v ? 'border-gold-500/60 bg-gold-500/[0.06]' : 'border-white/10 hover:border-white/20'}`}>
                  <div className="flex items-center gap-2 text-sm font-semibold"><I className={`h-4 w-4 ${who === v ? 'text-gold-400' : 'text-muted-foreground'}`} />{t}</div>
                  <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{d}</div>
                </button>
              ))}
            </div>
            <AnimatePresence initial={false}>{!open && <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}><Input className="hex mt-2" value={fl} onChange={(e) => setFl(e.target.value.trim())} placeholder="Freelancer address, 0x…" /></motion.div>}</AnimatePresence>
          </div>
          <div className="space-y-2">
            <Label>Arbiter (only steps in if there is a dispute)</Label>
            <Select value={arMode} onValueChange={setArMode} options={[...(arbs || []).map((a) => ({ value: a.address, label: `${a.name} · ${a.feeBps / 100}% fee · ${short(a.address)}` })), { value: 'custom', label: 'Someone else (enter an address)' }]} />
            {arMode === 'custom' ? <Input className="hex" value={ar} onChange={(e) => setAr(e.target.value.trim())} placeholder="Arbiter address, 0x…" /> : <p className="text-xs leading-relaxed text-muted-foreground">From the on-chain arbiter registry. Their fee comes out of a milestone only if it’s disputed and they rule.{arPick?.name?.includes('demo') ? ' This is the shared testnet demo arbiter: its keys are public, so pick your own for anything real.' : ''}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label>Pay in</Label><Select value={cur} onValueChange={setCur} options={[{ value: 'qor', label: 'QOR' }, { value: 'usd', label: `fUSD (testnet stablecoin)${usdBal ? ` · you hold ${money(FUSD, usdBal)}` : ''}` }]} /></div>
            <div className="space-y-2"><Label>Review window</Label><Select value={review} onValueChange={setReview} options={[{ value: '300', label: '5 minutes (demo)' }, { value: '86400', label: '1 day' }, { value: '259200', label: '3 days' }, { value: '604800', label: '7 days' }]} /></div>
          </div>
          <div className="space-y-3">
            <Label>Milestones</Label>
            <AnimatePresence initial={false}>
              {ms.map((m, i) => (
                <motion.div key={i} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="grid grid-cols-[1fr_80px_auto] items-center gap-2 sm:grid-cols-[1fr_110px_90px_auto]">
                  <Input className="col-span-3 sm:col-span-1" value={m.label} onChange={(e) => setMs(ms.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} placeholder={`Milestone ${i + 1}`} />
                  <div className="relative"><Input type="number" min="0" step="0.01" value={m.amt} onChange={(e) => setMs(ms.map((x, k) => (k === i ? { ...x, amt: e.target.value } : x)))} placeholder="0.00" className="pr-12" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unit}</span></div>
                  <div className="relative"><Input type="number" min="1" value={m.days} onChange={(e) => setMs(ms.map((x, k) => (k === i ? { ...x, days: e.target.value } : x)))} className="pr-9" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">d</span></div>
                  <Button variant="ghost" size="icon" disabled={ms.length === 1} onClick={() => setMs(ms.filter((_, k) => k !== i))}><Trash2 /></Button>
                </motion.div>
              ))}
            </AnimatePresence>
            <Button variant="outline" size="sm" onClick={() => setMs([...ms, { amt: '', days: 7, label: '' }])} disabled={ms.length >= 20}><Plus /> Add milestone</Button>
          </div>
        </Card>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <Card className="glow overflow-hidden">
            <div className="border-b border-white/[0.06] bg-white/[0.02] p-6">
              <div className="text-xs uppercase tracking-widest text-muted-foreground">Escrow preview</div>
              <div className="mt-2 font-display text-2xl font-semibold">{title || 'Untitled job'}</div>
              <motion.div key={total + unit} initial={{ scale: 0.96, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} className="mt-4 text-4xl font-bold tracking-tight">{total.toFixed(2)} <span className="text-lg text-muted-foreground">{unit}</span></motion.div>
            </div>
            <div className="space-y-4 p-6">
              {[['You', 'client', W.evm], ['Freelancer', 'freelancer', open ? 'board' : fl], ['Arbiter', 'arbiter', arAddr]].map(([l, r, a]) => (
                <div key={l} className="flex items-center gap-3"><Avatar role={r} size={30} /><div className="text-sm"><div className="font-medium">{l}</div><div className="hex text-muted-foreground">{a === 'board' ? 'the applicant you pick' : a ? short(a) : '—'}</div></div></div>
              ))}
              <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4 text-xs leading-relaxed text-muted-foreground">
                <div className="mb-2 flex items-center gap-1.5 font-semibold text-foreground"><Lock className="h-3.5 w-3.5 text-gold-400" /> What the contract guarantees</div>
                The freelancer is paid only by revealing the key half that unlocks the work for you. You can accept, ask for changes or dispute within {{ 300: '5 minutes', 86400: '1 day', 259200: '3 days', 604800: '7 days' }[review]} of each delivery. Silence counts as acceptance. Nothing delivered by a milestone’s deadline? Take it back.{open ? ' Not happy with any applicant? Cancel it for a full refund.' : ''}
              </div>
              <Button size="lg" className="w-full" onClick={create} disabled={!!busy}>{busy ? <><Loader2 className="animate-spin" /> {busy}</> : <>{open ? 'Fund and post' : 'Fund escrow'} · {total.toFixed(2)} {unit}</>}</Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

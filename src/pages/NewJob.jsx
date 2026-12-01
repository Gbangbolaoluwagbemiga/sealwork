import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Loader2, Lock, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { encodeFunctionData, getAddress, isAddress, keccak256, parseEther, parseUnits, toBytes } from 'viem';
import { Button } from '@/components/ui/button.jsx';
import { Card } from '@/components/ui/card.jsx';
import { Input, Label, Textarea } from '@/components/ui/input.jsx';
import { Select } from '@/components/ui/select.jsx';
import { Avatar } from '@/components/Avatar.jsx';
import { useWallet } from '@/lib/wallet-context.jsx';
import { abi, ADDRESS, DEPLOY, ERC20_ABI, FUSD, LS, ZERO, eventsOf, money, sendTx, short, txUrl } from '@/lib/chain.js';
import { pub } from '@/net.js';
import { go } from '@/lib/router.js';

export default function NewJob() {
  const { W } = useWallet();
  const demo = W?.kind === 'demo';
  const [title, setTitle] = useState(demo ? 'Brand kit for Kneaded & Co.' : '');
  const [brief, setBrief] = useState(demo ? 'Logo in SVG and PNG, a one-page palette PDF, and three colourways. Done means: files open, colours match the palette.' : '');
  const [fl, setFl] = useState(demo ? DEPLOY.demo?.freelancer || '' : '');
  const [ar, setAr] = useState(demo ? DEPLOY.demo?.arbiter || '' : '');
  const [cur, setCur] = useState('qor');
  const [usdBal, setUsdBal] = useState(0n);
  const [ms, setMs] = useState([{ amt: demo ? '0.3' : '', days: 3, label: 'Logo + palette' }, { amt: demo ? '0.2' : '', days: 7, label: 'Colourways' }]);
  const [review, setReview] = useState(demo ? '300' : '259200');
  const [busy, setBusy] = useState('');

  useEffect(() => { if (!W) go('/app'); }, [W]);
  useEffect(() => { if (W) pub.readContract({ address: FUSD, abi: ERC20_ABI, functionName: 'balanceOf', args: [W.evm] }).then((b) => { setUsdBal(b); if (b >= 1_000000n) setCur('usd'); }).catch(() => {}); }, [W]);

  const unit = cur === 'usd' ? 'fUSD' : 'QOR';
  const total = useMemo(() => ms.reduce((s, m) => s + (+m.amt || 0), 0), [ms]);
  if (!W) return null;

  const create = async () => {
    try {
      if (!isAddress(fl) || !isAddress(ar)) throw new Error('Enter valid 0x addresses for the freelancer and the arbiter.');
      if ([fl, ar].some((a) => a.toLowerCase() === W.evm.toLowerCase())) throw new Error('You can’t be the freelancer or the arbiter on your own job.');
      const [flKey, arKey] = await Promise.all([fl, ar].map((a) => pub.readContract({ address: ADDRESS, abi, functionName: 'sealKeyHash', args: [getAddress(a)] })));
      const unbound = [[flKey, 'freelancer'], [arKey, 'arbiter']].filter(([k]) => /^0x0+$/.test(k)).map(([, r]) => r);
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
      const rc = await sendTx(W, 'createJob', [usd ? FUSD : ZERO, getAddress(fl), getAddress(ar), amts, dues, BigInt(review), keccak256(toBytes(brief)), title.trim() || 'Untitled'], usd ? 0n : sum);
      const id = eventsOf(rc).find((x) => x.eventName === 'JobCreated').args.id;
      LS.set(`sw-brief-${id}`, brief);
      LS.set(`sw-labels-${id}`, JSON.stringify(ms.map((m) => m.label)));
      toast.success(`Job #${id} funded`, { description: `${total.toFixed(2)} ${unit} in escrow.`, action: { label: 'View tx', onClick: () => window.open(txUrl(rc.transactionHash)) } });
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
          <div className="space-y-2"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="What is being made" /></div>
          <div className="space-y-2"><Label>Brief and acceptance criteria</Label><Textarea value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="What counts as done. Its hash is stored on chain, so neither side can change it later." /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label>Freelancer address</Label><Input className="hex" value={fl} onChange={(e) => setFl(e.target.value.trim())} placeholder="0x…" /></div>
            <div className="space-y-2"><Label>Arbiter address</Label><Input className="hex" value={ar} onChange={(e) => setAr(e.target.value.trim())} placeholder="0x…" /></div>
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
              {[['You', 'client', W.evm], ['Freelancer', 'freelancer', fl], ['Arbiter', 'arbiter', ar]].map(([l, r, a]) => (
                <div key={l} className="flex items-center gap-3"><Avatar role={r} size={30} /><div className="text-sm"><div className="font-medium">{l}</div><div className="hex text-muted-foreground">{a ? short(a) : '—'}</div></div></div>
              ))}
              <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4 text-xs leading-relaxed text-muted-foreground">
                <div className="mb-2 flex items-center gap-1.5 font-semibold text-foreground"><Lock className="h-3.5 w-3.5 text-gold-400" /> What the contract guarantees</div>
                The freelancer is paid only by revealing the key half that unlocks the work for you. You can accept, ask for changes or dispute within {{ 300: '5 minutes', 86400: '1 day', 259200: '3 days', 604800: '7 days' }[review]} of each delivery. Silence counts as acceptance. Nothing delivered by a milestone’s deadline? Take it back.
              </div>
              <Button size="lg" className="w-full" onClick={create} disabled={!!busy}>{busy ? <><Loader2 className="animate-spin" /> {busy}</> : <>Fund escrow · {total.toFixed(2)} {unit}</>}</Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

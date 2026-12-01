import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Briefcase, ChevronDown, Trophy, Check, CheckCircle2, Clock, Download, Eye, ExternalLink, FileLock2, FileText, FileUp, Gavel, KeyRound, Loader2, Lock, MessageSquareWarning, PenLine, RefreshCw, ShieldCheck, Unlock, Undo2, UserCheck, Wand2, Sparkles, X, ImagePlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.jsx';
import { Badge } from '@/components/ui/badge.jsx';
import { Card } from '@/components/ui/card.jsx';
import { Textarea } from '@/components/ui/input.jsx';
import { Slider } from '@/components/ui/slider.jsx';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog.jsx';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion.jsx';
import { Avatar } from '@/components/Avatar.jsx';
import { useWallet } from '@/lib/wallet-context.jsx';
import { LS, STATE, ZERO, applicants, isOpenJob, signChecked, eventsOf, loadJob, money, read, recipientOf, roleIn, sendTx, short, txUrl } from '@/lib/chain.js';
import * as C from '@/core.js';
import { go } from '@/lib/router.js';
import { cn } from '@/lib/utils';
import { buildPreview, finalizePreview, fmtBytes, isPdf, verifiedShot } from '@/lib/preview.js';
import { askAI } from '@/lib/ai.js';
import { DELIVERY_MAX, ONCHAIN_MAX, manifestOf, resolveCiphertext, sealedSize, storeCiphertext } from '@/lib/bigfile.js';
import { ReviewPanel, Reputation } from '@/components/Reviews.jsx';
import { ATTACH, isTrustedImage, splitPitch, uploadImage } from '@/lib/attach.js';

const fmtLeft = (s) => (s > 86400 ? `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h` : s > 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`);
const useNow = () => { const [n, setN] = useState(() => Math.floor(Date.now() / 1000)); useEffect(() => { const t = setInterval(() => setN(Math.floor(Date.now() / 1000)), 1000); return () => clearInterval(t); }, []); return n; };

export default function JobPage({ id }) {
  const { W, id: me, refreshIdentity, restoring } = useWallet();
  const [job, setJob] = useState(null);
  const [err, setErr] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const loaded = useRef(false);
  // a refresh that hits a lagging RPC node keeps the page and says so, instead of replacing it with an error
  const load = useCallback(async (quiet = false) => {
    if (!quiet) setRefreshing(true);
    try { setJob(await loadJob(id)); setErr(null); loaded.current = true; }
    catch (e) { if (!loaded.current) setErr('Could not read this job from QoreChain right now. The testnet RPC may be busy; try Refresh in a moment.'); else if (!quiet) toast.error('Couldn’t refresh', { description: 'The testnet RPC is busy. Try again in a moment.' }); }
    finally { setRefreshing(false); }
  }, [id]);
  // live updates: re-read the job every 12 s while the tab is visible
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible' && !document.querySelector('[data-wallet-sheet]')) load(true); }, 12000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (!W) { if (!restoring) go('/app'); return; } load(); }, [W, load, restoring]);
  useEffect(() => { if (W && !me) refreshIdentity(W); }, [W, me, refreshIdentity]);
  if (!W) return null;
  if (err && !job) return <div className="container py-20 text-center"><p className="text-red-300">{err}</p><Button className="mt-6" variant="secondary" onClick={() => { setErr(null); load(); }}><RefreshCw /> Try again</Button></div>;
  if (!job) return <div className="container grid place-items-center py-32 text-muted-foreground"><Loader2 className="h-6 w-6 animate-spin" /><div className="mt-3 text-sm">Reading job #{id} from QoreChain…</div></div>;

  const role = roleIn(job, W.evm);
  const brief = job.brief || LS.get(`sw-brief-${id}`);
  const open = isOpenJob(job);
  const labels = (() => { try { return JSON.parse(LS.get(`sw-labels-${id}`) || '[]'); } catch { return []; } })();
  const total = job.milestones.reduce((a, m) => a + m.amount, 0n);
  const paid = job.milestones.reduce((a, m, i) => a + (STATE[m.state] === 'Paid' ? m.amount : 0n), 0n);
  const settled = (m) => ['Paid', 'Refunded'].includes(STATE[m.state]);
  const completed = job.milestones.length > 0 && job.milestones.every(settled);
  const anyPaid = job.milestones.some((m) => STATE[m.state] === 'Paid');

  return (
    <div className="container max-w-5xl py-10">
      <div className="flex items-center justify-between">
        <a href="#/app" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Jobs</a>
        <Button variant="ghost" size="sm" onClick={() => load()} disabled={refreshing}><RefreshCw className={refreshing ? 'animate-spin' : ''} /> {refreshing ? 'Refreshing…' : 'Refresh'}</Button>
      </div>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="mt-4 overflow-hidden">
          <div className="flex flex-col gap-6 p-7 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><Badge variant="outline">Job #{id}</Badge>{completed && <Badge variant="jade" className="gap-1"><Trophy className="h-3 w-3" /> Completed</Badge>}<Badge variant={{ client: 'blue', freelancer: 'default', arbiter: 'violet', viewer: 'outline' }[role]}>You are the {role}</Badge>{job.createdTx && <a href={txUrl(job.createdTx)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">funded <ExternalLink className="h-3 w-3" /></a>}</div>
              <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{job.title || `Job #${id}`}</h1>
              {brief && <p className="mt-3 max-w-2xl whitespace-pre-line border-l-2 border-white/10 pl-3 text-sm text-zinc-300">{brief}</p>}
              {job.briefOk && <div className="mt-2 flex items-center gap-1.5 text-xs text-jade-300"><ShieldCheck className="h-3.5 w-3.5" /> This brief matches the terms hash locked in the contract.</div>}
            </div>
            <div className="shrink-0 text-left md:text-right">
              <div className="text-xs uppercase tracking-widest text-muted-foreground">{completed ? 'Escrow settled' : 'In escrow'}</div>
              <div className="mt-1 text-3xl font-bold">{money(job.token, total)}</div>
              <div className="mt-1 text-xs text-muted-foreground">{money(job.token, paid)} released</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-px border-t border-white/[0.06] bg-white/[0.04] md:grid-cols-4">
            {[['Client', 'client', job.client], ['Freelancer', 'freelancer', job.freelancer], ['Arbiter', 'arbiter', job.arbiter]].map(([l, r, a]) => (
              <div key={l} className="flex items-center gap-3 bg-card p-4"><Avatar role={r} size={32} /><div><div className="text-xs text-muted-foreground">{l}</div><div className="hex">{a.toLowerCase() === ZERO ? 'open to anyone' : short(a)}</div>{r === 'freelancer' && a.toLowerCase() !== ZERO && <Reputation address={a} className="mt-0.5" />}</div></div>
            ))}
            <div className="bg-card p-4"><div className="text-xs text-muted-foreground">Review window</div><div className="text-sm font-medium">{job.review >= 86400 ? `${job.review / 86400} days` : `${job.review / 60} minutes`}</div></div>
          </div>
        </Card>
      </motion.div>

      {open && <OpenBanner job={job} role={role} me={me} W={W} reload={load} />}
      <div className="mt-6 space-y-5">
        {job.milestones.map((m, i) => <Milestone key={i} job={job} i={i} m={m} evs={job.events[i]} role={role} label={labels[i]} keys={me?.keys} reload={load} W={W} />)}
      </div>
      {anyPaid && job.freelancer.toLowerCase() !== ZERO && <ReviewPanel job={job} role={role} W={W} completed={completed} keys={me?.keys} />}
    </div>
  );
}

function OpenBanner({ job, role, me, W, reload }) {
  const [busy, setBusy] = useState('');
  const [list, setList] = useState(null);
  const [pitch, setPitch] = useState('');
  const [files, setFiles] = useState([]); // uploaded image URLs
  const [uploading, setUploading] = useState(false);
  const fileIn = useRef(null);
  const fullPitch = [pitch.trim(), ...files.map((u) => ATTACH + u)].filter(Boolean).join('\n');
  const attach = async (f) => { if (!f) return; setUploading(true); try { const u = await uploadImage(f); setFiles((x) => [...x, u]); } catch (e) { toast.error('Couldn’t attach the image', { description: e.message }); } finally { setUploading(false); } };
  const loadList = useCallback(() => applicants(job.id).then(setList).catch(() => setList([])), [job.id]);
  useEffect(() => { loadList(); }, [loadList, job]); // Refresh reloads the job, so reload the applicants with it
  const mine = (list || []).find((a) => a.address.toLowerCase() === W.evm.toLowerCase());
  const act = async (label, fn) => { setBusy(label); try { await fn(); await loadList(); await reload(); } catch (e) { toast.error('That didn’t go through', { description: e.shortMessage || e.message }); } finally { setBusy(''); } };
  const done = (t, rc, d) => toast.success(t, { description: d, action: { label: 'View tx', onClick: () => window.open(txUrl(rc.transactionHash)) } });
  const apply = () => act('Signing the brief and arbiter (ML-DSA-87)…', async () => {
    if (!me?.boundOk) throw new Error('Bind your Sealwork encryption key first (on My jobs), so the client and arbiter can receive your sealed work.');
    const sig = await signChecked(W, await read('applyText', [job.id]));
    setBusy('Sending your application…');
    if (new TextEncoder().encode(fullPitch).length > 500) throw new Error('Your pitch and attachments are over the 500-byte limit. Shorten the text or remove an image.');
    done('Applied', await sendTx(W, 'applyFor', [job.id, fullPitch, sig]), 'Your ML-DSA-87 signature over the brief and the arbiter was verified on chain.');
  });
  const assign = (who) => act('Assigning…', async () => done('Freelancer assigned', await sendTx(W, 'assign', [job.id, who]), 'Deadlines start now. They can deliver whenever they’re ready.'));
  const cancel = () => act('Cancelling…', async () => done('Cancelled and refunded', await sendTx(W, 'cancelOpen', [job.id])));
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6">
      <Card className="border-gold-500/30 bg-gold-500/[0.04] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gold-500/10 ring-1 ring-gold-500/30"><Briefcase className="h-5 w-5 text-gold-400" /></div>
          <div className="flex-1">
            <div className="font-semibold">On the job board · {list ? `${list.length} applicant${list.length === 1 ? '' : 's'}` : '…'}</div>
            <p className="mt-1 text-sm text-muted-foreground">{role === 'client' ? 'Pick an applicant below. Each one signed your brief and your arbiter with ML-DSA-87. Deadlines start when you assign.' : role === 'arbiter' ? 'You’re the named arbiter. You only step in if there’s a dispute.' : mine ? 'You applied. The client will pick an applicant; if it’s you, this job shows up under My jobs.' : `Applying means signing the brief’s hash and the arbiter (${short(job.arbiter)}${job.feeBps ? `, ${job.feeBps / 100}% fee if they rule` : ''}) with your ML-DSA-87 key. The money is already in escrow.`}</p>
          </div>
          {role === 'client' && <Button variant="secondary" onClick={cancel} disabled={!!busy}>{busy === 'Cancelling…' ? <Loader2 className="animate-spin" /> : <Undo2 />} Cancel and refund</Button>}
        </div>
        {role === 'viewer' && !mine && (
          <div className="mt-5 space-y-3">
            <Textarea value={pitch} onChange={(e) => setPitch(e.target.value)} maxLength={500 - files.length * 110} className="min-h-[80px]" placeholder="Why you? A line or two about similar work, and when you can deliver." />
            <div className="flex flex-wrap items-center gap-3">
              {files.map((u) => (
                <div key={u} className="relative"><img src={u} alt="" className="h-20 w-28 rounded-lg object-cover ring-1 ring-white/10" /><button onClick={() => setFiles((x) => x.filter((y) => y !== u))} className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-black/80 text-white ring-1 ring-white/20"><X className="h-3.5 w-3.5" /></button></div>
              ))}
              {files.length < 2 && (
                <button type="button" onClick={() => fileIn.current?.click()} disabled={uploading} className="grid h-20 w-28 place-items-center rounded-lg border-2 border-dashed border-white/15 text-xs text-muted-foreground transition hover:border-gold-500/50 hover:text-foreground">
                  {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <span className="flex flex-col items-center gap-1"><ImagePlus className="h-5 w-5" />Add an image</span>}
                </button>
              )}
              <input ref={fileIn} type="file" accept="image/*" className="hidden" data-act="attach" onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; attach(f); }} />
              <span className="text-xs text-muted-foreground">Portfolio samples, up to 2 images. They’re public, like the application.</span>
            </div>
            <Button size="lg" onClick={apply} disabled={!!busy || uploading || !pitch.trim()} data-act="apply">{busy ? <><Loader2 className="animate-spin" /> {busy}</> : <><PenLine /> Sign and apply</>}</Button>
          </div>
        )}
        {(role === 'client' || role === 'arbiter') && list && list.length > 0 && (
          <div className="mt-5 space-y-2">
            {list.map((a) => (
              <div key={a.address} className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-black/20 p-4 sm:flex-row sm:items-center">
                <Avatar role="freelancer" size={34} />
                <div className="min-w-0 flex-1"><div className="hex text-sm">{a.address}</div><Reputation address={a.address} className="mt-1" /><Pitch pitch={a.pitch} /><div className="mt-1 flex items-center gap-1 text-xs text-jade-300"><ShieldCheck className="h-3.5 w-3.5" /> signed your brief and arbiter with ML-DSA-87</div></div>
                {role === 'client' && <Button onClick={() => assign(a.address)} disabled={!!busy} data-act="assign"><UserCheck /> Assign</Button>}
              </div>
            ))}
          </div>
        )}
      </Card>
    </motion.div>
  );
}

function Pitch({ pitch }) {
  const { text, files } = splitPitch(pitch);
  const [big, setBig] = useState(null);
  return (
    <>
      <p className="mt-1 whitespace-pre-line text-sm text-zinc-300">{text || <span className="text-muted-foreground">No pitch</span>}</p>
      {files.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {files.map((u) => isTrustedImage(u)
            ? <button key={u} onClick={() => setBig(u)} className="overflow-hidden rounded-lg ring-1 ring-white/10 transition hover:ring-gold-500/50"><img src={u} alt="Portfolio sample" className="h-24 w-36 object-cover" /></button>
            : <a key={u} href={u} target="_blank" rel="noreferrer noopener" className="text-xs text-gold-300 underline">{u.slice(0, 60)}</a>)}
        </div>
      )}
      <Dialog open={!!big} onOpenChange={(o) => !o && setBig(null)}><DialogContent className="max-w-3xl">{big && <img src={big} alt="Portfolio sample" className="max-h-[75vh] w-full rounded-xl object-contain" />}</DialogContent></Dialog>
    </>
  );
}

function Stepper({ st, disputed }) {
  const steps = ['Funded', 'Delivered · sealed', disputed ? 'Arbiter' : 'Accepted', st === 'Refunded' ? 'Refunded' : 'Paid & unlocked'];
  const at = { Open: 0, Delivered: 1, Accepted: 2, Disputed: 2, Ruled: 2, Paid: 4, Refunded: 4 }[st] ?? 0;
  return (
    <div className="grid grid-cols-4 gap-2">
      {steps.map((t, k) => (
        <div key={t}>
          <div className="relative h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
            <motion.div className={cn('absolute inset-y-0 left-0 rounded-full', disputed && k === 2 ? 'bg-violet-400' : k < at ? 'bg-jade-500' : 'bg-gold-500')} initial={{ width: 0 }} animate={{ width: k < at ? '100%' : k === at ? '45%' : '0%' }} transition={{ duration: 0.8, delay: k * 0.12, ease: [0.22, 1, 0.36, 1] }} />
          </div>
          <div className={cn('mt-2 text-[11px] sm:text-xs', k < at ? 'text-zinc-300' : k === at ? 'font-semibold text-gold-400' : 'text-muted-foreground')}>{t}</div>
        </div>
      ))}
    </div>
  );
}

const EVENT_UI = {
  Delivered: { icon: FileLock2, c: 'text-gold-400', t: (a) => `Delivered v${a.version} · ${sealedSize(a.ciphertext).toLocaleString()} B sealed · receipt ML-DSA-87 verified` },
  ChangesRequested: { icon: Undo2, c: 'text-sky-300', t: (a) => `Changes requested: “${a.note}”` },
  Accepted: { icon: Check, c: 'text-jade-400', t: () => 'Accepted by the client' },
  Disputed: { icon: MessageSquareWarning, c: 'text-red-300', t: (a) => `Disputed: “${a.reason}”` },
  Evidence: { icon: KeyRound, c: 'text-violet-400', t: () => 'Key half sealed to the arbiter (ML-KEM-1024)' },
  Ruled: { icon: Gavel, c: 'text-violet-400', t: (a, tok) => `Ruling: ${Number(a.freelancerBps) / 100}% to the freelancer · ML-DSA-87 verified · ${money(tok, a.refunded)} refunded` },
  KeyReleased: { icon: Unlock, c: 'text-jade-400', t: (a, tok) => `Paid ${money(tok, a.paid)} and released K2 ${a.keyPart.slice(0, 10)}…` },
  Refunded: { icon: Undo2, c: 'text-zinc-400', t: (a, tok) => `Refunded ${money(tok, a.amount)}` },
  ArbiterPaid: { icon: Gavel, c: 'text-violet-400', t: (a, tok) => `Arbiter paid its ${money(tok, a.fee)} fee` },
  ArbiterTimedOut: { icon: Clock, c: 'text-zinc-400', t: (a, tok) => `The arbiter missed the ruling deadline: ${money(tok, a.amount)} back to the client, the work stays sealed` },
};

function Milestone({ job, i, m, evs, role, label, keys, reload, W }) {
  const now = useNow();
  const st = STATE[m.state];
  const disputed = evs.some((e) => e.name === 'Disputed') || ['Disputed', 'Ruled'].includes(st);
  const last = evs.findLast((e) => e.name === 'Delivered');
  const released = evs.find((e) => e.name === 'KeyReleased');
  const evidence = evs.findLast((e) => e.name === 'Evidence');
  const reviewEnds = Number(m.deliveredAt) + job.review;
  const left = reviewEnds - now;
  const ctx = last ? { jobId: Number(job.id), milestone: i, version: Number(last.args.version) } : null;
  const [busy, setBusy] = useState('');
  const [opened, setOpened] = useState(null);
  const [locked, setLocked] = useState(false);
  const [ask, setAsk] = useState(null);
  const [bps, setBps] = useState([50]);
  const fired = useRef(false);
  const [ruleBy, setRuleBy] = useState(0);
  useEffect(() => { if (st === 'Disputed') read('ruleBy', [job.id, BigInt(i)]).then((t) => setRuleBy(Number(t))).catch(() => {}); }, [st, job.id, i]);
  const preview = last ? C.previewOf(last.args.envelope) : null;
  useEffect(() => { if (st === 'Delivered' && left <= 0 && !fired.current) { fired.current = true; setTimeout(reload, 1500); } }, [st, left, reload]);

  const run = async (label2, fn) => { setBusy(label2); try { await fn(); await reload(); } catch (e) { console.error(e); toast.error('That didn’t go through', { description: e.shortMessage || e.message }); } finally { setBusy(''); } };
  const need = () => { if (!keys) throw new Error('Bind your encryption key first (on the jobs page).'); };
  const done = (title, rc, description) => toast.success(title, { description, action: rc ? { label: 'View tx', onClick: () => window.open(txUrl(rc.transactionHash)) } : undefined });

  const deliver = (file, pv) => run('Sealing…', async () => {
    need();
    if (file.size > DELIVERY_MAX) throw new Error('Deliveries can be up to 10 MB. Zip or compress the files, or split them across milestones.');
    const [cKey, aKey] = await Promise.all([recipientOf(job.client), recipientOf(job.arbiter)]);
    const version = m.deliveries + 1;
    if (pv?.local?.length) { setBusy('Uploading the watermarked preview…'); pv = await finalizePreview(pv); }
    setBusy('Sealing with ML-KEM-1024…');
    const d = await C.sealDelivery({ name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) }, { client: cKey, arbiter: aKey, self: C.recipientFromBytes(C.recipientBytes(keys)) }, ctx ? { ...ctx, version } : { jobId: Number(job.id), milestone: i, version }, pv);
    // big files: the sealed ciphertext goes to storage in parts, the chain keeps a manifest with its hash
    let onChain = d.ciphertext, delivery = d.delivery;
    if (d.ciphertext.length > ONCHAIN_MAX) {
      const mb = (d.ciphertext.length / 1048576).toFixed(1);
      onChain = await storeCiphertext(d.ciphertext, (p) => setBusy(`Uploading the sealed file · ${mb} MB · ${Math.round(p * 100)}%`));
      delivery = C.deliveryHash(d.envelope, onChain);
    }
    setBusy('Signing the receipt (ML-DSA-87), checking it with QoreSign…');
    const sig = await signChecked(W, await read('deliveryText', [job.id, BigInt(i), version, delivery, d.keyCommit]));
    setBusy('Publishing on QoreChain…');
    const rc = await sendTx(W, 'deliver', [job.id, BigInt(i), C.toHex(d.envelope), C.toHex(onChain), d.keyCommit, sig]);
    done('Delivered, sealed', rc, 'Your ML-DSA-87 receipt was verified on chain.');
  });
  const claim = () => run('Claiming…', async () => {
    need();
    const k2 = C.openOwnK2(last.args.envelope, keys);
    const rc = await sendTx(W, 'claim', [job.id, BigInt(i), k2]);
    const rel = eventsOf(rc).find((x) => x.eventName === 'KeyReleased').args;
    done(`Paid ${money(job.token, rel.paid)}`, rc, 'K2 is public now, so the client can open the work.');
  });
  const openWork = () => run('Unlocking…', async () => {
    need();
    const f = await C.openDelivery({ ...last.args, ciphertext: await resolveCiphertext(last.args.ciphertext), keyPart: released.args.keyPart, keys, ctx });
    setOpened({ ...f, preview, how: 'K1 from your ML-KEM key, K2 from the payment transaction' });
  });
  const arbOpen = () => run('Opening…', async () => {
    need();
    const f = await C.openDelivery({ ...last.args, ciphertext: await resolveCiphertext(last.args.ciphertext), keyPart: C.openSealedK2(evidence.args.envelope, keys), keys, ctx });
    setOpened({ ...f, preview, how: 'K1 from your ML-KEM key, K2 sealed to you by the freelancer' });
  });
  const peek = async () => { try { need(); await C.openDelivery({ ...last.args, ciphertext: await resolveCiphertext(last.args.ciphertext), keyPart: '0x' + '00'.repeat(32), keys, ctx }); } catch { setLocked(true); setTimeout(() => setLocked(false), 5200); } };
  const sendEvidence = () => run('Sealing to the arbiter…', async () => {
    need();
    const env = C.sealK2To(C.openOwnK2(last.args.envelope, keys), await recipientOf(job.arbiter));
    const rc = await sendTx(W, 'evidence', [job.id, BigInt(i), C.toHex(env)]);
    done('Key half sealed to the arbiter', rc, 'Only the arbiter’s ML-KEM key opens it.');
  });
  const rule = () => run('Signing the ruling…', async () => {
    const b = bps[0] * 100;
    const sig = await signChecked(W, await read('rulingText', [job.id, BigInt(i), m.delivery, b]));
    const rc = await sendTx(W, 'rule', [job.id, BigInt(i), b, sig]);
    done('Ruling signed and verified', rc, `${bps[0]}% to the freelancer.`);
  });
  const submitAsk = () => run('Sending…', async () => {
    const fn = ask.kind === 'changes' ? 'requestChanges' : 'dispute';
    const rc = await sendTx(W, fn, [job.id, BigInt(i), ask.text]);
    setAsk(null);
    done(ask.kind === 'changes' ? 'Changes requested' : 'Dispute opened', rc);
  });

  const finished = st === 'Paid' || st === 'Refunded';
  const [open, setOpen] = useState(!finished);
  const stColor = { Open: 'outline', Delivered: 'default', Accepted: 'jade', Disputed: 'red', Ruled: 'violet', Paid: 'jade', Refunded: 'outline' }[st];

  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Milestone {i + 1}</div>
            <div className="mt-1 text-xl font-semibold">{label || `Milestone ${i + 1}`} <span className="text-muted-foreground">· {money(job.token, m.amount)}</span></div>
          </div>
          <div className="flex items-center gap-2">
            {st === 'Delivered' && <Badge variant={left > 0 ? 'default' : 'outline'} className="font-mono">{left > 0 ? `review ${fmtLeft(left)}` : 'review over'}</Badge>}
            {st === 'Open' && <Badge variant="outline">due {new Date(Number(m.dueBy) * 1000).toLocaleDateString()}</Badge>}
            <Badge variant={stColor}>{st === 'Ruled' ? `Ruled ${Number(m.freelancerBps) / 100}%` : st}</Badge>
            {!open && released && (role === 'client' || role === 'freelancer') && <Button size="sm" variant="secondary" onClick={openWork} disabled={!!busy}>{busy ? <Loader2 className="animate-spin" /> : <Unlock />} Open work</Button>}
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? 'Collapse milestone' : 'Expand milestone'} data-act="ms-toggle" className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition hover:bg-white/[0.06] hover:text-foreground"><ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} /></button>
          </div>
        </div>
        <AnimatePresence initial={false}>{open && (<motion.div key="body" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
        <div className="mt-5"><Stepper st={st} disputed={disputed} /></div>

        {/* actions */}
        <div className="mt-6 space-y-3">
          {role === 'freelancer' && st === 'Open' && <DropZone onFile={deliver} busy={busy} version={m.deliveries + 1} />}
          {preview && !['Open'].includes(st) && <SignedPreview p={preview} released={!!released} />}
          {role === 'client' && st === 'Delivered' && left > 0 && !preview?.shots?.length && !preview?.data && preview?.kind !== 'text' && (
            <div className="flex flex-col gap-3 rounded-xl border border-sky-400/25 bg-sky-400/[0.05] p-4 sm:flex-row sm:items-center">
              <Eye className="h-5 w-5 shrink-0 text-sky-300" />
              <p className="flex-1 text-sm text-zinc-300">This delivery has no visual sample, so you can’t vet it yet. Ask the freelancer to redeliver with a watermarked preview: you’ll see the pages before paying anything. It doesn’t cost you a dispute.</p>
              <Button variant="secondary" disabled={!!busy} onClick={() => setAsk({ kind: 'changes', text: 'Please redeliver with a visual preview (include the watermarked sample) so I can review the work before accepting.' })} data-act="ask-preview"><Eye /> Ask for a visual preview</Button>
            </div>
          )}
          {preview && role === 'client' && st === 'Delivered' && <PreviewCheck preview={preview} criteria={job.brief || LS.get(`sw-brief-${job.id}`) || job.title} milestone={label || `Milestone ${i + 1}`} />}
          {st === 'Disputed' && ruleBy > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-sm">
              <Clock className="h-4 w-4 text-violet-300" />
              <span className="text-zinc-300">{now <= ruleBy ? <>The arbiter has <span className="font-mono text-violet-200">{fmtLeft(ruleBy - now)}</span> to rule. After that the client can take the milestone back in full and the work stays sealed.</> : 'The ruling deadline has passed. The client can take the milestone back; the arbiter can still rule until they do.'}</span>
              {role === 'client' && now > ruleBy && <Button size="sm" variant="secondary" className="ml-auto" disabled={!!busy} onClick={() => run('Refunding…', async () => done('Refunded in full', await sendTx(W, 'refundUnruled', [job.id, BigInt(i)]), 'The arbiter never ruled, so the escrow came back to you.'))}><Undo2 /> Take it back</Button>}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {role === 'client' && st === 'Delivered' && left > 0 && <>
              <Button onClick={() => run('Accepting…', async () => done('Accepted', await sendTx(W, 'accept', [job.id, BigInt(i)]), 'The freelancer can now claim, which unlocks the work for you.'))} disabled={!!busy}><Check /> Accept</Button>
              <Button variant="secondary" onClick={() => setAsk({ kind: 'changes', text: '' })} disabled={!!busy}><Undo2 /> Ask for changes</Button>
              <Button variant="destructive" onClick={() => setAsk({ kind: 'dispute', text: '' })} disabled={!!busy}><MessageSquareWarning /> Dispute</Button>
              <Button variant="ghost" onClick={peek}><Lock /> Why is it locked?</Button>
            </>}
            {role === 'freelancer' && (st === 'Accepted' || st === 'Ruled' || (st === 'Delivered' && left <= 0)) && <Button variant="jade" size="lg" onClick={claim} disabled={!!busy}>{busy ? <Loader2 className="animate-spin" /> : <KeyRound />} Claim {st === 'Ruled' ? `${Number(m.freelancerBps) / 100}%` : money(job.token, m.amount)} and unlock the work</Button>}
            {role === 'freelancer' && st === 'Delivered' && left > 0 && <div className="text-sm text-muted-foreground">Waiting for the client. If they stay silent for {fmtLeft(left)}, you can claim.</div>}
            {role === 'freelancer' && st === 'Disputed' && !evidence && <Button variant="secondary" onClick={sendEvidence} disabled={!!busy}><KeyRound /> Seal the key half to the arbiter</Button>}
            {released && (role === 'client' || role === 'freelancer') && <Button onClick={openWork} disabled={!!busy}><Unlock /> Open the delivered work</Button>}
            {role === 'client' && st === 'Open' && now > Number(m.dueBy) && <Button variant="secondary" onClick={() => run('Refunding…', async () => done('Refunded', await sendTx(W, 'refundLate', [job.id, BigInt(i)])))} disabled={!!busy}><Undo2 /> Refund (deadline passed)</Button>}
          </div>
          {role === 'arbiter' && st === 'Disputed' && (
            <div className="rounded-2xl border border-violet-400/20 bg-violet-400/[0.04] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-semibold"><Gavel className="h-4 w-4 text-violet-400" /> Your ruling</div>
                {evidence ? <Button variant="secondary" size="sm" onClick={arbOpen} disabled={!!busy}><Unlock /> Open the disputed work</Button> : <span className="text-xs text-muted-foreground">Waiting for the freelancer to seal the key half to you.</span>}
              </div>
              <div className="mt-5 flex items-center gap-4"><span className="w-20 text-xs text-muted-foreground">Client {100 - bps[0]}%</span><Slider value={bps} onValueChange={setBps} max={100} step={5} /><span className="w-24 text-right text-xs text-muted-foreground">Freelancer {bps[0]}%</span></div>
              <Button className="mt-5" onClick={rule} disabled={!!busy}>{busy ? <Loader2 className="animate-spin" /> : <PenLine />} Sign ruling with ML-DSA-87</Button>
            </div>
          )}
          {busy && !(role === 'freelancer' && st === 'Open') && <div className="flex items-center gap-2 text-sm text-gold-300"><Loader2 className="h-4 w-4 animate-spin" />{busy}</div>}
          <AnimatePresence>
            {locked && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-start gap-3 rounded-xl border border-gold-500/25 bg-gold-500/[0.06] p-4 text-sm text-gold-100">
                <motion.span animate={{ rotate: [0, -12, 12, -8, 8, 0] }} transition={{ duration: 0.6 }}><Lock className="mt-0.5 h-5 w-5 text-gold-400" /></motion.span>
                <span>Still locked. Your ML-KEM key opens K1, but K2 is only a commitment on chain. It becomes public the moment the freelancer is paid.</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {(last || evs.length > 0) && (
          <Accordion type="multiple" className="mt-6">
            {last && (
              <AccordionItem value="chain">
                <AccordionTrigger className="py-3 text-sm text-muted-foreground"><span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-jade-400" /> What is on chain for this delivery</span></AccordionTrigger>
                <AccordionContent>
                  <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[140px_1fr]">
                    <dt className="text-muted-foreground">Ciphertext</dt><dd>{manifestOf(last.args.ciphertext) ? <>{sealedSize(last.args.ciphertext).toLocaleString()} bytes of AES-256-GCM in public storage; its keccak256 hash and part links are in the event log</> : <>{sealedSize(last.args.ciphertext).toLocaleString()} bytes of AES-256-GCM in the public event log</>}</dd>
                    <dt className="text-muted-foreground">K1</dt><dd>sealed with ML-KEM-1024 + X25519 to client, arbiter and freelancer ({(last.args.envelope.length / 2 - 1).toLocaleString()} B)</dd>
                    <dt className="text-muted-foreground">K2</dt><dd>{released ? <>revealed at payment: <span className="hex">{released.args.keyPart.slice(0, 22)}…</span> (useless without K1)</> : <>committed: <span className="hex">{last.args.keyCommit.slice(0, 22)}…</span></>}</dd>
                    <dt className="text-muted-foreground">Receipt</dt><dd>ML-DSA-87 signature over “Sealwork: I deliver job {String(job.id)} milestone {i} version {String(last.args.version)}: {last.args.delivery.slice(0, 10)}…”, checked by precompile 0x0a01 against the freelancer’s registered key</dd>
                  </dl>
                </AccordionContent>
              </AccordionItem>
            )}
            {evs.length > 0 && (
              <AccordionItem value="tl" className="border-0">
                <AccordionTrigger className="py-3 text-sm text-muted-foreground">Timeline · {evs.length} transaction{evs.length > 1 ? 's' : ''}</AccordionTrigger>
                <AccordionContent>
                  <ol className="relative space-y-4 border-l border-white/10 pl-6">
                    {evs.map((e, k) => { const u = EVENT_UI[e.name]; if (!u) return null; const I = u.icon; return (
                      <li key={k} className="relative"><span className="absolute -left-[33px] grid h-5 w-5 place-items-center rounded-full border border-white/10 bg-card"><I className={cn('h-3 w-3', u.c)} /></span>
                        <div className="text-sm text-zinc-200">{u.t(e.args, job.token)}</div>
                        <a href={txUrl(e.transactionHash)} target="_blank" rel="noreferrer" className="hex inline-flex items-center gap-1 text-muted-foreground hover:text-gold-400">{e.transactionHash.slice(0, 18)}… <ExternalLink className="h-3 w-3" /></a>
                      </li>); })}
                  </ol>
                </AccordionContent>
              </AccordionItem>
            )}
          </Accordion>
        )}
        </motion.div>)}</AnimatePresence>
      </Card>

      <Dialog open={!!ask} onOpenChange={(o) => !o && setAsk(null)}>
        <DialogContent>
          <DialogTitle>{ask?.kind === 'changes' ? 'What should change?' : 'Open a dispute'}</DialogTitle>
          <DialogDescription>{ask?.kind === 'changes' ? 'The freelancer redelivers against your note, and the review window restarts.' : 'The arbiter receives the key half sealed to them, opens the work and rules. This is recorded on chain.'}</DialogDescription>
          <Textarea autoFocus value={ask?.text || ''} onChange={(e) => setAsk({ ...ask, text: e.target.value })} placeholder={ask?.kind === 'changes' ? 'e.g. Make the logo mark bolder at small sizes.' : 'e.g. Only one of the three colourways was delivered.'} />
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setAsk(null)}>Cancel</Button><Button variant={ask?.kind === 'dispute' ? 'destructive' : 'default'} disabled={!ask?.text?.trim() || !!busy} onClick={submitAsk}>{busy ? <Loader2 className="animate-spin" /> : null}{ask?.kind === 'changes' ? 'Ask for changes' : 'Open dispute'}</Button></div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!opened} onOpenChange={(o) => !o && setOpened(null)}>
        <DialogContent className="max-w-2xl">
          {opened && <OpenedFile f={opened} />}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

function OpenedFile({ f }) {
  const url = URL.createObjectURL(new Blob([f.bytes], { type: f.type || 'application/octet-stream' }));
  const isImg = f.type?.startsWith('image/');
  const isText = f.type?.startsWith('text/') || /\.(md|txt|json|svg|csv)$/i.test(f.name);
  return (
    <>
      <motion.div initial={{ scale: 0.6, rotate: -10, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }} className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-jade-500/10 ring-1 ring-jade-500/30"><Unlock className="h-8 w-8 text-jade-400" /></motion.div>
      <DialogTitle className="text-center">Unlocked</DialogTitle>
      <DialogDescription className="text-center">{f.how}.</DialogDescription>
      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 p-3 text-sm"><span className="truncate font-medium">{f.name}</span><span className="text-muted-foreground">{f.bytes.length.toLocaleString()} B</span></div>
      {f.preview && (f.preview.name === f.name && f.preview.size === f.bytes.length
        ? <div className="flex items-center gap-2 text-xs text-jade-300"><CheckCircle2 className="h-4 w-4" /> Matches the preview the freelancer signed: same name, same size.</div>
        : <div className="flex items-center gap-2 text-xs text-red-300"><X className="h-4 w-4" /> Does not match the signed preview ({f.preview.name}, {fmtBytes(f.preview.size)}). Tell the arbiter.</div>)}
      {isImg && <img src={url} alt={f.name} className="max-h-80 w-full rounded-xl object-contain" />}
      {isText && !isImg && <pre className="max-h-72 overflow-auto rounded-xl bg-black/40 p-4 font-mono text-xs text-zinc-300">{new TextDecoder().decode(f.bytes.slice(0, 6000))}</pre>}
      <Button asChild size="lg"><a href={url} download={f.name}><Download /> Download {f.name}</a></Button>
    </>
  );
}

function PreviewCheck({ preview, criteria, milestone }) {
  const [st, setSt] = useState({ busy: false, out: null, err: '' });
  const run = async () => {
    setSt({ busy: true, out: null, err: '' });
    try { setSt({ busy: false, out: await askAI('preview', { preview: { ...preview, data: preview.kind === 'text' ? preview.data : undefined }, criteria, milestone }), err: '' }); } catch (e) { setSt({ busy: false, out: null, err: e.message }); }
  };
  const tone = { consistent: 'text-jade-300 border-jade-500/30 bg-jade-500/[0.05]', unclear: 'text-gold-200 border-gold-500/30 bg-gold-500/[0.05]', concerns: 'text-red-200 border-red-400/30 bg-red-400/[0.05]' };
  return (
    <div className="rounded-xl border border-violet-400/20 bg-violet-400/[0.03] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold"><Wand2 className="h-4 w-4 text-violet-300" /> Preview check <span className="text-xs font-normal text-muted-foreground">AI reads only the public preview and the brief</span></div>
        <Button size="sm" variant="secondary" onClick={run} disabled={st.busy} data-act="preview-check">{st.busy ? <Loader2 className="animate-spin" /> : <Sparkles />} {st.out ? 'Check again' : 'Check against the brief'}</Button>
      </div>
      {st.err && <p className="mt-2 text-xs text-muted-foreground">{st.err}</p>}
      {st.out && (
        <div className={cn('mt-3 rounded-lg border p-3 text-sm', tone[st.out.verdict] || tone.unclear)}>
          <div className="font-semibold capitalize">{st.out.verdict || 'unclear'}: <span className="font-normal">{st.out.summary}</span></div>
          {Array.isArray(st.out.checks) && <ul className="mt-2 list-disc space-y-1 pl-5 text-xs opacity-90">{st.out.checks.map((c, k) => <li key={k}>{c}</li>)}</ul>}
          <div className="mt-2 text-[11px] opacity-70">Advisory only. You decide; the AI can’t accept, pay or open anything.</div>
        </div>
      )}
    </div>
  );
}

function SignedPreview({ p, released }) {
  const [imgs, setImgs] = useState([]);   // [{src, ok}] for the shots, local or fetched and hash-checked
  const [big, setBig] = useState(null);
  // live refreshes rebuild the preview object every 12 s; only react when its content changes
  const key = p.local ? p.local.map((l) => l.url).join('|') : p.shots ? p.shots.map((x) => x.h).join('|') : (p.data || '').slice(0, 64);
  useEffect(() => {
    let on = true;
    if (p.local?.length) { setImgs(p.local.map((l) => ({ src: l.url, ok: null }))); return; }
    if (p.shots?.length) {
      setImgs((cur) => (cur.length === p.shots.length && cur.every((c) => c.src) ? cur : p.shots.map(() => ({ src: null, ok: null }))));
      p.shots.forEach((sh, k) => verifiedShot(sh).then((src) => on && setImgs((x) => x.map((y, j) => (j === k ? { src, ok: true } : y)))).catch(() => on && setImgs((x) => x.map((y, j) => (j === k ? { src: null, ok: false } : y)))));
      return () => { on = false; };
    }
    setImgs(p.data?.startsWith?.('data:image/') ? [{ src: p.data, ok: null }] : []);
    return () => { on = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = imgs.length, total = p.total || shown;
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-black/20">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2.5 text-xs">
        <span className="flex items-center gap-1.5 font-semibold text-zinc-200"><Eye className="h-3.5 w-3.5 text-gold-400" /> Preview signed by the freelancer</span>
        <span className="text-muted-foreground">covered by the ML-DSA-87 receipt · public{released ? '' : ' · the files stay sealed'}</span>
      </div>
      <div className="space-y-4 p-4">
        {shown > 0 && (
          <div className={cn('grid gap-3', shown === 1 ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3')}>
            {imgs.map((im, k) => (
              <button key={k} type="button" onClick={() => im.src && setBig(k)} className="group relative overflow-hidden rounded-xl bg-white/[0.03] ring-1 ring-white/10 transition hover:ring-gold-500/50" data-act="preview-shot">
                {im.src ? <img src={im.src} alt={`Preview ${k + 1}`} className={cn(p.shots || p.local ? 'w-full object-contain' : 'mx-auto max-w-[240px] object-contain', shown === 1 ? 'max-h-[420px]' : 'h-56 bg-white')} /> : <div className="grid h-56 place-items-center text-xs text-muted-foreground">{im.ok === false ? 'Doesn’t match the signed hash' : <Loader2 className="h-5 w-5 animate-spin" />}</div>}
                <span className="absolute left-2 top-2 rounded-md bg-black/70 px-2 py-0.5 text-[11px] text-white">{p.kind === 'pdf' ? `Page ${k + 1}` : 'Watermarked sample'}</span>
                {im.ok && <span className="absolute right-2 top-2 flex items-center gap-1 rounded-md bg-jade-500/90 px-2 py-0.5 text-[11px] font-semibold text-[#06231a]"><CheckCircle2 className="h-3 w-3" /> signed</span>}
              </button>
            ))}
          </div>
        )}
        {p.kind === 'text' && <pre className="max-h-36 overflow-hidden whitespace-pre-wrap rounded-lg bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-zinc-400">{p.data}{p.more ? `\n… ${p.more} more lines sealed` : ''}</pre>}
        <div className="space-y-1.5 text-sm">
          <div className="flex flex-wrap items-center gap-2"><FileText className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="truncate font-medium">{p.name}</span><span className="shrink-0 text-muted-foreground">{fmtBytes(p.size)}</span>{p.kind === 'pdf' && <span className="text-xs text-muted-foreground">· pages 1–{shown} of {total} shown</span>}</div>
          {p.note && <p className="text-zinc-300">{p.note}</p>}
          {!released && <p className="text-xs text-muted-foreground">Look closely and judge it against your brief and your taste. The real file is sealed until you accept; if it doesn’t match this preview, the signed receipt is your evidence in a dispute.</p>}
        </div>
      </div>
      <Dialog open={big != null} onOpenChange={(o) => !o && setBig(null)}>
        <DialogContent className="max-w-5xl">
          {big != null && imgs[big]?.src && (<>
            <img src={imgs[big].src} alt="" className={cn('max-h-[78vh] rounded-xl bg-white object-contain', p.shots || p.local ? 'w-full' : 'mx-auto')} />
            {!(p.shots || p.local) && <p className="text-center text-xs text-muted-foreground">This delivery was made with an older version and only has a small, low-resolution sample. Ask for changes to get a sharp page preview.</p>}
            <div className="flex items-center justify-between text-sm">
              <Button variant="ghost" size="sm" disabled={big === 0} onClick={() => setBig(big - 1)}>← Previous</Button>
              <span className="text-muted-foreground">{p.kind === 'pdf' ? `Page ${big + 1} of ${total}` : 'Watermarked sample'}{imgs[big].ok ? ' · matches the signed hash' : ''}</span>
              <Button variant="ghost" size="sm" disabled={big >= shown - 1} onClick={() => setBig(big + 1)}>Next →</Button>
            </div>
          </>)}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Composer({ file, onSeal, onCancel }) {
  const [note, setNote] = useState('');
  const [detail, setDetail] = useState(true);
  const [pages, setPages] = useState(3);
  const [draft, setDraft] = useState(null);
  const [building, setBuilding] = useState(true);
  useEffect(() => { let on = true; setBuilding(true); buildPreview(file, { detail, pages }).then((x) => { if (on) { setDraft(x); setBuilding(false); } }); return () => { on = false; }; }, [file, detail, pages]);
  const p = draft && { ...draft, note: note.trim().slice(0, 400) };
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 rounded-2xl border border-gold-500/25 bg-gold-500/[0.03] p-5">
      <div>
        <div className="font-semibold">What the client sees before paying</div>
        <p className="mt-1 text-xs text-muted-foreground">A watermarked preview, public and signed with your delivery receipt, so the client can judge the work. The real file is sealed with ML-KEM-1024 and opens only when you’re paid.</p>
      </div>
      {building ? <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Rendering the watermarked preview…</div> : p && <SignedPreview p={p} released={false} />}
      <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={400} className="min-h-[70px]" placeholder="What’s inside, e.g. Logo in SVG and PNG, palette with hex codes, three colourways." />
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300"><input type="checkbox" checked={detail} onChange={(e) => setDetail(e.target.checked)} className="h-4 w-4 accent-[#F2B544]" /> Include a watermarked sample</label>
        {detail && isPdf(file) && <label className="flex items-center gap-2 text-sm text-zinc-300">Pages to show <select value={pages} onChange={(e) => setPages(+e.target.value)} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1">{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => p && onSeal(p)} disabled={!p || building} data-act="seal"><Lock /> Seal and deliver</Button>
        <Button variant="ghost" onClick={onCancel}>Choose another file</Button>
      </div>
    </motion.div>
  );
}

// what a delivery is doing right now, step by step: big files take a while to upload, and QoreX can take a moment
// to open each popup, so the freelancer always sees which step is running and for how long
const DSTEPS = [
  { re: /^Sealing…$/, t: 'Fetch the client’s and arbiter’s ML-KEM keys' },
  { re: /preview/i, t: 'Upload the watermarked preview' },
  { re: /ML-KEM-1024/, t: 'Seal the file with ML-KEM-1024 + AES-256-GCM' },
  { re: /sealed file/i, t: 'Upload the sealed file (ciphertext only)' },
  { re: /Signing the receipt/i, t: 'Sign the receipt with ML-DSA-87 (wallet popup)', wallet: true },
  { re: /Publishing/i, t: 'Publish on QoreChain (wallet popup)', wallet: true },
];
function DeliverProgress({ busy }) {
  const at = Math.max(0, DSTEPS.findIndex((x) => x.re.test(busy)));
  const [t0] = useState(() => Date.now());
  const [s0, setS0] = useState(() => Date.now());
  const [, tick] = useState(0);
  useEffect(() => { setS0(Date.now()); }, [at]);
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(i); }, []);
  const sec = (from) => Math.floor((Date.now() - from) / 1000);
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 text-left">
      <motion.div animate={{ rotate: 360 }} transition={{ duration: 2, repeat: Infinity, ease: 'linear' }} className="grid h-12 w-12 place-items-center rounded-full border-2 border-gold-500/30 border-t-gold-500" />
      <div className="text-center font-semibold text-gold-300">{busy}</div>
      <ol className="w-full space-y-1.5 text-sm">
        {DSTEPS.map((x, k) => (
          <li key={k} className={cn('flex items-center gap-2.5', k < at ? 'text-jade-300' : k === at ? 'text-foreground' : 'text-muted-foreground/60')}>
            {k < at ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : k === at ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-gold-400" /> : <span className="grid h-4 w-4 shrink-0 place-items-center"><span className="h-1.5 w-1.5 rounded-full bg-current" /></span>}
            <span className="flex-1">{x.t}</span>
            {k === at && sec(s0) > 1 && <span className="font-mono text-xs text-muted-foreground">{sec(s0)}s</span>}
          </li>
        ))}
      </ol>
      <div className="text-center text-xs text-muted-foreground">
        {DSTEPS[at]?.wallet ? 'QoreX builds a post-quantum signature first, so its popup can take up to a minute to appear. Keep this tab open.' : 'Larger files take a little longer to upload. Everything is encrypted in your browser before it leaves.'}
        <span className="ml-1 font-mono">· {sec(t0)}s total</span>
      </div>
    </div>
  );
}

function DropZone({ onFile, busy, version }) {
  const [over, setOver] = useState(false);
  const [file, setFile] = useState(null);
  const input = useRef(null);
  if (file && !busy) return <Composer file={file} onCancel={() => setFile(null)} onSeal={(p) => { const f = file; setFile(null); onFile(f, p); }} />;
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !busy) setFile(f); }}
      onClick={() => !busy && input.current?.click()}
      className={cn('relative cursor-pointer overflow-hidden rounded-2xl border-2 border-dashed p-8 text-center transition', over ? 'border-gold-500 bg-gold-500/[0.06]' : 'border-white/15 hover:border-gold-500/50 hover:bg-white/[0.02]', busy && 'cursor-wait border-gold-500/60')}
    >
      <input ref={input} type="file" data-act="deliver" className="hidden" onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) setFile(f); }} />
      {busy ? (
        <DeliverProgress busy={busy} />
      ) : (
        <div className="flex flex-col items-center gap-2">
          <FileUp className="h-8 w-8 text-gold-400" strokeWidth={1.5} />
          <div className="font-semibold">Drop the work here{version > 1 ? ` (version ${version})` : ''}</div>
          <div className="text-xs text-muted-foreground">or click to choose a file · up to 10 MB · sealed with ML-KEM-1024 before it leaves your browser</div>
        </div>
      )}
    </div>
  );
}

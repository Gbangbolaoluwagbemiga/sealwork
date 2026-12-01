import { useEffect, useState } from 'react';
import { Loader2, ShieldCheck, ShieldAlert, Star, PenLine, Trophy, Lock, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.jsx';
import { Card } from '@/components/ui/card.jsx';
import { Textarea } from '@/components/ui/input.jsx';
import { cn } from '@/lib/utils';
import { NOTE_MAX, REVIEW_MAX, openPrivateNote, publishReview, summary, useReviews, verifyReview } from '@/lib/reviews.js';

export function Stars({ value, size = 'h-4 w-4', onPick, hover }) {
  return (
    <span className="inline-flex items-center gap-0.5" onMouseLeave={() => hover?.(0)}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= Math.round(value);
        const S = <Star className={cn(size, on ? 'fill-gold-400 text-gold-400' : 'text-white/20')} strokeWidth={1.6} />;
        return onPick
          ? <button key={n} type="button" aria-label={`${n} star${n > 1 ? 's' : ''}`} data-star={n} onMouseEnter={() => hover?.(n)} onClick={() => onPick(n)} className="rounded p-0.5 transition hover:scale-110">{S}</button>
          : <span key={n}>{S}</span>;
      })}
    </span>
  );
}

/** compact reputation for an address: ★ 4.8 · 3 paid jobs, or "New on Sealwork" */
export function Reputation({ address, className }) {
  const list = useReviews(address);
  if (!list) return null;
  const { n, avg } = summary(list);
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs', className)} title="Signed ratings from clients of paid Sealwork escrows">
      {n ? <><Star className="h-3.5 w-3.5 fill-gold-400 text-gold-400" /><span className="font-semibold text-zinc-200">{avg.toFixed(1)}</span><span className="text-muted-foreground">· {n} rated job{n > 1 ? 's' : ''}</span></> : <span className="text-muted-foreground">New on Sealwork · no ratings yet</span>}
    </span>
  );
}

function Verified({ r }) {
  const [ok, setOk] = useState(null);
  useEffect(() => { let on = true; verifyReview(r).then((v) => on && setOk(v)); return () => { on = false; }; }, [r]);
  if (ok == null) return <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> checking signature…</span>;
  return ok
    ? <span className="inline-flex items-center gap-1 text-[11px] text-jade-300"><ShieldCheck className="h-3.5 w-3.5" /> signed by this job’s client · ML-DSA-87, verified in your browser</span>
    : <span className="inline-flex items-center gap-1 text-[11px] text-red-300"><ShieldAlert className="h-3.5 w-3.5" /> signature does not verify, ignore this review</span>;
}

function PrivateNote({ r, keys, canOpen }) {
  const [text, setText] = useState(null);
  const [err, setErr] = useState('');
  const read = () => { try { setText(openPrivateNote(r, keys)); } catch { setErr('This wallet’s ML-KEM key can’t open it.'); } };
  return (
    <div className="rounded-lg border border-violet-400/20 bg-violet-400/[0.05] p-3 text-sm">
      {text != null
        ? <><div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-violet-200"><Unlock className="h-3.5 w-3.5" /> Private note, opened with your ML-KEM-1024 key</div><p className="whitespace-pre-wrap text-zinc-200">{text}</p></>
        : <div className="flex flex-wrap items-center gap-3">
            <Lock className="h-4 w-4 shrink-0 text-violet-300" />
            <span className="flex-1 text-xs text-zinc-300">{canOpen ? 'A private note is sealed for the freelancer with ML-KEM-1024. Only you two can read it.' : 'Private note for the freelancer, sealed with ML-KEM-1024. Nobody else can read it, not even Sealwork.'}</span>
            {canOpen && <Button size="sm" variant="secondary" onClick={read} disabled={!keys} data-act="read-note"><Unlock /> Read it</Button>}
          </div>}
      {err && <div className="mt-1 text-xs text-red-300">{err}</div>}
    </div>
  );
}

export function ReviewItem({ r, keys, viewer }) {
  const canOpen = !!viewer && [r.freelancer, r.client].includes(String(viewer).toLowerCase());
  return (
    <div className="space-y-2 rounded-xl border border-white/[0.08] bg-black/20 p-4">
      <div className="flex flex-wrap items-center gap-2"><Stars value={r.stars} /><span className="text-xs text-muted-foreground">Job #{r.job} · {new Date(r.at).toLocaleDateString()}</span></div>
      {r.comment && <p className="text-sm text-zinc-200">“{r.comment}”</p>}
      {r.note && <PrivateNote r={r} keys={keys} canOpen={canOpen} />}
      <Verified r={r} />
    </div>
  );
}

/** on a job page: Completed banner, the client's rating form, or the rating already given */
export function ReviewPanel({ job, role, W, completed, keys }) {
  const list = useReviews(job.freelancer, job);
  const mine = list?.find((r) => r.job === Number(job.id));
  const [stars, setStars] = useState(0);
  const [hov, setHov] = useState(0);
  const [comment, setComment] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { await publishReview(W, job, stars, comment, { note, keys }); toast.success('Rating published', { description: note.trim() ? 'Signed with your ML-DSA-87 key; the private note is sealed to the freelancer with ML-KEM-1024.' : 'Signed with your ML-DSA-87 key and tied to this paid escrow.' }); } catch (e) { toast.error('That didn’t go through', { description: e.shortMessage || e.message }); } finally { setBusy(false); }
  };
  const words = ['', 'Poor', 'Below expectations', 'Good', 'Great', 'Outstanding'];
  return (
    <Card className="mt-6 overflow-hidden">
      {completed && (
        <div className="flex items-center gap-3 border-b border-white/[0.06] bg-jade-500/[0.06] px-6 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-jade-500/15 ring-1 ring-jade-500/30"><Trophy className="h-5 w-5 text-jade-300" /></span>
          <div><div className="font-semibold">Job completed</div><div className="text-sm text-muted-foreground">Every milestone is settled. The work was paid for and unlocked through the escrow.</div></div>
        </div>
      )}
      <div className="space-y-4 p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm font-semibold">Rating</div>
          <span className="text-xs text-muted-foreground">public · post-quantum signed · one per paid job</span>
        </div>
        {list == null ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          : mine ? <ReviewItem r={mine} keys={keys} viewer={W?.evm} />
          : role === 'client' ? (
            <div className="space-y-3">
              <p className="text-sm text-zinc-300">How did the freelancer do? The stars and comment are public; the private note is for the freelancer only. Your rating is signed with your post-quantum key and only accepted from the client of a paid escrow, so it can’t be faked, bought with fake accounts, or forged after Q-Day. It never reveals the work itself.</p>
              <div className="flex items-center gap-3"><Stars value={hov || stars} size="h-7 w-7" onPick={setStars} hover={setHov} /><span className="text-sm text-muted-foreground">{words[hov || stars]}</span></div>
              <Textarea value={comment} maxLength={REVIEW_MAX} onChange={(e) => setComment(e.target.value)} placeholder="Optional: a short public comment (no private details, it is public forever)" className="min-h-[72px]" />
              <div className="space-y-1.5 rounded-xl border border-violet-400/20 bg-violet-400/[0.04] p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-200"><Lock className="h-3.5 w-3.5" /> Private note for the freelancer <span className="font-normal text-muted-foreground">· optional · sealed with ML-KEM-1024</span></div>
                <Textarea value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder="Honest feedback only the freelancer will read. It is encrypted in your browser; everyone else, Sealwork included, sees only that a note exists." className="min-h-[72px] border-violet-400/20 bg-black/30" data-act="private-note" />
              </div>
              <div className="flex items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{comment.length}/{REVIEW_MAX} · can’t be edited once signed</span><Button onClick={submit} disabled={!stars || busy} data-act="rate">{busy ? <Loader2 className="animate-spin" /> : <PenLine />} Sign and publish rating</Button></div>
            </div>
          )
          : <p className="text-sm text-muted-foreground">{role === 'freelancer' ? 'The client hasn’t rated this job yet. Ratings appear here and on your applications.' : 'The client hasn’t rated this job yet.'}</p>}
      </div>
    </Card>
  );
}

import { motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Briefcase, Clock, Gavel, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.jsx';
import { Badge } from '@/components/ui/badge.jsx';
import { Card } from '@/components/ui/card.jsx';
import { useWallet } from '@/lib/wallet-context.jsx';
import { money, openJobs, short } from '@/lib/chain.js';
import { go } from '@/lib/router.js';

const window_ = (s) => (s >= 86400 ? `${s / 86400} day${s === 86400 ? '' : 's'}` : `${s / 60} min`);

export default function Board() {
  const { W } = useWallet();
  const [jobs, setJobs] = useState(null);
  const load = useCallback(async () => { setJobs(null); try { setJobs(await openJobs()); } catch (e) { toast.error('Could not read the job board', { description: e.message }); setJobs([]); } }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="container py-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge><Briefcase className="mr-1 h-3 w-3" /> Job board</Badge>
          <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight">Open jobs</h1>
          <p className="mt-2 max-w-xl text-muted-foreground">Funded and waiting. Apply by signing the brief and the arbiter with your ML-DSA-87 key. The client picks one applicant, and you get paid the moment they can open your work.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={load}><RefreshCw /> Refresh</Button>
          <Button onClick={() => go(W ? '/new' : '/app')}><Plus /> Post a job</Button>
        </div>
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {jobs === null && [0, 1, 2, 3].map((i) => <div key={i} className="h-48 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.02]" />)}
        {jobs && jobs.length === 0 && (
          <Card className="col-span-full grid place-items-center p-12 text-center">
            <Briefcase className="h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-muted-foreground">No open jobs right now. Post the first one.</p>
            <Button className="mt-5" onClick={() => go(W ? '/new' : '/app')}><Plus /> Post a job</Button>
          </Card>
        )}
        {(jobs || []).map((j, i) => (
          <motion.a key={String(j.id)} href={`#/job/${j.id}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="group">
            <Card className="flex h-full flex-col p-6 transition group-hover:border-gold-500/40">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">#{String(j.id)} · posted by <span className="hex">{short(j.client)}</span></div>
                  <h2 className="mt-1 truncate text-lg font-semibold">{j.title}</h2>
                </div>
                <div className="shrink-0 text-right"><div className="text-xl font-bold">{money(j.token, j.total)}</div><div className="text-xs text-muted-foreground">in escrow</div></div>
              </div>
              {j.brief && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-zinc-300">{j.brief}</p>}
              <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-5 text-xs text-muted-foreground">
                <span>{j.milestones.length} milestone{j.milestones.length > 1 ? 's' : ''}</span>
                <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {window_(j.review)} review</span>
                <span className="flex items-center gap-1"><Gavel className="h-3.5 w-3.5" /> arbiter <span className="hex">{short(j.arbiter)}</span></span>
                {j.briefOk && <span className="flex items-center gap-1 text-jade-300"><ShieldCheck className="h-3.5 w-3.5" /> brief matches on-chain hash</span>}
                <span className="ml-auto flex items-center gap-1 font-semibold text-gold-400">View and apply <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" /></span>
              </div>
            </Card>
          </motion.a>
        ))}
      </div>
    </div>
  );
}

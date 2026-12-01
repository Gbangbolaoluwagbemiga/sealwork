import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ExternalLink, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { Card } from '@/components/ui/card.jsx';
import { Badge } from '@/components/ui/badge.jsx';
import { ADDRESS, DEPLOY, addrUrl, milestoneEvents, read, short, txUrl } from '@/lib/chain.js';
import { tryWithoutK1 } from '@/core.js';

export default function Proof() {
  const [s, setS] = useState(null);
  useEffect(() => {
    (async () => {
      const pj = DEPLOY.proof;
      const evs = await milestoneEvents(BigInt(pj.id), pj.milestone);
      const d = evs.findLast((e) => e.name === 'Delivered');
      const r = evs.findLast((e) => e.name === 'KeyReleased');
      const ok = await tryWithoutK1({ ciphertext: d.args.ciphertext, keyPart: r.args.keyPart, ctx: { jobId: pj.id, milestone: pj.milestone, version: Number(d.args.version) } });
      const jobs = Number(await read('jobCount'));
      setS({ pj, d, r, ok, jobs });
    })().catch((e) => setS({ error: e.message }));
  }, []);
  return (
    <div className="container max-w-4xl py-14">
      <Badge variant="violet">Live proof</Badge>
      <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Harvest now, decrypt never.</h1>
      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">This page just did what an attacker with the whole chain history can do: take a paid delivery’s ciphertext and the key half revealed at payment, and try to decrypt it.</p>
      {!s && <div className="mt-12 flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Pulling the delivery from QoreChain and attacking it…</div>}
      {s?.error && <div className="mt-12 text-red-300">{s.error}</div>}
      {s && !s.error && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-10 space-y-4">
          <Card className={`flex items-start gap-4 p-6 ${s.ok ? 'border-red-500/40' : 'border-gold-500/30'}`}>
            <motion.span initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: 'spring' }} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gold-500/10 ring-1 ring-gold-500/30"><Lock className="h-6 w-6 text-gold-400" /></motion.span>
            <div><div className="text-xl font-semibold">{s.ok ? 'Decrypted. This would be a bug.' : 'Attack failed. The work stays closed.'}</div><p className="mt-1 text-sm text-muted-foreground">AES-256-GCM refused to authenticate: the other half of the key is sealed with ML-KEM-1024, and only the client and the arbiter hold keys that open it.</p></div>
          </Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="p-5"><div className="text-xs uppercase tracking-widest text-muted-foreground">What the attacker had</div>
              <ul className="mt-3 space-y-2 text-sm"><li>Ciphertext: {(s.d.args.ciphertext.length / 2 - 1).toLocaleString()} bytes <a className="text-gold-400" href={txUrl(s.d.transactionHash)} target="_blank" rel="noreferrer">delivery tx <ExternalLink className="inline h-3 w-3" /></a></li><li>K2: <span className="hex">{s.r.args.keyPart.slice(0, 20)}…</span> <a className="text-gold-400" href={txUrl(s.r.transactionHash)} target="_blank" rel="noreferrer">payment tx <ExternalLink className="inline h-3 w-3" /></a></li><li>The ML-KEM envelope, every address, every amount</li></ul></Card>
            <Card className="p-5"><div className="text-xs uppercase tracking-widest text-muted-foreground">What it was missing</div>
              <ul className="mt-3 space-y-2 text-sm"><li>K1, sealed with ML-KEM-1024 (FIPS 203)</li><li>The client’s or arbiter’s ML-KEM secret key, which never leaves their browser</li></ul></Card>
          </div>
          <Card className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm"><span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-jade-400" /> Contract <a className="hex text-gold-400" href={addrUrl(ADDRESS)} target="_blank" rel="noreferrer">{short(ADDRESS)}</a> · {s.jobs} jobs on chain · QoreChain testnet (EVM 9800)</span><a className="text-gold-400 hover:underline" href="https://github.com/Gbangbolaoluwagbemiga/sealwork/blob/main/e2e-report.md" target="_blank" rel="noreferrer">Full testnet report →</a></Card>
        </motion.div>
      )}
    </div>
  );
}

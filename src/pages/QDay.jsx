import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { Bot, ExternalLink, FileLock2, Gavel, KeyRound, Loader2, Play, Repeat, ShieldCheck, Skull, Unlock, X } from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import { Badge } from '@/components/ui/badge.jsx';
import { Card } from '@/components/ui/card.jsx';
import { ADDRESS, DEPLOY, abi, addrUrl, short, txUrl } from '@/lib/lite.js';
import { askAI } from '@/lib/ai.js';
import { cn } from '@/lib/utils';

// The Q-Day model: secp256k1 is broken, so the attacker can act as ANY EVM account. eth_call lets us do exactly that
// (it takes any "from" without a signature), so each attack below is the real call an attacker would make, run against
// the deployed contract on the QoreChain testnet. Nothing is sent and nothing is spent.
const Q = DEPLOY.qday;
const rnd = (n) => { const b = new Uint8Array(n); crypto.getRandomValues(b); return '0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''); };

const ATTACKS = [
  { id: 'keyswap', icon: KeyRound, title: 'Swap the client’s encryption key', goal: 'Bind the attacker’s own ML-KEM key to the client’s address, so future deliveries are sealed to the attacker.', as: 'client' },
  { id: 'delivery', icon: FileLock2, title: 'Forge a delivery', goal: 'Deliver junk as the freelancer on an open milestone, with a forged ML-DSA-87 receipt.', as: 'freelancer' },
  { id: 'ruling', icon: Gavel, title: 'Forge a ruling', goal: 'Rule 100% to the freelancer on a live dispute, posing as the arbiter.', as: 'arbiter' },
  { id: 'replay', icon: Repeat, title: 'Replay a real ruling', goal: 'Harvest the same arbiter’s genuine ML-DSA-87 signature from another job’s transaction and replay it on this dispute.', as: 'arbiter' },
  { id: 'harvest', icon: Unlock, title: 'Decrypt the harvested file', goal: 'Take a paid delivery’s ciphertext from the event log, plus the key half revealed at payment, and decrypt it.', as: 'anyone' },
];

export default function QDay() {
  const [res, setRes] = useState({});
  const [running, setRunning] = useState(false);
  const [story, setStory] = useState(null);
  const [aiErr, setAiErr] = useState('');

  const runAll = async () => {
    setRunning(true); setRes({}); setStory(null); setAiErr('');
    const { pub } = await import('@/net.js');
    const { decodeFunctionData, keccak256 } = await import('viem');
    const once = async (fn, args, account) => {
      try { await pub.simulateContract({ address: ADDRESS, abi, functionName: fn, args, account }); return { refused: false, reason: 'ACCEPTED' }; }
      catch (e) { let name = e.cause?.data?.errorName; e.walk?.((x) => { if (!name && x?.data?.errorName) name = x.data.errorName; return false; }); return { refused: true, reason: name || (e.shortMessage || 'reverted').split('\n')[0], net: !name }; }
    };
    // a slow public RPC shouldn't hang the drill: 15 s per try, one retry, and only a contract revert counts as a refusal
    const sim = async (fn, args, account) => {
      for (let i = 0; i < 2; i++) {
        const r = await Promise.race([once(fn, args, account), new Promise((ok) => setTimeout(() => ok({ refused: false, reason: 'RPC timeout', net: true }), 15000))]);
        if (!r.net) return r;
        if (i === 1) return { refused: false, reason: `network error (${r.reason}); run again` };
      }
    };
    const out = {};
    const put = (id, r) => { out[id] = r; setRes((s) => ({ ...s, [id]: r })); };
    const T = BigInt(Q.target);
    for (const a of ATTACKS) {
      setRes((s) => ({ ...s, [a.id]: { pending: true } }));
      await new Promise((ok) => setTimeout(ok, 450));
      let r;
      if (a.id === 'keyswap') r = { ...(await sim('bindSealKey', [rnd(1600), rnd(4627)], Q.client)), detail: `bindSealKey from ${short(Q.client)} with a forged 4,627-byte signature` };
      if (a.id === 'delivery') r = { ...(await sim('deliver', [T, 1n, rnd(256), rnd(512), keccak256(rnd(32)), rnd(4627)], Q.freelancer)), detail: `deliver(job ${Q.target}, milestone 1) from ${short(Q.freelancer)}` };
      if (a.id === 'ruling') r = { ...(await sim('rule', [T, 0n, 10000, rnd(4627)], Q.arbiter)), detail: `rule(job ${Q.target}, milestone 0, 100%) from ${short(Q.arbiter)}` };
      if (a.id === 'replay') {
        const tx = await pub.getTransaction({ hash: Q.replay.tx });
        const { args } = decodeFunctionData({ abi, data: tx.input });
        r = { ...(await sim('rule', [T, 0n, Q.replay.bps, args[3]], Q.arbiter)), detail: `genuine signature from tx ${Q.replay.tx.slice(0, 10)}… (job ${Q.replay.id}) replayed on job ${Q.target}`, link: txUrl(Q.replay.tx) };
      }
      if (a.id === 'harvest') {
        const [{ milestoneEvents }, { tryWithoutK1 }] = await Promise.all([import('@/lib/chain.js'), import('@/core.js')]);
        const evs = await milestoneEvents(BigInt(DEPLOY.proof.id), DEPLOY.proof.milestone);
        const d = evs.findLast((e) => e.name === 'Delivered'); const k = evs.find((e) => e.name === 'KeyReleased');
        const opened = await tryWithoutK1({ ciphertext: d.args.ciphertext, keyPart: k.args.keyPart, ctx: { jobId: DEPLOY.proof.id, milestone: DEPLOY.proof.milestone, version: Number(d.args.version) } });
        r = { refused: !opened, reason: opened ? 'DECRYPTED' : 'AES-256-GCM auth failed', detail: `${(d.args.ciphertext.length - 2) / 2} B ciphertext + public K2 from job ${DEPLOY.proof.id}; K1 is under ML-KEM-1024`, link: txUrl(d.transactionHash) };
      }
      put(a.id, r);
    }
    setRunning(false);
    try {
      const s = await askAI('narrate', { results: ATTACKS.map((a) => ({ id: a.id, attack: a.title, goal: a.goal, outcome: out[a.id]?.refused ? 'refused' : 'succeeded', reason: out[a.id]?.reason })) });
      setStory(s);
    } catch (e) { setAiErr(e.message); }
  };

  const all = ATTACKS.every((a) => res[a.id] && !res[a.id].pending);
  const held = all && ATTACKS.every((a) => res[a.id].refused);

  return (
    <div className="container max-w-5xl py-12">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl">
        <Badge variant="red"><Skull className="mr-1 h-3 w-3" /> Q-Day simulation</Badge>
        <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Assume secp256k1 is broken. Attack.</h1>
        <p className="mt-3 text-lg text-muted-foreground">On Q-Day an attacker can sign as any classical account. We model that exactly: <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-sm">eth_call</code> accepts any <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-sm">from</code> without a signature. So each attack below is the real call, made as the real victim, against the <a href={addrUrl(ADDRESS)} target="_blank" rel="noreferrer" className="text-gold-400 hover:underline">deployed contract</a>. Nothing is sent and nothing is spent.</p>
      </motion.div>

      <Card className="mt-8 flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
        <div className="flex-1 text-sm text-muted-foreground">
          Target: <a href={`#/job/${Q.target}`} className="text-gold-400 hover:underline">job #{Q.target}</a>, kept live on testnet with one disputed and one open milestone, between private accounts (client <span className="hex">{short(Q.client)}</span>, freelancer <span className="hex">{short(Q.freelancer)}</span>, arbiter <span className="hex">{short(Q.arbiter)}</span>).
        </div>
        <Button size="lg" variant="destructive" onClick={runAll} disabled={running} data-act="qday-run">{running ? <Loader2 className="animate-spin" /> : <Play />} {all ? 'Run the attacks again' : 'Launch the attacks'}</Button>
      </Card>

      <div className="mt-6 space-y-3">
        {ATTACKS.map((a, i) => {
          const r = res[a.id];
          const I = a.icon;
          return (
            <motion.div key={a.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <Card className={cn('p-5 transition', r?.refused && 'border-jade-500/25', r && !r.pending && !r.refused && 'border-red-500/50')}>
                <div className="flex items-start gap-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-red-500/10 ring-1 ring-red-500/25"><I className="h-5 w-5 text-red-300" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold">{a.title} <span className="ml-1 text-xs font-normal text-muted-foreground">{a.as === 'anyone' ? 'by anyone' : `as the ${a.as}`}</span></div>
                      <AnimatePresence mode="wait">
                        {r?.pending && <motion.span key="p" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" /> attacking…</motion.span>}
                        {r && !r.pending && (
                          <motion.span key="r" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={cn('flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-xs', r.refused ? 'bg-jade-500/10 text-jade-300' : 'bg-red-500/15 text-red-300')}>
                            {r.refused ? <ShieldCheck className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}{r.refused ? 'Refused' : 'NOT refused'} · {r.reason}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{a.goal}</p>
                    {r?.detail && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-400"><span className="font-mono">{r.detail}</span>{r.link && <a href={r.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-gold-400 hover:underline">source <ExternalLink className="h-3 w-3" /></a>}</div>}
                  </div>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <AnimatePresence>
        {all && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6">
            <Card className={cn('p-6', held ? 'glow border-jade-500/30' : 'border-red-500/40')}>
              <div className="flex items-center gap-2 font-semibold"><Bot className="h-5 w-5 text-violet-300" /> {held ? 'Every attack was refused.' : 'An attack got through.'}</div>
              {story ? (
                <div className="mt-3 space-y-2 text-sm leading-relaxed text-zinc-300">
                  {story.intro && <p>{story.intro}</p>}
                  {(story.lines || []).map((l, k) => <motion.p key={k} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: k * 0.35 }}>{l}</motion.p>)}
                  {story.verdict && <p className="font-medium text-foreground">{story.verdict}</p>}
                  <p className="text-[11px] text-muted-foreground">Narrated by an AI from the results above. The refusals themselves come from the contract and the cipher, not the AI.</p>
                </div>
              ) : aiErr ? (
                <p className="mt-3 text-sm text-muted-foreground">Each forgery failed the contract’s ML-DSA-87 check through precompile 0x0a01. The replay failed because every signed text names the job, milestone and delivery. The harvested file stayed closed because K1 sits under ML-KEM-1024. (AI narration unavailable: {aiErr})</p>
              ) : <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> The AI is writing the attack report…</p>}
              <div className="mt-4 rounded-xl border border-white/[0.06] bg-black/20 p-4 text-xs leading-relaxed text-muted-foreground">
                <span className="font-semibold text-foreground">Layers an attacker meets on the real chain.</span> (1) QoreChain only lets an account send EVM transactions inside a window opened by a hybrid ML-DSA-87 signature, scoped here to Sealwork, so a stolen classical key alone can’t even submit. This simulation skips that layer on purpose. (2) Every promise that matters carries an ML-DSA-87 signature the contract checks. (3) The work itself is sealed with ML-KEM-1024.
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

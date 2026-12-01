import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { FileLock2, FileCheck2, KeyRound, ShieldCheck } from 'lucide-react';

// The hero animation: the sealed work in the middle, K1 arriving from the client's ML-KEM key, K2 arriving from the
// chain at the moment of payment, the two meeting, and the file opening. Loops.
const PHASES = ['sealed', 'k1', 'pay', 'open'];

export function SealVisual() {
  const reduce = useReducedMotion();
  const [p, setP] = useState(reduce ? 3 : 0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setP((x) => (x + 1) % PHASES.length), 1900);
    return () => clearInterval(t);
  }, [reduce]);
  const phase = PHASES[p];
  const open = phase === 'open';

  return (
    <div className="relative mx-auto aspect-[5/4] w-full max-w-[520px]">
      {/* orbit rings */}
      <div className="absolute inset-0 grid place-items-center">
        {[1, 0.78, 0.56].map((s, i) => (
          <motion.div key={i} className="absolute rounded-full border border-white/[0.06]" style={{ width: `${s * 100}%`, aspectRatio: '1' }} animate={{ rotate: i % 2 ? -360 : 360 }} transition={{ duration: 60 + i * 20, repeat: Infinity, ease: 'linear' }}>
            <span className="absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold-500/60 shadow-[0_0_12px_#f2b544]" />
          </motion.div>
        ))}
      </div>

      {/* the work */}
      <div className="absolute inset-0 grid place-items-center">
        <motion.div
          className="relative w-[46%] rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.02] p-5 backdrop-blur-xl"
          animate={{ boxShadow: open ? '0 0 0 1px rgba(67,210,154,.45), 0 30px 90px -20px rgba(67,210,154,.45)' : '0 0 0 1px rgba(242,181,68,.25), 0 30px 90px -20px rgba(242,181,68,.3)' }}
          transition={{ duration: 0.6 }}
        >
          <div className="mb-3 flex items-center justify-between text-[10px] uppercase tracking-widest text-muted-foreground"><span>brand-kit.zip</span><span>v1</span></div>
          <div className="relative grid h-24 place-items-center">
            <motion.div key={open ? 'o' : 'l'} initial={{ scale: 0.6, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
              {open ? <FileCheck2 className="h-14 w-14 text-jade-400" strokeWidth={1.4} /> : <FileLock2 className="h-14 w-14 text-gold-400" strokeWidth={1.4} />}
            </motion.div>
          </div>
          <div className="mt-3 space-y-1.5">
            {[0.9, 0.7, 0.8].map((w, i) => (
              <motion.div key={i} className="h-1.5 rounded-full" style={{ width: `${w * 100}%` }} animate={{ background: open ? 'rgba(67,210,154,.5)' : 'rgba(255,255,255,.08)' }} transition={{ delay: i * 0.08 }} />
            ))}
          </div>
          <motion.div className="mt-4 text-center text-xs font-semibold" animate={{ color: open ? '#5fe0ad' : '#ffcf73' }}>
            {open ? 'Unlocked · paid in the same tx' : phase === 'pay' ? 'Paying… revealing K2' : phase === 'k1' ? 'Client holds K1 · still locked' : 'Sealed · ML-KEM-1024'}
          </motion.div>
        </motion.div>
      </div>

      {/* K1 from the client */}
      <motion.div className="absolute left-0 top-[14%]" animate={{ x: p >= 1 ? 40 : 0, y: p >= 1 ? 40 : 0, opacity: open ? 0 : 1, scale: p >= 1 ? 0.9 : 1 }} transition={{ type: 'spring', stiffness: 120, damping: 16 }}>
        <KeyChip color="violet" label="K1" sub="ML-KEM-1024 · client & arbiter" />
      </motion.div>
      {/* K2 from the chain */}
      <motion.div className="absolute bottom-[12%] right-0" animate={{ x: p >= 2 ? -40 : 0, y: p >= 2 ? -40 : 0, opacity: open ? 0 : p >= 2 ? 1 : 0.55, scale: p >= 2 ? 0.9 : 1 }} transition={{ type: 'spring', stiffness: 120, damping: 16 }}>
        <KeyChip color="gold" label="K2" sub={p >= 2 ? 'revealed at payment' : 'committed on chain'} />
      </motion.div>

      {/* verified badge */}
      <motion.div className="absolute right-[4%] top-[8%] flex items-center gap-1.5 rounded-full border border-jade-500/30 bg-jade-500/10 px-3 py-1 text-[11px] font-semibold text-jade-400 backdrop-blur" animate={{ y: [0, -6, 0] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}>
        <ShieldCheck className="h-3.5 w-3.5" /> ML-DSA-87 receipt verified
      </motion.div>
    </div>
  );
}

function KeyChip({ color, label, sub }) {
  const c = color === 'violet' ? 'border-violet-400/40 bg-violet-400/10 text-violet-400 shadow-[0_10px_40px_-10px_rgba(201,160,255,.6)]' : 'border-gold-500/40 bg-gold-500/10 text-gold-400 shadow-[0_10px_40px_-10px_rgba(242,181,68,.6)]';
  return (
    <div className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 backdrop-blur-xl ${c}`}>
      <KeyRound className="h-4 w-4" />
      <div className="leading-tight"><div className="font-mono text-sm font-bold">{label}</div><div className="text-[10px] text-muted-foreground">{sub}</div></div>
    </div>
  );
}

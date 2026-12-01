import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { decodeFunctionData, formatEther } from 'viem';
import { abi, ADDRESS } from '@/lib/lite.js';

// The in-browser wallet behind the demo personas and guest accounts. It is drawn like a browser-extension popup
// (its own window, the requesting site, who signs, exactly what is being signed) so the demo feels like a real wallet.
const ACTIONS = { createJob: 'Hire and fund escrow', postJob: 'Post and fund a job', applyFor: 'Apply for a job', assign: 'Assign the freelancer', deliver: 'Deliver sealed work', accept: 'Accept the delivery', requestChanges: 'Ask for changes', dispute: 'Open a dispute', evidence: 'Seal the key half to the arbiter', rule: 'Sign a ruling', claim: 'Claim payment and release K2', refundLate: 'Refund a late milestone', refundUnruled: 'Reclaim an unruled dispute', cancelOpen: 'Cancel and refund', bindSealKey: 'Bind your encryption key', registerArbiter: 'Join the arbiter registry', approve: 'Approve fUSD spending' };

function describe(tx) {
  try {
    const { functionName, args } = decodeFunctionData({ abi, data: tx.data });
    return { fn: functionName, label: ACTIONS[functionName] || functionName, args: (args || []).map((a) => (typeof a === 'string' && a.length > 70 ? `${a.slice(0, 34)}…${a.slice(-8)} (${(a.length - 2) / 2} bytes)` : Array.isArray(a) ? `[${a.map(String).join(', ')}]` : String(a))) };
  } catch { return { fn: 'call', label: tx.to?.toLowerCase() === ADDRESS.toLowerCase() ? 'Contract call' : 'Token approval', args: [] }; }
}

export function WalletSheet({ req, onDone }) {
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setBusy(false); }, [req]);
  const W = req?.wallet;
  const d = req?.kind === 'tx' ? describe(req.tx) : null;
  const origin = typeof location !== 'undefined' ? location.origin : 'https://sealwork-pq.vercel.app';
  const done = (ok) => { if (ok) setBusy(true); if (ok && auto) { try { sessionStorage.setItem('sw-autosign', '1'); } catch { /* private mode */ } } setTimeout(() => onDone(ok), ok ? 380 : 0); };
  return (
    <AnimatePresence>
      {req && (
        <motion.div key="wallet" className="fixed inset-0 z-[70] grid place-items-center bg-black/55 p-4 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div data-wallet-sheet initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.97 }} transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="w-[min(420px,100%)] overflow-hidden rounded-2xl border border-white/10 bg-[#11132a] shadow-[0_40px_120px_rgba(0,0,0,.7)]">
            <div className="flex items-center gap-2 border-b border-white/[0.06] bg-[#0d0f22] px-3.5 py-2.5">
              <span className="h-3 w-3 rounded-full bg-[#ff5f57]" /><span className="h-3 w-3 rounded-full bg-[#febc2e]" /><span className="h-3 w-3 rounded-full bg-[#28c840]" />
              <span className="ml-2 truncate text-[11px] text-white/45">Sealwork wallet · extension</span>
            </div>
            <div className="max-h-[78vh] space-y-4 overflow-y-auto bg-[radial-gradient(500px_300px_at_80%_-10%,rgba(124,92,255,.22),transparent_60%)] px-5 pb-5 pt-4">
              <div className="rounded-lg bg-[#F2B544] py-1.5 text-center text-[11px] font-bold tracking-wide text-[#1a1405]">TESTNET: test tokens only, not real QOR</div>
              <div className="flex items-center gap-2.5"><span className="grid h-8 w-8 place-items-center rounded-lg bg-white"><span className="h-3.5 w-3.5 rounded-full border-[3px] border-[#11132a]" /></span><span className="text-lg font-bold">{W.kind === 'guest' ? 'Guest wallet' : 'Sealwork demo wallet'}</span></div>
              <div className="font-mono text-[13px] text-[#5ee9c5]">{origin}</div>
              <p className="text-[13px] leading-relaxed text-white/70">
                {req.kind === 'sign'
                  ? <>{origin} asks you to sign a message with your post-quantum key (ML-DSA-87) on qorechain-diana. Signing it moves no funds.</>
                  : <>{origin} asks you to send a transaction on QoreChain Testnet.</>}
              </p>
              <div className="text-[13px]"><div className="text-white/55">Signed by</div><div className="break-all font-mono text-[12px] text-white/85">{W.evm}</div><div className="text-[11px] text-white/40">{W.name}</div></div>
              <div className="max-h-56 overflow-y-auto whitespace-pre-wrap break-all rounded-xl border border-white/10 bg-black/30 p-3 font-mono text-[11.5px] leading-relaxed text-white/85">
                {req.kind === 'sign' ? req.text : [
                  `${d.label}`,
                  `Function: ${d.fn}()`,
                  `To: ${req.tx.to}`,
                  `Value: ${req.tx.value ? Number(formatEther(req.tx.value)).toLocaleString(undefined, { maximumFractionDigits: 6 }) : 0} QOR`,
                  `Data: ${req.tx.data ? (req.tx.data.length - 2) / 2 : 0} bytes`,
                  ...d.args.map((a, i) => `Argument ${i + 1}: ${a}`),
                  '',
                  'Sent inside an EVM window opened by a hybrid ML-DSA-87 signature.',
                ].join('\n')}
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-white/50"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="h-3.5 w-3.5 accent-[#7c5cff]" /> Approve automatically for this session</label>
              <div className="grid grid-cols-2 gap-3">
                <button onClick={() => done(false)} disabled={busy} data-act="wallet-reject" className="h-12 rounded-full border border-white/10 bg-[#1c1f3a] text-[15px] font-bold text-white transition hover:bg-[#252948]">Reject</button>
                <button onClick={() => done(true)} disabled={busy} data-act="wallet-approve" className="grid h-12 place-items-center rounded-full bg-gradient-to-r from-[#5ee9c5] via-[#7c9cff] to-[#9b5cff] text-[15px] font-bold text-[#0d0f22] shadow-[0_8px_30px_rgba(124,92,255,.45)] transition hover:brightness-110">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Approve'}</button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const PHASE = { connect: 'Reconnecting to QoreX…', prepare: 'Opening a post-quantum EVM window…', wallet: 'Confirm in your wallet…', chain: 'Confirming on QoreChain…' };
/** a small pill that says what the current transaction is waiting for */
export function TxStatus() {
  const [p, setP] = useState(null);
  const [sec, setSec] = useState(0);
  useEffect(() => { if (!p) return; setSec(0); const t0 = Date.now(); const i = setInterval(() => setSec(Math.floor((Date.now() - t0) / 1000)), 1000); return () => clearInterval(i); }, [p?.phase]);
  useEffect(() => {
    let t;
    const on = (e) => { clearTimeout(t); if (e.detail.phase === 'done') t = setTimeout(() => setP(null), 300); else setP(e.detail); };
    addEventListener('sw-tx', on);
    return () => { removeEventListener('sw-tx', on); clearTimeout(t); };
  }, []);
  return (
    <AnimatePresence>
      {p && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="fixed bottom-6 left-1/2 z-[65] -translate-x-1/2">
          <div className="flex items-center gap-2.5 rounded-full border border-gold-500/30 bg-[#16181f]/95 px-4 py-2.5 text-sm shadow-[0_20px_60px_rgba(0,0,0,.55)] backdrop-blur">
            <Loader2 className="h-4 w-4 animate-spin text-gold-400" />
            <span className="font-medium">{PHASE[p.phase]}</span>
            {sec > 2 && <span className="font-mono text-xs text-muted-foreground">{sec}s</span>}
            {p.phase === 'wallet' && sec > 6 && sec <= 25 && <span className="text-xs text-muted-foreground">· QoreX prepares a post-quantum signature before its popup opens</span>}
            {p.phase === 'wallet' && sec > 25 && <span className="text-xs text-muted-foreground">· still nothing? click the QoreX icon in your toolbar</span>}
            {p.hash && <a href={`https://explore.qore.network/tx/${p.hash}`} target="_blank" rel="noreferrer" className="font-mono text-xs text-gold-300 hover:underline">{p.hash.slice(0, 10)}…</a>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

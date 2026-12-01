import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { FileSignature, Send, ShieldCheck, X } from 'lucide-react';
import { decodeFunctionData, formatEther } from 'viem';
import { Button } from '@/components/ui/button.jsx';
import { Avatar } from '@/components/Avatar.jsx';
import { abi, ADDRESS, short } from '@/lib/lite.js';

const ACTIONS = { createJob: 'Hire and fund escrow', postJob: 'Post and fund a job', applyFor: 'Apply for a job', assign: 'Assign the freelancer', deliver: 'Deliver sealed work', accept: 'Accept the delivery', requestChanges: 'Ask for changes', dispute: 'Open a dispute', evidence: 'Seal the key half to the arbiter', rule: 'Sign a ruling', claim: 'Claim payment and release K2', refundLate: 'Refund a late milestone', refundUnruled: 'Reclaim an unruled dispute', cancelOpen: 'Cancel and refund', bindSealKey: 'Bind your encryption key', registerArbiter: 'Join the arbiter registry', approve: 'Approve fUSD spending' };

function describe(tx) {
  try {
    const { functionName, args } = decodeFunctionData({ abi, data: tx.data });
    const job = ['createJob', 'postJob', 'bindSealKey', 'registerArbiter'].includes(functionName) ? null : args?.[0];
    return { fn: functionName, label: ACTIONS[functionName] || functionName, job: job != null ? String(job) : null };
  } catch { return { fn: 'call', label: tx.to?.toLowerCase() === ADDRESS.toLowerCase() ? 'Contract call' : 'Token approval', job: null }; }
}

export function WalletSheet({ req, onDone }) {
  const [auto, setAuto] = useState(false);
  const W = req?.wallet;
  const d = req?.kind === 'tx' ? describe(req.tx) : null;
  const done = (ok) => { if (ok && auto) { try { sessionStorage.setItem('sw-autosign', '1'); } catch { /* private mode */ } } onDone(ok); };
  return (
    <AnimatePresence>
      {req && (
        <motion.div key="sheet" initial={{ opacity: 0, y: -16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.97 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          className="fixed right-4 top-20 z-[60] w-[min(380px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-white/10 bg-[#13151b] shadow-[0_30px_80px_rgba(0,0,0,.6)]" data-wallet-sheet>
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <div className="flex items-center gap-2.5"><Avatar role={W.role === 'guest' ? 'viewer' : W.role} size={28} label={W.role === 'guest' ? 'G' : undefined} /><div><div className="text-sm font-semibold">{W.kind === 'guest' ? 'Guest wallet' : 'Sealwork demo wallet'}</div><div className="hex text-[11px] text-muted-foreground">{W.name} · {short(W.evm)}</div></div></div>
            <span className="rounded-full border border-jade-500/30 bg-jade-500/10 px-2 py-0.5 text-[10px] font-semibold text-jade-300">QoreChain testnet</span>
          </div>
          <div className="space-y-3 p-4">
            {req.kind === 'sign' ? (<>
              <div className="flex items-center gap-2 text-sm font-semibold"><FileSignature className="h-4 w-4 text-gold-400" /> Signature request</div>
              <div className="text-xs text-muted-foreground">Sign this message with your post-quantum key (ML-DSA-87, 4,627-byte signature). The contract verifies it on chain.</div>
              <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">{req.text}</pre>
            </>) : (<>
              <div className="flex items-center gap-2 text-sm font-semibold"><Send className="h-4 w-4 text-gold-400" /> Transaction request</div>
              <div className="rounded-lg bg-black/40 p-3 text-sm">
                <div className="font-medium">{d.label}{d.job ? <span className="text-muted-foreground"> · job #{d.job}</span> : null}</div>
                <div className="mt-1 hex text-[11px] text-muted-foreground">{d.fn}() on {short(req.tx.to)}</div>
                {req.tx.value ? <div className="mt-2 text-sm">Sends <span className="font-semibold text-gold-300">{Number(formatEther(req.tx.value)).toLocaleString(undefined, { maximumFractionDigits: 4 })} QOR</span> into escrow</div> : null}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5 text-jade-400" /> Sent inside an EVM window opened by a hybrid ML-DSA-87 signature</div>
            </>)}
            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-muted-foreground"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="h-3.5 w-3.5 accent-[#F2B544]" /> Approve automatically for this session</label>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => done(false)} data-act="wallet-reject"><X /> Reject</Button>
              <Button onClick={() => done(true)} data-act="wallet-approve">{req.kind === 'sign' ? 'Sign' : 'Approve'}</Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

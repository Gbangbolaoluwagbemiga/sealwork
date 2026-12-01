import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

// tells an open tab when a newer version of Sealwork is live, so nobody keeps running old code
export function UpdateBanner() {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    const check = async () => {
      try { const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' }); const j = await r.json(); if (j.build && j.build !== __BUILD__) setStale(true); } catch { /* offline or dev */ }
    };
    const t = setInterval(check, 60000);
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    check();
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, []);
  return (
    <AnimatePresence>
      {stale && (
        <motion.div initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }} className="fixed left-1/2 top-3 z-[80] -translate-x-1/2">
          <button onClick={() => location.reload()} className="flex items-center gap-2 rounded-full border border-gold-500/40 bg-[#1b1a14] px-4 py-2 text-sm font-semibold text-gold-200 shadow-[0_20px_60px_rgba(0,0,0,.6)] hover:bg-[#25231a]">
            <RefreshCw className="h-4 w-4" /> A new version of Sealwork is available · Reload
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

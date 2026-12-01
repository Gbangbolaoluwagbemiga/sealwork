import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { detectQoreX } from './lite.js';
import { WalletSheet, TxStatus } from '@/components/WalletSheet.jsx';
// wallets and post-quantum crypto load on first connect, so the landing page stays light
const heavy = () => Promise.all([import('../wallet.js'), import('./chain.js')]);

const Ctx = createContext(null);
export const useWallet = () => useContext(Ctx);

export function WalletProvider({ children }) {
  const [W, setW] = useState(null);
  const [id, setId] = useState(null);
  const [qorex, setQorex] = useState(false);
  const [connecting, setConnecting] = useState(null);
  const [step, setStep] = useState('');
  const [restoring, setRestoring] = useState(() => { try { return !!localStorage.getItem('sw-last-wallet'); } catch { return false; } });
  const [req, setReq] = useState(null);
  useEffect(() => { import('../wallet.js').then((w) => w.setConfirmer((r) => new Promise((res) => {
    let autoOk = false; try { autoOk = sessionStorage.getItem('sw-autosign') === '1'; } catch { /* private mode */ }
    if (autoOk) return res(true);
    setReq({ ...r, res });
  }))); }, []);

  // QoreX can inject late (locked, slow start, opened after the page): keep watching instead of checking once
  const redetect = useCallback(() => detectQoreX(4000).then((v) => { if (v) setQorex(true); return v; }), []);
  useEffect(() => {
    redetect();
    const onAnnounce = (e) => { if (e.detail?.info?.rdns === 'network.qore.qorex' || /qorex/i.test(e.detail?.info?.name || '')) { window.__qorexEvm = e.detail.provider; setQorex(true); } };
    const onFocus = () => { if (document.visibilityState !== 'hidden') redetect(); };
    window.addEventListener('eip6963:announceProvider', onAnnounce);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    const poll = setInterval(() => { if (window.qorex?.native) { setQorex(true); clearInterval(poll); } }, 1000);
    const stop = setTimeout(() => clearInterval(poll), 60000);
    return () => { window.removeEventListener('eip6963:announceProvider', onAnnounce); window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onFocus); clearInterval(poll); clearTimeout(stop); };
  }, [redetect]);

  const refreshIdentity = useCallback(async (w = W, opts) => {
    if (!w) return setId(null);
    try { const [, chain] = await heavy(); setId(await chain.identity(w, opts)); } catch (e) { setId({ error: e.message }); }
  }, [W]);

  const LAST = 'sw-last-wallet';
  const remember = (k) => { try { k ? localStorage.setItem(LAST, k) : localStorage.removeItem(LAST); } catch { /* private mode */ } };
  const connect = useCallback(async (kind, { silent = false } = {}) => {
    setConnecting(kind);
    try {
      setStep('Loading the post-quantum toolkit…');
      const [wallet] = await heavy();
      const w = kind === 'qorex' ? await wallet.connectQoreX(setStep, { silent }) : kind === 'guest' ? await wallet.connectGuest() : await wallet.connectPersona(kind);
      setW(w);
      setId(null);
      if (!silent) window.scrollTo({ top: 0, behavior: 'instant' });
      refreshIdentity(w); // keys load in the background; the identity panel shows its own progress
      remember(kind);
      if (silent) return w;
      toast.success(w.kind === 'demo' ? `You are now ${w.name}` : w.kind === 'guest' ? 'Signed in as your guest account' : 'QoreX connected', { description: w.kind === 'demo' ? 'Shared testnet persona. Switch any time from the top bar.' : w.qor });
      return w;
    } catch (e) {
      if (silent) { remember(null); return null; }
      toast.error('Could not connect', { description: e.message });
      throw e;
    } finally { setConnecting(null); setStep(''); }
  }, [refreshIdentity]);

  const disconnect = useCallback(() => { remember(null); setW(null); setId(null); }, []);

  // reconnect after a reload the way the person last connected (QoreX only if it already authorised this site)
  const tried = useRef(false);
  useEffect(() => {
    if (tried.current) return; tried.current = true;
    let last = null; try { last = localStorage.getItem(LAST); } catch { /* private mode */ }
    if (!last) { setRestoring(false); return; }
    (async () => {
      try {
        if (last === 'qorex' && !(await detectQoreX(5000))) return;
        // never leave the page on “Reconnecting…”: give up after 10 s and show the Connect screen
        await Promise.race([connect(last, { silent: true }), new Promise((ok) => setTimeout(ok, 10000))]);
      } finally { setRestoring(false); }
    })();
  }, [connect]);

  return <Ctx.Provider value={{ W, id, qorex, connecting, step, restoring, connect, disconnect, refreshIdentity, redetect }}>{children}<WalletSheet req={req} onDone={(ok) => { req?.res(ok); setReq(null); }} /><TxStatus /></Ctx.Provider>;
}

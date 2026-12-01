import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { detectQoreX } from './lite.js';
// wallets and post-quantum crypto load on first connect, so the landing page stays light
const heavy = () => Promise.all([import('../wallet.js'), import('./chain.js')]);

const Ctx = createContext(null);
export const useWallet = () => useContext(Ctx);

export function WalletProvider({ children }) {
  const [W, setW] = useState(null);
  const [id, setId] = useState(null);
  const [qorex, setQorex] = useState(false);
  const [connecting, setConnecting] = useState(null);

  useEffect(() => { detectQoreX(4000).then(setQorex); }, []);

  const refreshIdentity = useCallback(async (w = W, opts) => {
    if (!w) return setId(null);
    try { const [, chain] = await heavy(); setId(await chain.identity(w, opts)); } catch (e) { setId({ error: e.message }); }
  }, [W]);

  const connect = useCallback(async (kind) => {
    setConnecting(kind);
    try {
      const [wallet] = await heavy();
      const w = kind === 'qorex' ? await wallet.connectQoreX() : await wallet.connectPersona(kind);
      setW(w);
      setId(null);
      await refreshIdentity(w);
      toast.success(w.kind === 'demo' ? `You are now ${w.name}` : 'QoreX connected', { description: w.kind === 'demo' ? 'Shared testnet persona. Switch any time from the top bar.' : w.qor });
      return w;
    } catch (e) {
      toast.error('Could not connect', { description: e.message });
      throw e;
    } finally { setConnecting(null); }
  }, [refreshIdentity]);

  const disconnect = useCallback(() => { setW(null); setId(null); }, []);

  return <Ctx.Provider value={{ W, id, qorex, connecting, connect, disconnect, refreshIdentity}}>{children}</Ctx.Provider>;
}

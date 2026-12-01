import { motion } from 'framer-motion';
import { LogOut, Wallet } from 'lucide-react';
import { Logo } from './Logo.jsx';
import { Button } from './ui/button.jsx';
import { useWallet } from '@/lib/wallet-context.jsx';
import { short } from '@/lib/chain.js';
import { go } from '@/lib/router.js';
import { cn } from '@/lib/utils';

const ROLE_SHORT = { client: 'Ada', freelancer: 'Tunde', arbiter: 'Ngozi' };

export function Navbar({ app }) {
  const { W, connect, disconnect, connecting } = useWallet();
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-background/70 backdrop-blur-xl">
      <div className="container flex h-16 items-center gap-4">
        <Logo />
        <span className="hidden rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] text-muted-foreground sm:inline">QoreChain testnet</span>
        {!app && (
          <nav className="ml-6 hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#how" className="hover:text-foreground">How it works</a>
            <a href="#security" className="hover:text-foreground">Security</a>
            <a href="#/proof" className="hover:text-foreground">Live proof</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
          </nav>
        )}
        <div className="ml-auto flex items-center gap-2">
          {W?.kind === 'demo' && (
            <div className="relative flex rounded-xl border border-white/10 bg-black/30 p-1">
              {Object.keys(ROLE_SHORT).map((r) => (
                <button key={r} disabled={!!connecting} onClick={() => r !== W.role && connect(r)} className={cn('relative z-10 rounded-lg px-3 py-1 text-xs font-semibold transition', W.role === r ? 'text-[#1a1405]' : 'text-muted-foreground hover:text-foreground')}>
                  {W.role === r && <motion.span layoutId="persona-pill" className="absolute inset-0 -z-10 rounded-lg bg-gold-500" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
                  {ROLE_SHORT[r]}
                </button>
              ))}
            </div>
          )}
          {W ? (
            <>
              <span className="hidden items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-xs sm:flex"><span className={cn('h-2 w-2 rounded-full', W.kind === 'qorex' ? 'bg-sky-400' : 'bg-gold-500')} />{W.kind === 'qorex' ? 'QoreX' : 'Demo'}<span className="hex text-muted-foreground">{short(W.evm)}</span></span>
              <Button variant="ghost" size="icon" onClick={() => { disconnect(); go('/'); }} title="Disconnect"><LogOut /></Button>
            </>
          ) : (
            app ? null : <Button size="sm" onClick={() => go('/app')}><Wallet /> Launch app</Button>
          )}
        </div>
      </div>
    </header>
  );
}

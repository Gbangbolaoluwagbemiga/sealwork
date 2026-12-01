import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { LogOut, Menu, Wallet, X } from 'lucide-react';
import { Logo } from './Logo.jsx';
import { Button } from './ui/button.jsx';
import { useWallet } from '@/lib/wallet-context.jsx';
import { short } from '@/lib/lite.js';
import { go } from '@/lib/router.js';
import { cn } from '@/lib/utils';

const APP_LINKS = [['/app', 'My jobs'], ['/board', 'Job board'], ['/new', 'Post a job'], ['/qday', 'Q-Day test']];
const LINKS = [['/try', 'Try it live'], ['/board', 'Job board'], ['/how-it-works', 'How it works'], ['/qday', 'Q-Day test'], ['/security', 'Security'], ['/faq', 'FAQ']];
const ROLE_SHORT = { client: 'Ada', freelancer: 'Tunde', arbiter: 'Ngozi' };

export function Navbar({ app, path }) {
  const { W, connect, disconnect, connecting } = useWallet();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-background/70 backdrop-blur-xl">
      <div className="container flex h-16 items-center gap-4">
        <Logo />
        <span className="hidden rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] text-muted-foreground sm:inline">QoreChain testnet</span>
        {W && (
          <nav className="ml-6 hidden items-center gap-1 text-sm md:flex">
            {APP_LINKS.map(([to, label]) => (
              <a key={to} href={`#${to}`} className={cn('relative rounded-lg px-3 py-1.5 transition', path === to ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                {path === to && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-lg bg-white/[0.06]" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
                {label}
              </a>
            ))}
          </nav>
        )}
        {!W && (
          <nav className="ml-6 hidden items-center gap-1 text-sm md:flex">
            {LINKS.map(([to, label]) => (
              <a key={to} href={`#${to}`} className={cn('relative rounded-lg px-3 py-1.5 transition', path === to ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                {path === to && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-lg bg-white/[0.06]" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
                {label}
              </a>
            ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-2">
          {(W || !app) && <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X /> : <Menu />}</Button>}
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
              <span className="hidden items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-xs sm:flex"><span className={cn('h-2 w-2 rounded-full', W.kind === 'qorex' ? 'bg-sky-400' : 'bg-gold-500')} />{W.kind === 'qorex' ? 'QoreX' : W.kind === 'guest' ? 'Guest' : 'Demo'}<span className="hex text-muted-foreground">{short(W.evm)}</span></span>
              <Button variant="ghost" size="icon" onClick={() => { disconnect(); go('/'); }} title="Disconnect"><LogOut /></Button>
            </>
          ) : (
            app ? null : <Button size="sm" onClick={() => go('/app')}><Wallet /> Launch app</Button>
          )}
        </div>
      </div>
      <AnimatePresence>
        {open && (W || !app) && (
          <motion.nav initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-white/[0.06] md:hidden">
            <div className="container flex flex-col py-2">
              {(W ? APP_LINKS : LINKS).map(([to, label]) => <a key={to} href={`#${to}`} className={cn('rounded-lg px-3 py-3 text-sm', path === to ? 'bg-white/[0.06] text-foreground' : 'text-muted-foreground')}>{label}</a>)}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

import { Logo } from './Logo.jsx';
import { ADDRESS, addrUrl } from '@/lib/chain.js';
export function Footer() {
  return (
    <footer className="mt-24 border-t border-white/[0.06]">
      <div className="container flex flex-col gap-6 py-10 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4"><Logo className="text-foreground" /><span>Post-quantum escrow on QoreChain</span></div>
        <div className="flex flex-wrap gap-5">
          <a className="hover:text-foreground" href={addrUrl(ADDRESS)} target="_blank" rel="noreferrer">Contract</a>
          <a className="hover:text-foreground" href="https://github.com/Gbangbolaoluwagbemiga/sealwork" target="_blank" rel="noreferrer">GitHub</a>
          <a className="hover:text-foreground" href="https://github.com/Gbangbolaoluwagbemiga/sealwork/blob/main/e2e-report.md" target="_blank" rel="noreferrer">Testnet report</a>
          <a className="hover:text-foreground" href="https://build.qorechain.io" target="_blank" rel="noreferrer">Build Before Q-Day</a>
        </div>
      </div>
    </footer>
  );
}

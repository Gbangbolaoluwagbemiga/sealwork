export function Logo({ className = '' }) {
  return (
    <a href="#/" className={`flex items-center gap-2.5 font-display text-xl font-semibold tracking-tight ${className}`}>
      <span className="relative grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-white/10 to-white/0 ring-1 ring-white/15">
        <svg width="20" height="20" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="7" width="26" height="19" rx="3" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M4 9l12 9 12-9" fill="none" stroke="currentColor" strokeWidth="2.4" /><circle cx="16" cy="19" r="4.2" fill="#f2b544" /></svg>
      </span>
      Sealwork
    </a>
  );
}

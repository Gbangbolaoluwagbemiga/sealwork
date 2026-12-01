const COLORS = { client: 'from-sky-400 to-indigo-500', freelancer: 'from-gold-400 to-orange-500', arbiter: 'from-violet-400 to-fuchsia-500', viewer: 'from-zinc-400 to-zinc-600' };
const NAMES = { client: 'A', freelancer: 'T', arbiter: 'N' };
export function Avatar({ role = 'viewer', label, size = 36 }) {
  return <span style={{ width: size, height: size }} className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br ${COLORS[role]} text-[13px] font-bold text-black/80 ring-2 ring-black/40`}>{label ?? NAMES[role] ?? '•'}</span>;
}

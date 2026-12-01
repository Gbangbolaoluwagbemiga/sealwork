import * as React from 'react';
import { cn } from '@/lib/utils';
export const Input = React.forwardRef(({ className, ...p }, ref) => <input ref={ref} className={cn('flex h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3.5 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500/50 focus-visible:border-gold-500/50 transition', className)} {...p} />);
export const Textarea = React.forwardRef(({ className, ...p }, ref) => <textarea ref={ref} className={cn('flex min-h-[90px] w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-3 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500/50 focus-visible:border-gold-500/50 transition', className)} {...p} />);
export function Label({ className, ...p }) { return <label className={cn('text-xs font-medium uppercase tracking-wider text-muted-foreground', className)} {...p} />; }

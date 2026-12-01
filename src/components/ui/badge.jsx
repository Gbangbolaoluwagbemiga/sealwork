import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
const badgeVariants = cva('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors', {
  variants: {
    variant: {
      default: 'border-gold-500/30 bg-gold-500/10 text-gold-400',
      jade: 'border-jade-500/30 bg-jade-500/10 text-jade-400',
      violet: 'border-violet-400/30 bg-violet-400/10 text-violet-400',
      blue: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
      red: 'border-red-400/30 bg-red-400/10 text-red-300',
      outline: 'border-white/15 text-muted-foreground',
    },
  },
  defaultVariants: { variant: 'default' },
});
export function Badge({ className, variant, ...props }) { return <div className={cn(badgeVariants({ variant }), className)} {...props} />; }

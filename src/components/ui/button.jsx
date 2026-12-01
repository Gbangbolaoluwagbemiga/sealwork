import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 active:scale-[0.98]',
  {
    variants: {
      variant: {
        default: 'bg-gold-500 text-[#1a1405] shadow-[0_0_0_1px_rgba(242,181,68,.4),0_8px_30px_-8px_rgba(242,181,68,.55)] hover:bg-gold-400',
        secondary: 'bg-white/[0.06] text-foreground border border-white/10 hover:bg-white/[0.1]',
        outline: 'border border-white/15 bg-transparent hover:bg-white/[0.05]',
        ghost: 'hover:bg-white/[0.06]',
        destructive: 'bg-red-500/10 text-red-300 border border-red-500/30 hover:bg-red-500/20',
        jade: 'bg-jade-500 text-[#04210f] hover:bg-jade-400 shadow-[0_8px_30px_-8px_rgba(67,210,154,.55)]',
        link: 'text-gold-400 underline-offset-4 hover:underline',
      },
      size: { default: 'h-10 px-4', sm: 'h-8 rounded-lg px-3 text-xs', lg: 'h-12 rounded-2xl px-6 text-base', icon: 'h-9 w-9' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

const Button = React.forwardRef(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
});
Button.displayName = 'Button';
export { Button, buttonVariants };

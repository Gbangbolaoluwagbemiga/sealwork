import * as A from '@radix-ui/react-accordion';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
export const Accordion = A.Root;
export const AccordionItem = ({ className, ...p }) => <A.Item className={cn('border-b border-white/[0.08]', className)} {...p} />;
export function AccordionTrigger({ className, children, ...p }) {
  return (
    <A.Header className="flex"><A.Trigger className={cn('flex flex-1 items-center justify-between py-5 text-left font-medium transition hover:text-gold-400 [&[data-state=open]>svg]:rotate-180', className)} {...p}>{children}<ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200" /></A.Trigger></A.Header>
  );
}
export const AccordionContent = ({ className, children, ...p }) => <A.Content className="overflow-hidden text-sm text-muted-foreground data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down" {...p}><div className={cn('pb-5', className)}>{children}</div></A.Content>;

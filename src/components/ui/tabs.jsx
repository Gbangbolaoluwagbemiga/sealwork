import * as T from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';
export const Tabs = T.Root;
export const TabsList = ({ className, ...p }) => <T.List className={cn('inline-flex h-10 items-center rounded-xl border border-white/10 bg-black/30 p-1', className)} {...p} />;
export const TabsTrigger = ({ className, ...p }) => <T.Trigger className={cn('inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition data-[state=active]:bg-white/10 data-[state=active]:text-foreground', className)} {...p} />;
export const TabsContent = ({ className, ...p }) => <T.Content className={cn('mt-4 focus-visible:outline-none', className)} {...p} />;

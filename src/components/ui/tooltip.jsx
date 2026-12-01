import * as T from '@radix-ui/react-tooltip';
export const TooltipProvider = T.Provider;
export function Tip({ content, children }) {
  return (
    <T.Root delayDuration={150}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal><T.Content sideOffset={6} className="z-50 max-w-xs rounded-lg border border-white/10 bg-popover px-3 py-2 text-xs text-popover-foreground shadow-xl animate-in fade-in-0 zoom-in-95">{content}</T.Content></T.Portal>
    </T.Root>
  );
}

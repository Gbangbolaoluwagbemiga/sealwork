import * as S from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
export function Select({ value, onValueChange, options, className }) {
  return (
    <S.Root value={value} onValueChange={onValueChange}>
      <S.Trigger className={cn('flex h-11 w-full items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500/50', className)}><S.Value /><S.Icon><ChevronDown className="h-4 w-4 opacity-60" /></S.Icon></S.Trigger>
      <S.Portal><S.Content position="popper" sideOffset={6} className="z-50 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-white/10 bg-popover shadow-2xl animate-in fade-in-0 zoom-in-95">
        <S.Viewport className="p-1">{options.map((o) => (
          <S.Item key={o.value} value={o.value} className="relative flex cursor-pointer select-none items-center rounded-lg py-2 pl-8 pr-3 text-sm outline-none data-[highlighted]:bg-white/10">
            <S.ItemIndicator className="absolute left-2.5"><Check className="h-4 w-4 text-gold-400" /></S.ItemIndicator><S.ItemText>{o.label}</S.ItemText>
          </S.Item>))}</S.Viewport>
      </S.Content></S.Portal>
    </S.Root>
  );
}

import * as S from '@radix-ui/react-slider';
import { cn } from '@/lib/utils';
export function Slider({ className, ...p }) {
  return (
    <S.Root className={cn('relative flex w-full touch-none select-none items-center', className)} {...p}>
      <S.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-white/10"><S.Range className="absolute h-full bg-gradient-to-r from-violet-400 to-gold-500" /></S.Track>
      <S.Thumb className="block h-5 w-5 rounded-full border-2 border-gold-500 bg-background shadow transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500/50" />
    </S.Root>
  );
}

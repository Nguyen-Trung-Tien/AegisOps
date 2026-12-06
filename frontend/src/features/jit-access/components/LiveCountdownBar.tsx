'use client';

import { cn } from '@/lib/utils';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';

interface LiveCountdownBarProps {
  startsAtIso: string;
  expiresAtIso: string;
  label?: string;
  compact?: boolean;
}

export function formatRemainingDuration(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return [hours, minutes, seconds]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

export function LiveCountdownBar({
  startsAtIso,
  expiresAtIso,
  label,
  compact = false,
}: LiveCountdownBarProps) {
  const shouldReduceMotion = useReducedMotion();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const startMs = new Date(startsAtIso).getTime();
  const endMs = new Date(expiresAtIso).getTime();
  const totalMs = Math.max(1, endMs - startMs);
  const remainingMs = Math.max(0, endMs - nowMs);
  const ratio = Math.min(1, Math.max(0, remainingMs / totalMs));

  const remainingMinutes = remainingMs / 60_000;
  const barColor =
    remainingMinutes < 5
      ? 'bg-red-500'
      : remainingMinutes < 15
        ? 'bg-amber-500'
        : 'bg-emerald-500';
  const textColor =
    remainingMinutes < 5
      ? 'text-red-400'
      : remainingMinutes < 15
        ? 'text-amber-400'
        : 'text-emerald-400';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        {label ? <span className="text-text-secondary">{label}</span> : null}
        <span className={cn('font-mono tabular-nums font-semibold', textColor)}>
          {formatRemainingDuration(remainingMs)}
        </span>
      </div>
      {!compact ? (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
          <motion.div
            className={cn(
              'h-full w-full origin-left rounded-full transition-colors duration-500',
              barColor,
            )}
            initial={false}
            animate={{ scaleX: ratio }}
            transition={
              shouldReduceMotion
                ? { duration: 0.01 }
                : { duration: 0.45, ease: 'linear' }
            }
          />
        </div>
      ) : null}
    </div>
  );
}

'use client';

import { cn } from '@/lib/utils';
import { motion, useReducedMotion } from 'motion/react';

export type StatusPulseVariant = 'live' | 'breakGlass' | 'frozen' | 'warning';

const VARIANT_CLASSES: Record<StatusPulseVariant, string> = {
  live: 'bg-emerald-400',
  breakGlass: 'bg-status-danger',
  frozen: 'bg-sky-400',
  warning: 'bg-status-warning',
};

interface StatusPulseProps {
  variant?: StatusPulseVariant;
  className?: string;
}

export function StatusPulse({ variant = 'live', className }: StatusPulseProps) {
  const shouldReduceMotion = useReducedMotion();
  const colorClass = VARIANT_CLASSES[variant];

  return (
    <span className={cn('relative inline-flex h-2 w-2 shrink-0', className)}>
      {!shouldReduceMotion ? (
        <motion.span
          aria-hidden="true"
          className={cn(
            'absolute inline-flex h-full w-full rounded-full',
            colorClass,
          )}
          animate={{ scale: [1, 1.8], opacity: [0.7, 0] }}
          transition={{
            duration: 2,
            repeat: Number.POSITIVE_INFINITY,
            ease: 'easeOut',
          }}
        />
      ) : null}
      <span
        className={cn('relative inline-flex h-2 w-2 rounded-full', colorClass)}
      />
    </span>
  );
}

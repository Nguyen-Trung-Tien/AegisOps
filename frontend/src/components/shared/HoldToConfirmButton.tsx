'use client';

import { cn } from '@/lib/utils';
import { motion, useReducedMotion } from 'motion/react';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

interface HoldToConfirmButtonProps {
  onConfirm: () => void;
  holdDurationMs?: number;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
  holdingLabel?: string;
}

export function HoldToConfirmButton({
  onConfirm,
  holdDurationMs = 1500,
  disabled = false,
  className,
  children,
  holdingLabel,
}: HoldToConfirmButtonProps) {
  const shouldReduceMotion = useReducedMotion();
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const confirmedRef = useRef(false);

  const cancelHold = useCallback(() => {
    if (timerRef.current !== null) {
      window.cancelAnimationFrame(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
    setProgress(0);
    confirmedRef.current = false;
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.cancelAnimationFrame(timerRef.current);
      }
    };
  }, []);

  const startHold = useCallback(() => {
    if (disabled || holding) return;
    setHolding(true);
    confirmedRef.current = false;
    startRef.current = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startRef.current;
      const ratio = Math.min(1, elapsed / holdDurationMs);
      setProgress(ratio);

      if (ratio >= 1 && !confirmedRef.current) {
        confirmedRef.current = true;
        setHolding(false);
        setProgress(0);
        timerRef.current = null;
        onConfirm();
        return;
      }

      timerRef.current = window.requestAnimationFrame(tick);
    };

    timerRef.current = window.requestAnimationFrame(tick);
  }, [disabled, holding, holdDurationMs, onConfirm]);

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          cancelHold();
        }
      }}
      className={cn(
        'relative inline-flex select-none items-center justify-center overflow-hidden rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:pointer-events-none disabled:opacity-50',
        'bg-red-600/90 hover:bg-red-600 border border-red-500/40',
        className,
      )}
    >
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-red-400/35"
        initial={false}
        animate={{ width: `${Math.round(progress * 100)}%` }}
        transition={
          shouldReduceMotion
            ? { duration: 0.01 }
            : { type: 'spring', stiffness: 380, damping: 32 }
        }
      />
      <span className="relative z-10 flex items-center gap-2">
        {holding && holdingLabel ? holdingLabel : children}
      </span>
    </button>
  );
}

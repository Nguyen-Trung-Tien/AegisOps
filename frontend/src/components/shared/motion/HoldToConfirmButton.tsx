'use client';

import { SHAKE_KEYFRAMES, SPRING_SNAPPY } from '@/lib/motion';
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
  const [shakeKey, setShakeKey] = useState(0);
  const [completedPulse, setCompletedPulse] = useState(false);
  const timerRef = useRef<number | null>(null);
  const pulseTimeoutRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const confirmedRef = useRef(false);

  const cancelHold = useCallback(() => {
    if (timerRef.current !== null) {
      window.cancelAnimationFrame(timerRef.current);
      timerRef.current = null;
    }
    if (holding && !confirmedRef.current) {
      setShakeKey((k) => k + 1);
    }
    setHolding(false);
    setProgress(0);
    confirmedRef.current = false;
  }, [holding]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.cancelAnimationFrame(timerRef.current);
      }
      if (pulseTimeoutRef.current !== null) {
        window.clearTimeout(pulseTimeoutRef.current);
      }
    };
  }, []);

  const startHold = useCallback(() => {
    if (disabled || holding) return;
    setHolding(true);
    setCompletedPulse(false);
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
        setCompletedPulse(true);
        timerRef.current = null;
        pulseTimeoutRef.current = window.setTimeout(() => {
          setCompletedPulse(false);
        }, 350);
        onConfirm();
        return;
      }

      timerRef.current = window.requestAnimationFrame(tick);
    };

    timerRef.current = window.requestAnimationFrame(tick);
  }, [disabled, holding, holdDurationMs, onConfirm]);

  return (
    <motion.button
      key={shakeKey > 0 ? `hold-btn-${shakeKey}` : 'hold-btn'}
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
      initial={false}
      animate={
        shouldReduceMotion
          ? undefined
          : shakeKey > 0
            ? { x: SHAKE_KEYFRAMES }
            : completedPulse
              ? { scale: [1, 1.03, 1] }
              : { x: 0, scale: 1 }
      }
      transition={{ duration: 0.28 }}
      className={cn(
        'relative inline-flex select-none items-center justify-center overflow-hidden rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:pointer-events-none disabled:opacity-50',
        'border border-red-500/40 bg-red-600/90 hover:bg-red-600',
        completedPulse && 'ring-2 ring-red-300/70',
        className,
      )}
    >
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 origin-left bg-red-400/35"
        initial={false}
        animate={{ scaleX: progress }}
        transition={
          shouldReduceMotion
            ? { duration: 0.01 }
            : holding
              ? { duration: 0.016, ease: 'linear' }
              : SPRING_SNAPPY
        }
      />
      <span className="relative z-10 flex items-center gap-2">
        {holding && holdingLabel ? holdingLabel : children}
      </span>
    </motion.button>
  );
}

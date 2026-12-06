'use client';

import { EASE_OUT_EXPO } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';

interface PageTransitionProps {
  children: ReactNode;
  className?: string;
}

export function PageTransition({ children, className }: PageTransitionProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: shouldReduceMotion ? 0.1 : 0.22,
        ease: EASE_OUT_EXPO,
      }}
      className={cn('min-w-0', className)}
    >
      {children}
    </motion.div>
  );
}

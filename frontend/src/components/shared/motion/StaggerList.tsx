'use client';

import { EASE_OUT_EXPO } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';

interface StaggerListProps {
  children: ReactNode;
  className?: string;
  staggerDelay?: number;
}

export function StaggerList({
  children,
  className,
  staggerDelay = 0.04,
}: StaggerListProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: shouldReduceMotion ? 0 : staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface StaggerItemProps {
  children: ReactNode;
  className?: string;
  index?: number;
  maxStaggerItems?: number;
}

export function StaggerItem({
  children,
  className,
  index,
  maxStaggerItems = 10,
}: StaggerItemProps) {
  const shouldReduceMotion = useReducedMotion();
  const skipStagger =
    shouldReduceMotion || (index !== undefined && index >= maxStaggerItems);

  if (skipStagger) {
    return <div className={cn('min-w-0', className)}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 8 },
        visible: {
          opacity: 1,
          y: 0,
          transition: {
            duration: 0.24,
            ease: EASE_OUT_EXPO,
          },
        },
      }}
      className={cn('min-w-0', className)}
    >
      {children}
    </motion.div>
  );
}

// Example: Reduced-Motion Aware Spring Config
import { useReducedMotion } from 'motion/react';

export function useAegisSpring() {
  const shouldReduceMotion = useReducedMotion();
  return shouldReduceMotion
    ? { duration: 0.01 }
    : { type: 'spring' as const, stiffness: 380, damping: 32 };
}

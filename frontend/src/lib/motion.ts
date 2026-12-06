import type { Transition } from 'motion/react';

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 500,
  damping: 35,
  mass: 0.8,
};

export const SPRING_SMOOTH: Transition = {
  type: 'spring',
  stiffness: 320,
  damping: 30,
  mass: 1,
};

export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const SHAKE_KEYFRAMES = [0, -3, 3, -2, 2, 0];

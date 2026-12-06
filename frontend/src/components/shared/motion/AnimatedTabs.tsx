'use client';

import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';

export interface AnimatedTabItem<T extends string = string> {
  value: T;
  label: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
}

interface AnimatedTabsProps<T extends string = string> {
  items: ReadonlyArray<AnimatedTabItem<T>>;
  value: T;
  onValueChange: (value: T) => void;
  layoutId: string;
  className?: string;
  tabClassName?: string;
  ariaLabel?: string;
}

export function AnimatedTabs<T extends string = string>({
  items,
  value,
  onValueChange,
  layoutId,
  className,
  tabClassName,
  ariaLabel,
}: AnimatedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex flex-wrap items-center gap-1 rounded-lg border border-border-subtle bg-surface p-1',
        className,
      )}
    >
      {items.map((item) => {
        const isActive = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={item.disabled}
            onClick={() => onValueChange(item.value)}
            className={cn(
              'relative inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary disabled:pointer-events-none disabled:opacity-50',
              isActive
                ? 'text-text-primary'
                : 'text-text-secondary hover:text-text-primary',
              tabClassName,
            )}
          >
            {isActive ? (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_SNAPPY}
                aria-hidden="true"
                className="absolute inset-0 rounded-md bg-elevated shadow-xs"
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {item.label}
              {item.badge}
            </span>
          </button>
        );
      })}
    </div>
  );
}

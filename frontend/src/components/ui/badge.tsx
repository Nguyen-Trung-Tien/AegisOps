import { cn } from '@/lib/utils';
import { type VariantProps, cva } from 'class-variance-authority';
import type * as React from 'react';

const badgeVariants = cva(
  'inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-accent-primary/15 text-accent-primary',
        secondary: 'border-border-subtle bg-elevated text-text-secondary',
        success:
          'border-status-active/30 bg-status-active/15 text-status-active',
        warning:
          'border-status-warning/30 bg-status-warning/15 text-status-warning',
        danger:
          'border-status-danger/30 bg-status-danger/15 text-status-danger',
        outline: 'border-border-strong text-text-primary',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

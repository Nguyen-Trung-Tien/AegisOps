'use client';

import { SPRING_SMOOTH } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { diffLines } from 'diff';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';

interface JsonDiffViewerProps {
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  beforeLabel?: string;
  afterLabel?: string;
  defaultExpanded?: boolean;
}

export function JsonDiffViewer({
  beforeState,
  afterState,
  beforeLabel = 'Before',
  afterLabel = 'After',
  defaultExpanded = true,
}: JsonDiffViewerProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const shouldReduceMotion = useReducedMotion();

  const beforeStr = beforeState ? JSON.stringify(beforeState, null, 2) : '{}';
  const afterStr = afterState ? JSON.stringify(afterState, null, 2) : '{}';
  const parts = diffLines(beforeStr, afterStr);

  const renderedLines = parts.flatMap((part) => {
    const lines = part.value.replace(/\n$/, '').split('\n');
    const prefix = part.added ? '+' : part.removed ? '-' : ' ';
    return lines.map((line) => ({
      prefix,
      line,
      added: Boolean(part.added),
      removed: Boolean(part.removed),
    }));
  });

  return (
    <div className="overflow-hidden rounded-lg border border-border-subtle bg-canvas">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full cursor-pointer items-center justify-between border-b border-border-subtle bg-surface px-3 py-1.5 text-[11px] font-mono text-text-secondary transition-colors hover:text-text-primary"
      >
        <div className="flex items-center gap-3">
          <span className="text-red-400">- {beforeLabel}</span>
          <span className="text-emerald-400">+ {afterLabel}</span>
        </div>
        <motion.span
          animate={
            shouldReduceMotion ? undefined : { rotate: expanded ? 0 : -90 }
          }
          transition={SPRING_SMOOTH}
          className="inline-flex items-center"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            key="diff-body"
            initial={
              shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }
            }
            animate={{ opacity: 1, height: 'auto' }}
            exit={
              shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }
            }
            transition={SPRING_SMOOTH}
            className="overflow-hidden"
          >
            <pre className="max-h-72 overflow-auto p-3 font-mono text-xs leading-relaxed">
              {renderedLines.map((item, offset) => (
                <div
                  key={`${item.prefix}-${offset}-${item.line.slice(0, 24)}`}
                  className={cn(
                    '-mx-2 rounded-sm px-2 whitespace-pre-wrap break-all',
                    item.added && 'bg-emerald-500/15 text-emerald-300',
                    item.removed && 'bg-red-500/15 text-red-300',
                    !item.added && !item.removed && 'text-text-secondary',
                  )}
                >
                  <span className="mr-2 select-none opacity-60">
                    {item.prefix}
                  </span>
                  {item.line}
                </div>
              ))}
            </pre>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

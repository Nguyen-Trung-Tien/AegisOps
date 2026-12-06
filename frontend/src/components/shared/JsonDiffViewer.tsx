'use client';

import { cn } from '@/lib/utils';
import { diffLines } from 'diff';

interface JsonDiffViewerProps {
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  beforeLabel?: string;
  afterLabel?: string;
}

export function JsonDiffViewer({
  beforeState,
  afterState,
  beforeLabel = 'Before',
  afterLabel = 'After',
}: JsonDiffViewerProps) {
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
    <div className="rounded-lg border border-border-subtle bg-canvas overflow-hidden">
      <div className="flex items-center justify-between border-b border-border-subtle bg-surface px-3 py-1.5 text-[11px] font-mono text-text-secondary">
        <span className="text-red-400">- {beforeLabel}</span>
        <span className="text-emerald-400">+ {afterLabel}</span>
      </div>
      <pre className="max-h-72 overflow-auto p-3 font-mono text-xs leading-relaxed">
        {renderedLines.map((item, offset) => (
          <div
            key={`${item.prefix}-${offset}-${item.line.slice(0, 24)}`}
            className={cn(
              'px-2 -mx-2 rounded-sm whitespace-pre-wrap break-all',
              item.added && 'bg-emerald-500/15 text-emerald-300',
              item.removed && 'bg-red-500/15 text-red-300',
              !item.added && !item.removed && 'text-text-secondary',
            )}
          >
            <span className="select-none opacity-60 mr-2">{item.prefix}</span>
            {item.line}
          </div>
        ))}
      </pre>
    </div>
  );
}

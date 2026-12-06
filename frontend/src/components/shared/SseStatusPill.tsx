'use client';

import { StatusPulse } from '@/components/shared/motion';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { Radio } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface SseStatusPillProps {
  connected: boolean;
  collapsed?: boolean;
}

export function SseStatusPill({
  connected,
  collapsed = false,
}: SseStatusPillProps) {
  const t = useTranslations('sse');

  const pill = (
    <div
      className={cn(
        'flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
        connected
          ? 'border-status-active/30 bg-status-active/10 text-status-active'
          : 'border-status-warning/30 bg-status-warning/10 text-status-warning',
        collapsed && 'justify-center px-0',
      )}
    >
      <StatusPulse variant={connected ? 'live' : 'warning'} />
      {!collapsed ? (
        <span className="flex items-center gap-1.5 truncate font-mono text-[11px]">
          <Radio className="h-3 w-3 shrink-0" />
          <span>{connected ? t('live') : t('reconnecting')}</span>
        </span>
      ) : null}
    </div>
  );

  if (collapsed) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>{pill}</TooltipTrigger>
          <TooltipContent side="right">
            <span className="font-mono text-xs">
              {connected ? t('live') : t('reconnecting')}
            </span>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return pill;
}

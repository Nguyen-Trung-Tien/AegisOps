'use client';

import { StatusPulse } from '@/components/shared/motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiClientError } from '@/lib/api/client';
import { SPRING_SMOOTH } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { Clock, Inbox, Shield, ShieldCheck, ZapOff } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  type MyFocusStatus,
  useEndFocusMutation,
  useStartFocusMutation,
} from '../api/firewall-api';

const DURATION_OPTIONS = [30, 60, 120, 180] as const;

interface FocusCardProps {
  workspaceId: string;
  focusStatus: MyFocusStatus | undefined;
}

export function FocusCard({ workspaceId, focusStatus }: FocusCardProps) {
  const t = useTranslations('firewall.focusCard');
  const tErrors = useTranslations('errors');
  const shouldReduceMotion = useReducedMotion();
  const [duration, setDuration] = useState<30 | 60 | 120 | 180>(60);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const startMutation = useStartFocusMutation(workspaceId);
  const endMutation = useEndFocusMutation(workspaceId);

  const isInFlow =
    focusStatus?.status === 'IN_FLOW' && Boolean(focusStatus.session);
  const session = focusStatus?.session;
  const endsAtMs = session?.endsAt ? new Date(session.endsAt).getTime() : 0;

  useEffect(() => {
    if (!isInFlow) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isInFlow]);

  const remainingSec = isInFlow
    ? Math.max(0, Math.floor((endsAtMs - nowMs) / 1000))
    : 0;
  const startsAtMs = session?.startsAt
    ? new Date(session.startsAt).getTime()
    : endsAtMs - duration * 60_000;
  const totalSec = Math.max(1, Math.floor((endsAtMs - startsAtMs) / 1000));
  const remainingRatio = isInFlow
    ? Math.min(1, Math.max(0, remainingSec / totalSec))
    : 0;

  const formattedCountdown = (() => {
    const h = Math.floor(remainingSec / 3600);
    const m = Math.floor((remainingSec % 3600) / 60);
    const s = remainingSec % 60;
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  })();

  const used = session?.usedInterrupts ?? 0;
  const quota = session?.dailyInterruptQuota ?? 2;
  const quotaPercent = quota > 0 ? Math.min(100, (used / quota) * 100) : 0;
  const queuedCount = focusStatus?.queuedDigestCount ?? 0;

  const handleStart = async () => {
    try {
      await startMutation.mutateAsync({ durationMinutes: duration });
    } catch (err) {
      const code =
        err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  const handleEnd = async () => {
    try {
      await endMutation.mutateAsync();
    } catch (err) {
      const code =
        err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  return (
    <section
      className={cn(
        'rounded-xl border p-6 transition-colors',
        isInFlow
          ? 'border-indigo-500/40 bg-indigo-950/20'
          : 'border-border-subtle bg-surface',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {isInFlow ? (
              <Shield className="h-5 w-5 text-indigo-400" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
            )}
            <h2 className="text-lg font-semibold text-text-primary">
              {isInFlow ? t('inFlowTitle') : t('availableTitle')}
            </h2>
          </div>
          {!isInFlow ? (
            <p className="text-sm text-text-secondary">{t('availableDesc')}</p>
          ) : null}
        </div>

        <Badge
          variant={isInFlow ? 'default' : 'success'}
          className={cn(
            'gap-1.5 font-mono',
            isInFlow && 'border-indigo-500/40 bg-indigo-500/20 text-indigo-300',
          )}
        >
          {isInFlow ? <StatusPulse variant="live" /> : null}
          {isInFlow ? 'IN_FLOW' : 'AVAILABLE'}
        </Badge>
      </div>

      {isInFlow ? (
        <div className="mt-6 flex flex-col items-center space-y-5 text-center">
          <div className="relative flex h-44 w-44 items-center justify-center">
            <svg
              className="absolute inset-0 h-full w-full -rotate-90"
              viewBox="0 0 120 120"
              aria-hidden="true"
            >
              <circle
                cx="60"
                cy="60"
                r="54"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                className="text-indigo-950/60"
              />
              <motion.circle
                cx="60"
                cy="60"
                r="54"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
                className="text-indigo-400"
                initial={false}
                animate={{ pathLength: remainingRatio }}
                transition={
                  shouldReduceMotion ? { duration: 0.01 } : SPRING_SMOOTH
                }
              />
            </svg>
            <div className="font-mono text-3xl font-bold tracking-tight text-indigo-300 tabular-nums sm:text-4xl">
              {formattedCountdown}
            </div>
          </div>

          <div className="w-full max-w-md space-y-2">
            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span>{t('quotaLabel')}</span>
              <span className="font-mono tabular-nums">
                {t('quotaUsed', { used, quota })}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
              <motion.div
                className={cn(
                  'h-full w-full origin-left rounded-full transition-colors duration-300',
                  used >= quota ? 'bg-status-danger' : 'bg-indigo-500',
                )}
                initial={false}
                animate={{ scaleX: quotaPercent / 100 }}
                transition={
                  shouldReduceMotion ? { duration: 0.01 } : SPRING_SMOOTH
                }
              />
            </div>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <Badge
              variant="secondary"
              className="gap-1.5 px-3 py-1 font-mono text-xs"
            >
              <Inbox className="h-3.5 w-3.5 text-indigo-400" />
              {t('digestBadge', { count: queuedCount })}
            </Badge>
            <p className="text-xs text-text-muted">{t('digestHiddenHint')}</p>
          </div>

          <Button
            variant="outline"
            onClick={() => void handleEnd()}
            disabled={endMutation.isPending}
            className="gap-2 border-indigo-500/40 hover:bg-indigo-500/15"
          >
            <ZapOff className="h-4 w-4" />
            {t('endButton')}
          </Button>
        </div>
      ) : (
        <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="text-xs font-medium text-text-secondary">
              {t('durationLabel')}
            </span>
            <div className="flex flex-wrap gap-2">
              {DURATION_OPTIONS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDuration(mins)}
                  className={cn(
                    'flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-medium transition-colors',
                    duration === mins
                      ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                      : 'border-border-subtle bg-elevated text-text-secondary hover:text-text-primary',
                  )}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {t('minutes', { count: mins })}
                </button>
              ))}
            </div>
          </div>

          <Button
            onClick={() => void handleStart()}
            disabled={startMutation.isPending}
            className="gap-2"
          >
            <Shield className="h-4 w-4" />
            {t('startButton')}
          </Button>
        </div>
      )}
    </section>
  );
}

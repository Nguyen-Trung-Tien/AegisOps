'use client';

import { StatusPulse } from '@/components/shared/motion';
import { useFreezeWindowsList } from '@/features/change-requests/api/change-requests-api';
import { useJitGrantsList } from '@/features/jit-access/api/jit-access-api';
import { Link } from '@/i18n/routing';
import { SPRING_SMOOTH } from '@/lib/motion';
import { ArrowUpRight, ShieldAlert, Snowflake } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

function formatCountdown(targetIso: string, nowMs: number): string {
  const diffSec = Math.max(
    0,
    Math.floor((new Date(targetIso).getTime() - nowMs) / 1000),
  );
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

interface GlobalWarRoomBannerProps {
  workspaceId: string;
}

export function GlobalWarRoomBanner({ workspaceId }: GlobalWarRoomBannerProps) {
  const t = useTranslations('warRoom');
  const shouldReduceMotion = useReducedMotion();
  const [nowMs, setNowMs] = useState(() => Date.now());

  const { data: activeGrants = [] } = useJitGrantsList(workspaceId, {
    status: 'ACTIVE',
    grantType: 'BREAK_GLASS',
  });
  const { data: freezeWindows = [] } = useFreezeWindowsList(workspaceId);

  const activeBreakGlass = activeGrants[0] ?? null;
  const activeFreeze = useMemo(() => {
    const now = new Date(nowMs);
    return (
      freezeWindows.find(
        (fw) =>
          fw.isActive &&
          new Date(fw.startAt) <= now &&
          new Date(fw.endAt) >= now,
      ) ?? null
    );
  }, [freezeWindows, nowMs]);

  const hasBanner = Boolean(activeBreakGlass || activeFreeze);

  useEffect(() => {
    if (!hasBanner) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasBanner]);

  return (
    <AnimatePresence initial={false}>
      {workspaceId && hasBanner ? (
        <motion.div
          key="war-room-banner"
          initial={shouldReduceMotion ? { opacity: 0 } : { y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { y: -40, opacity: 0 }}
          transition={shouldReduceMotion ? { duration: 0.1 } : SPRING_SMOOTH}
          className="z-20 shrink-0 divide-y divide-border-subtle border-b border-border-subtle"
        >
          {activeBreakGlass ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 bg-status-danger/15 px-4 py-1.5 text-xs text-status-danger"
            >
              <div className="flex min-w-0 items-center gap-2">
                <StatusPulse variant="breakGlass" />
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                <span className="font-semibold uppercase tracking-wider">
                  {t('breakGlassLabel')}
                </span>
                <span className="truncate font-mono text-[11px] text-text-primary">
                  {activeBreakGlass.assetCode} · {activeBreakGlass.userFullName}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-semibold tabular-nums">
                  {formatCountdown(activeBreakGlass.expiresAt, nowMs)}
                </span>
                <Link
                  href="/jit-access"
                  className="inline-flex items-center gap-0.5 font-medium underline underline-offset-2 hover:opacity-80"
                >
                  <span>{t('inspect')}</span>
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          ) : null}

          {activeFreeze ? (
            <output className="flex flex-wrap items-center justify-between gap-2 bg-status-warning/15 px-4 py-1.5 text-xs text-status-warning">
              <div className="flex min-w-0 items-center gap-2">
                <StatusPulse variant="warning" />
                <Snowflake className="h-3.5 w-3.5 shrink-0" />
                <span className="font-semibold uppercase tracking-wider">
                  {t('freezeWindowLabel')}
                </span>
                <span className="truncate text-text-primary">
                  {activeFreeze.name}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-semibold tabular-nums">
                  {formatCountdown(activeFreeze.endAt, nowMs)}
                </span>
                <Link
                  href="/change-requests"
                  className="inline-flex items-center gap-0.5 font-medium underline underline-offset-2 hover:opacity-80"
                >
                  <span>{t('viewCrs')}</span>
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
            </output>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

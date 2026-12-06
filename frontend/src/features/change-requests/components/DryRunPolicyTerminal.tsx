'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useTechDebtsList } from '@/features/tech-debt/api/tech-debt-api';
import { Link } from '@/i18n/routing';
import { useAuth } from '@/lib/auth/auth-context';
import { SPRING_SMOOTH, SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';
import {
  ArrowUpRight,
  Flame,
  Loader2,
  Play,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFreezeWindowsList } from '../api/change-requests-api';

interface DryRunStepResult {
  key: 'ROLLBACK_PLAN' | 'DEBT_CEILING' | 'FREEZE_WINDOW' | 'SOD_CHECK';
  passed: boolean;
  detail: string;
}

interface DryRunPolicyTerminalProps {
  workspaceId: string;
  assetId: string;
  assetCode?: string;
  assetStatus?: string;
  crType: 'STANDARD' | 'NORMAL' | 'EMERGENCY';
  isRefactorOnly: boolean;
  rollbackPlan: string;
  postDeployTestPlan: string;
  scheduledStart: string;
  scheduledEnd: string;
  createdBy?: string;
  mode: 'create' | 'drawer';
  forceFrozenBlocker?: boolean;
}

export function DryRunPolicyTerminal({
  workspaceId,
  assetId,
  assetCode,
  assetStatus,
  crType,
  isRefactorOnly,
  rollbackPlan,
  postDeployTestPlan,
  scheduledStart,
  scheduledEnd,
  createdBy,
  mode,
  forceFrozenBlocker = false,
}: DryRunPolicyTerminalProps) {
  const t = useTranslations('changeRequests.dryRun');
  const { user } = useAuth();
  const shouldReduceMotion = useReducedMotion();

  const { data: freezeWindows = [] } = useFreezeWindowsList(workspaceId);
  const { data: openDebtsData } = useTechDebtsList({
    workspaceId,
    assetId: assetId || undefined,
    status: 'OPEN',
    limit: 5,
  });

  const openDebts = useMemo(
    () => (assetId ? (openDebtsData?.items ?? []) : []),
    [assetId, openDebtsData],
  );

  const [visibleCount, setVisibleCount] = useState<number>(0);
  const [isRunning, setIsRunning] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
    };
  }, []);

  const steps = useMemo<DryRunStepResult[]>(() => {
    const rollbackOk =
      rollbackPlan.trim().length >= 30 &&
      postDeployTestPlan.trim().length >= 30;
    const debtOk =
      assetStatus !== 'FROZEN_FOR_REFACTOR' || isRefactorOnly === true;

    const startMs = scheduledStart ? new Date(scheduledStart).getTime() : 0;
    const endMs = scheduledEnd ? new Date(scheduledEnd).getTime() : 0;
    const overlappingFreeze = freezeWindows.find((fw) => {
      if (!fw.isActive) return false;
      const fwStart = new Date(fw.startAt).getTime();
      const fwEnd = new Date(fw.endAt).getTime();
      return startMs <= fwEnd && endMs >= fwStart;
    });
    const freezeOk = crType === 'EMERGENCY' || !overlappingFreeze;

    const sodOk = mode === 'create' ? true : Boolean(user?.id !== createdBy);

    return [
      {
        key: 'ROLLBACK_PLAN',
        passed: rollbackOk,
        detail: rollbackOk
          ? t('details.rollbackOk')
          : t('details.rollbackFail'),
      },
      {
        key: 'DEBT_CEILING',
        passed: debtOk,
        detail: debtOk
          ? t('details.debtOk')
          : t('details.debtFail', { code: assetCode ?? 'ASSET' }),
      },
      {
        key: 'FREEZE_WINDOW',
        passed: freezeOk,
        detail: freezeOk
          ? t('details.freezeOk')
          : t('details.freezeFail', {
              name: overlappingFreeze?.name ?? 'Freeze Window',
            }),
      },
      {
        key: 'SOD_CHECK',
        passed: sodOk,
        detail:
          mode === 'create'
            ? t('details.sodCreateNote')
            : sodOk
              ? t('details.sodOk')
              : t('details.sodFail'),
      },
    ];
  }, [
    rollbackPlan,
    postDeployTestPlan,
    assetStatus,
    isRefactorOnly,
    assetCode,
    scheduledStart,
    scheduledEnd,
    freezeWindows,
    crType,
    mode,
    user?.id,
    createdBy,
    t,
  ]);

  const handleRun = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
    }
    setHasRun(true);
    if (shouldReduceMotion) {
      setVisibleCount(steps.length);
      setIsRunning(false);
      return;
    }
    setVisibleCount(1);
    setIsRunning(true);
    let count = 1;
    timerRef.current = window.setInterval(() => {
      count += 1;
      setVisibleCount(count);
      if (count >= steps.length) {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setIsRunning(false);
      }
    }, 180);
  };

  const debtGateBlocked =
    forceFrozenBlocker ||
    (hasRun &&
      visibleCount >= 2 &&
      steps[1]?.key === 'DEBT_CEILING' &&
      !steps[1].passed);

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-border-subtle bg-canvas p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-3.5 w-3.5 text-accent-primary" />
            <span className="font-mono text-xs font-semibold text-text-primary">
              {t('title')}
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleRun}
            disabled={isRunning}
            className="h-7 gap-1.5 font-mono text-[11px]"
          >
            <Play className="h-3 w-3" />
            <span>{isRunning ? t('running') : t('runButton')}</span>
          </Button>
        </div>

        {hasRun ? (
          <div className="mt-2.5 space-y-1 rounded-md border border-border-subtle bg-surface/90 p-2.5 font-mono text-[11px]">
            {steps.slice(0, visibleCount).map((step, idx) => {
              const isChecking =
                isRunning && idx === visibleCount - 1 && !shouldReduceMotion;
              return (
                <motion.div
                  key={step.key}
                  initial={
                    shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: -4 }
                  }
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.14 }}
                  className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 leading-relaxed"
                >
                  <span className="text-text-secondary">
                    [{idx + 1}/{steps.length}]
                  </span>
                  {isChecking ? (
                    <span className="inline-flex items-center gap-1 text-accent-primary">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>...</span>
                    </span>
                  ) : (
                    <motion.span
                      initial={
                        shouldReduceMotion ? false : { scale: 0.8, opacity: 0 }
                      }
                      animate={{ scale: 1, opacity: 1 }}
                      transition={SPRING_SNAPPY}
                      className={cn(
                        'font-semibold',
                        step.passed
                          ? 'text-status-active'
                          : 'text-status-danger',
                      )}
                    >
                      {step.passed ? '[PASS]' : '[BLOCK]'}
                    </motion.span>
                  )}
                  <span className="text-text-primary">{step.key}</span>
                  <span className="text-text-secondary">— {step.detail}</span>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <p className="mt-2 font-mono text-[11px] text-text-secondary">
            {t('idleHint')}
          </p>
        )}
      </div>

      {/* Cross-Gate Deep Link: Gate Blocker Card for CR_BLOCKED_ASSET_FROZEN */}
      <AnimatePresence initial={false}>
        {debtGateBlocked ? (
          <motion.div
            key="frozen-gate-blocker"
            role="alert"
            initial={
              shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }
            }
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={SPRING_SMOOTH}
            className="space-y-2.5 rounded-lg border border-status-danger/40 bg-status-danger/10 p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-status-danger" />
                <div>
                  <h4 className="font-mono text-xs font-semibold text-status-danger">
                    {t('blockerCard.title')}
                  </h4>
                  <p className="mt-0.5 text-xs text-text-secondary">
                    {t('blockerCard.description', {
                      code: assetCode ?? 'ASSET',
                    })}
                  </p>
                </div>
              </div>
              <Badge variant="danger" className="font-mono text-[10px]">
                FROZEN
              </Badge>
            </div>

            {openDebts.length > 0 ? (
              <div className="space-y-1.5">
                {openDebts.map((debt) => (
                  <div
                    key={debt.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-text-primary">
                        {debt.title}
                      </p>
                      <p className="font-mono text-[11px] tabular-nums text-status-warning">
                        <Flame className="mr-1 inline h-3 w-3" />
                        {debt.accruedHours}h
                      </p>
                    </div>
                    <Link
                      href={`/tech-debt?assetId=${assetId}&debtId=${debt.id}`}
                      className="shrink-0"
                    >
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-xs"
                      >
                        <span>{t('blockerCard.payoffAction')}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <Link
                href={`/tech-debt?assetId=${assetId}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-status-danger underline underline-offset-2"
              >
                <span>{t('blockerCard.openLedger')}</span>
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

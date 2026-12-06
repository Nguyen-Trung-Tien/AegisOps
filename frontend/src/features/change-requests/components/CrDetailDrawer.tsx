'use client';

import { JsonDiffViewer } from '@/components/shared/JsonDiffViewer';
import { RoleGate } from '@/components/shared/RoleGate';
import { AnimatedTabs } from '@/components/shared/motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { extractApiError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import {
  CheckCircle2,
  ExternalLink,
  History,
  Lock,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Drawer } from 'vaul';
import {
  type ChangeRequestItem,
  useApproveChangeRequest,
  useCrAuditLogs,
  useRejectChangeRequest,
  useSubmitChangeRequest,
  useTransitionChangeRequest,
} from '../api/change-requests-api';
import { DryRunPolicyTerminal } from './DryRunPolicyTerminal';

const PIPELINE_STEPS: Array<ChangeRequestItem['status']> = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'IN_PROGRESS',
  'DEPLOYED',
  'CLOSED',
];

interface CrDetailDrawerProps {
  workspaceId: string;
  cr: ChangeRequestItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CrDetailDrawer({
  workspaceId,
  cr,
  open,
  onOpenChange,
}: CrDetailDrawerProps) {
  const t = useTranslations('changeRequests');
  const tErrors = useTranslations('errors');
  const { user } = useAuth();
  const shouldReduceMotion = useReducedMotion();

  const [activeTab, setActiveTab] = useState<'overview' | 'audit'>('overview');
  const [pirUrl, setPirUrl] = useState('');
  const [frozenBlocker, setFrozenBlocker] = useState(false);

  const submitCr = useSubmitChangeRequest(workspaceId);
  const approveCr = useApproveChangeRequest(workspaceId);
  const rejectCr = useRejectChangeRequest(workspaceId);
  const transitionCr = useTransitionChangeRequest(workspaceId);

  const { data: auditLogs = [], isLoading: auditLoading } = useCrAuditLogs(
    workspaceId,
    open && cr ? cr.id : null,
  );

  if (!cr) return null;

  const isRolledBack = cr.status === 'ROLLED_BACK';
  const isRejected = cr.status === 'REJECTED';
  const currentStepIdx = isRolledBack
    ? 4
    : isRejected
      ? 1
      : PIPELINE_STEPS.indexOf(cr.status);

  const handleAction = async (
    fn: () => Promise<unknown>,
    successMsg: string,
  ) => {
    try {
      await fn();
      toast.success(successMsg);
    } catch (err) {
      const apiErr = extractApiError(err);
      if (apiErr.code === 'CR_BLOCKED_ASSET_FROZEN') {
        setFrozenBlocker(true);
      }
      toast.error(tErrors(apiErr.code));
    }
  };

  const isCreator = user?.id === cr.createdBy;
  const assetFrozenGateFailed = cr.gateEvaluation.gates.some(
    (g) => g.key === 'ASSET_FROZEN' && !g.passed,
  );

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} direction="right">
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs" />
        <Drawer.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-h-[100dvh] sm:max-w-[640px] flex-col border-l border-border-subtle bg-elevated text-text-primary shadow-2xl focus:outline-none"
        >
          <motion.div
            initial={
              shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: 24 }
            }
            animate={{ opacity: 1, x: 0 }}
            transition={
              shouldReduceMotion
                ? { duration: 0.01 }
                : { type: 'spring', stiffness: 380, damping: 32 }
            }
            className="flex h-full flex-col"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-accent-primary">
                    {cr.code}
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {t(`types.${cr.type}`)}
                  </Badge>
                  <Badge
                    variant={
                      cr.status === 'ROLLED_BACK' || cr.status === 'REJECTED'
                        ? 'danger'
                        : cr.status === 'APPROVED' ||
                            cr.status === 'DEPLOYED' ||
                            cr.status === 'CLOSED'
                          ? 'success'
                          : 'warning'
                    }
                  >
                    {t(`statuses.${cr.status}`)}
                  </Badge>
                </div>
                <Drawer.Title className="mt-1.5 truncate text-base font-semibold text-text-primary">
                  {cr.title}
                </Drawer.Title>
                <p className="mt-0.5 text-xs text-text-secondary">
                  <span className="font-mono">{cr.assetCode}</span> —{' '}
                  {cr.assetName}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onOpenChange(false)}
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* State Machine Progress Bar */}
            <div className="border-b border-border-subtle bg-surface/60 px-5 py-3">
              <div className="grid grid-cols-6 gap-1.5">
                {PIPELINE_STEPS.map((step, idx) => {
                  const label =
                    idx === 4 && isRolledBack
                      ? t('statuses.ROLLED_BACK')
                      : idx === 1 && isRejected
                        ? t('statuses.REJECTED')
                        : t(`statuses.${step}`);
                  const isCurrent = idx === currentStepIdx;
                  const isDone = idx < currentStepIdx && !isRejected;
                  const isDanger =
                    (isRolledBack && idx === 4) || (isRejected && idx === 1);

                  return (
                    <div key={step} className="space-y-1">
                      <div
                        className={cn(
                          'h-1.5 w-full rounded-full transition-colors',
                          isDanger
                            ? 'bg-red-500'
                            : isCurrent
                              ? 'bg-accent-primary'
                              : isDone
                                ? 'bg-emerald-500'
                                : 'bg-border-subtle',
                        )}
                      />
                      <p
                        className={cn(
                          'truncate text-[10px] font-medium',
                          isDanger
                            ? 'text-red-400'
                            : isCurrent
                              ? 'text-text-primary'
                              : 'text-text-secondary',
                        )}
                        title={label}
                      >
                        {label}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tabs */}
            <div className="border-b border-border-subtle px-5 py-2">
              <AnimatedTabs
                layoutId="cr-drawer-tabs"
                value={activeTab}
                onValueChange={setActiveTab}
                items={[
                  {
                    value: 'overview',
                    label: (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>{t('drawer.tabs.overview')}</span>
                      </>
                    ),
                  },
                  {
                    value: 'audit',
                    label: (
                      <>
                        <History className="h-3.5 w-3.5" />
                        <span>
                          {t('drawer.tabs.diffAudit')} ({auditLogs.length})
                        </span>
                      </>
                    ),
                  },
                ]}
              />
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {activeTab === 'overview' ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                  {/* Left Column: Details & Plans */}
                  <div className="space-y-4 md:col-span-7">
                    <div className="rounded-lg border border-border-subtle bg-surface p-3 text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-text-secondary">
                          {t('drawer.scheduledWindow')}
                        </span>
                        <span className="font-mono text-text-primary tabular-nums">
                          {format(new Date(cr.scheduledStart), 'MMM d, HH:mm')}{' '}
                          → {format(new Date(cr.scheduledEnd), 'HH:mm')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-text-secondary">
                          {t('drawer.prLink')}
                        </span>
                        <a
                          href={cr.prUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-accent-primary hover:underline"
                        >
                          PR <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                        {t('drawer.rollbackPlan')}
                      </h4>
                      <p className="rounded-lg border border-border-subtle bg-surface p-3 text-xs leading-relaxed text-text-primary whitespace-pre-wrap">
                        {cr.rollbackPlan}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                        {t('drawer.postDeployTestPlan')}
                      </h4>
                      <p className="rounded-lg border border-border-subtle bg-surface p-3 text-xs leading-relaxed text-text-primary whitespace-pre-wrap">
                        {cr.postDeployTestPlan}
                      </p>
                    </div>

                    {isRolledBack ? (
                      <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
                        <Label
                          htmlFor="cr-pir-url"
                          className="text-xs font-semibold text-amber-200"
                        >
                          {t('drawer.pirSectionTitle')}
                        </Label>
                        <Input
                          id="cr-pir-url"
                          value={pirUrl}
                          onChange={(e) => setPirUrl(e.target.value)}
                          placeholder={t('drawer.pirUrlPlaceholder')}
                        />
                      </div>
                    ) : null}
                  </div>

                  {/* Right Column: Automated Policy Gates Box */}
                  <div className="md:col-span-5">
                    <div className="rounded-lg border border-border-subtle bg-surface p-3.5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-text-primary">
                          {t('drawer.gatesTitle')}
                        </h4>
                        <Badge
                          variant={
                            cr.gateEvaluation.allPassed ? 'success' : 'danger'
                          }
                          className="font-mono text-[10px]"
                        >
                          {t('table.passedCount', {
                            passed: cr.gateEvaluation.passedCount,
                            total: cr.gateEvaluation.totalCount,
                          })}
                        </Badge>
                      </div>

                      <div className="space-y-2.5">
                        {cr.gateEvaluation.gates.map((gate) => (
                          <div
                            key={gate.key}
                            className={cn(
                              'flex items-start gap-2 rounded-md border p-2 text-xs',
                              gate.passed
                                ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-200'
                                : 'border-red-500/30 bg-red-500/10 text-red-200',
                            )}
                          >
                            {gate.passed ? (
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                            ) : (
                              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                            )}
                            <span className="leading-snug">
                              {t(`drawer.gates.${gate.key}`)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <DryRunPolicyTerminal
                      workspaceId={workspaceId}
                      assetId={cr.assetId}
                      assetCode={cr.assetCode}
                      assetStatus={
                        assetFrozenGateFailed ? 'FROZEN_FOR_REFACTOR' : 'ACTIVE'
                      }
                      crType={cr.type}
                      isRefactorOnly={cr.isRefactorOnly}
                      rollbackPlan={cr.rollbackPlan}
                      postDeployTestPlan={cr.postDeployTestPlan}
                      scheduledStart={cr.scheduledStart}
                      scheduledEnd={cr.scheduledEnd}
                      createdBy={cr.createdBy}
                      mode="drawer"
                      forceFrozenBlocker={
                        frozenBlocker || assetFrozenGateFailed
                      }
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {auditLoading ? (
                    <div className="space-y-3">
                      {['aud-sk-1', 'aud-sk-2', 'aud-sk-3'].map((k) => (
                        <div
                          key={k}
                          className="space-y-2 rounded-lg border border-border-subtle bg-surface p-3"
                        >
                          <div className="flex items-center justify-between">
                            <Skeleton className="h-4 w-32" />
                            <Skeleton className="h-3 w-24" />
                          </div>
                          <Skeleton className="h-20 w-full" />
                        </div>
                      ))}
                    </div>
                  ) : auditLogs.length === 0 ? (
                    <p className="py-8 text-center text-xs text-text-secondary">
                      {t('drawer.auditEmpty')}
                    </p>
                  ) : (
                    auditLogs.map((log) => (
                      <div key={log.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-accent-primary">
                            {log.action}
                          </span>
                          <span className="font-mono text-[11px] text-text-secondary">
                            {format(new Date(log.createdAt), 'MMM d, HH:mm:ss')}
                          </span>
                        </div>
                        <JsonDiffViewer
                          beforeState={log.beforeState}
                          afterState={log.afterState}
                          beforeLabel={t('drawer.beforeState')}
                          afterLabel={t('drawer.afterState')}
                        />
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle bg-surface px-5 py-3">
              {cr.status === 'DRAFT' ? (
                <Button
                  type="button"
                  disabled={submitCr.isPending}
                  onClick={() =>
                    handleAction(
                      () =>
                        submitCr.mutateAsync({
                          crId: cr.id,
                          version: cr.version,
                        }),
                      t('toast.submitted'),
                    )
                  }
                >
                  {t('actions.submitCr')}
                </Button>
              ) : null}

              {cr.status === 'PENDING_APPROVAL' ? (
                <RoleGate
                  allowedRoles={['ADMIN_SECURITY', 'TECH_LEAD', 'QA_PM']}
                >
                  <Button
                    type="button"
                    variant="outline"
                    disabled={rejectCr.isPending}
                    onClick={() =>
                      handleAction(
                        () =>
                          rejectCr.mutateAsync({
                            crId: cr.id,
                            version: cr.version,
                          }),
                        t('toast.rejected'),
                      )
                    }
                  >
                    {t('actions.rejectCr')}
                  </Button>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex">
                          <Button
                            type="button"
                            disabled={
                              isCreator ||
                              approveCr.isPending ||
                              !cr.gateEvaluation.allPassed
                            }
                            onClick={() =>
                              handleAction(
                                () =>
                                  approveCr.mutateAsync({
                                    crId: cr.id,
                                    version: cr.version,
                                  }),
                                t('toast.approved'),
                              )
                            }
                          >
                            {isCreator ? (
                              <motion.span
                                className="inline-flex items-center"
                                whileHover={{ rotate: [0, -10, 10, -5, 0] }}
                                transition={{ duration: 0.35 }}
                              >
                                <Lock className="mr-1.5 h-3.5 w-3.5" />
                                {t('actions.lockedBySod')}
                              </motion.span>
                            ) : (
                              t('actions.approveCr')
                            )}
                          </Button>
                        </span>
                      </TooltipTrigger>
                      {isCreator ? (
                        <TooltipContent className="max-w-xs">
                          <div className="flex items-start gap-1.5 text-xs">
                            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-warning" />
                            <span>{t('drawer.sodTooltip')}</span>
                          </div>
                        </TooltipContent>
                      ) : null}
                    </Tooltip>
                  </TooltipProvider>
                </RoleGate>
              ) : null}

              {cr.status === 'APPROVED' ? (
                <Button
                  type="button"
                  disabled={transitionCr.isPending}
                  onClick={() =>
                    handleAction(
                      () =>
                        transitionCr.mutateAsync({
                          crId: cr.id,
                          targetStatus: 'IN_PROGRESS',
                          version: cr.version,
                        }),
                      t('toast.transitioned'),
                    )
                  }
                >
                  {t('actions.startExecution')}
                </Button>
              ) : null}

              {cr.status === 'IN_PROGRESS' ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={transitionCr.isPending}
                    onClick={() =>
                      handleAction(
                        () =>
                          transitionCr.mutateAsync({
                            crId: cr.id,
                            targetStatus: 'ROLLED_BACK',
                            version: cr.version,
                          }),
                        t('toast.transitioned'),
                      )
                    }
                  >
                    {t('actions.triggerRollback')}
                  </Button>
                  <Button
                    type="button"
                    disabled={transitionCr.isPending}
                    onClick={() =>
                      handleAction(
                        () =>
                          transitionCr.mutateAsync({
                            crId: cr.id,
                            targetStatus: 'DEPLOYED',
                            version: cr.version,
                          }),
                        t('toast.transitioned'),
                      )
                    }
                  >
                    {t('actions.markDeployed')}
                  </Button>
                </>
              ) : null}

              {cr.status === 'DEPLOYED' ? (
                <Button
                  type="button"
                  disabled={transitionCr.isPending}
                  onClick={() =>
                    handleAction(
                      () =>
                        transitionCr.mutateAsync({
                          crId: cr.id,
                          targetStatus: 'CLOSED',
                          version: cr.version,
                        }),
                      t('toast.transitioned'),
                    )
                  }
                >
                  {t('actions.closeCr')}
                </Button>
              ) : null}

              {isRolledBack ? (
                <Button
                  type="button"
                  disabled={transitionCr.isPending || !pirUrl.trim()}
                  onClick={() =>
                    handleAction(
                      () =>
                        transitionCr.mutateAsync({
                          crId: cr.id,
                          targetStatus: 'CLOSED',
                          version: cr.version,
                          pirReportUrl: pirUrl.trim(),
                        }),
                      t('toast.transitioned'),
                    )
                  }
                >
                  {t('actions.closeCr')}
                </Button>
              ) : null}
            </div>
          </motion.div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

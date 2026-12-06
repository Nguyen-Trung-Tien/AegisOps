'use client';

import { ErrorState } from '@/components/shared/ErrorState';
import { JsonDiffViewer } from '@/components/shared/JsonDiffViewer';
import { AnimatedTabs } from '@/components/shared/motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useJitGrantsList } from '@/features/jit-access/api/jit-access-api';
import { Link } from '@/i18n/routing';
import { ApiClientError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  useApproveChangeRequest,
  useChangeRequestDetail,
  useCrAuditLogs,
  useFreezeWindowsList,
  useRejectChangeRequest,
  useSubmitChangeRequest,
  useTransitionChangeRequest,
} from '../api/change-requests-api';

const TABS = ['details', 'audit'] as const;
const CR_STEPS = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'IN_PROGRESS',
  'DEPLOYED',
  'CLOSED',
] as const;

function formatCountdown(expiresAtIso: string, nowMs: number): string {
  const diffSec = Math.max(
    0,
    Math.floor((new Date(expiresAtIso).getTime() - nowMs) / 1000),
  );
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function CrExecutionConsoleClient({ crId }: { crId: string }) {
  const t = useTranslations('changeRequests');
  const tErrors = useTranslations('errors');
  const { user, activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const [tab, setTab] = useQueryState(
    'tab',
    parseAsStringLiteral(TABS).withDefault('details'),
  );
  const [pirUrl, setPirUrl] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const detailQuery = useChangeRequestDetail(workspaceId, crId);
  const auditQuery = useCrAuditLogs(workspaceId, crId);
  const freezeWindowsQuery = useFreezeWindowsList(workspaceId);
  const jitQuery = useJitGrantsList(workspaceId, { status: 'ACTIVE' });

  const submitMutation = useSubmitChangeRequest(workspaceId);
  const approveMutation = useApproveChangeRequest(workspaceId);
  const rejectMutation = useRejectChangeRequest(workspaceId);
  const transitionMutation = useTransitionChangeRequest(workspaceId);

  const cr = detailQuery.data;

  const linkedJit = useMemo(
    () => (jitQuery.data ?? []).find((g) => g.crId === crId) ?? null,
    [jitQuery.data, crId],
  );

  const gateChecks = useMemo(() => {
    if (!cr) return [];
    const rollbackOk =
      cr.rollbackPlan.trim().length >= 30 &&
      cr.postDeployTestPlan.trim().length >= 30;
    const startMs = new Date(cr.scheduledStart).getTime();
    const endMs = new Date(cr.scheduledEnd).getTime();
    const freezeOverlap = (freezeWindowsQuery.data ?? []).some(
      (fw) =>
        fw.isActive &&
        startMs <= new Date(fw.endAt).getTime() &&
        endMs >= new Date(fw.startAt).getTime(),
    );
    const freezeOk = cr.type === 'EMERGENCY' || !freezeOverlap;
    const sodOk = cr.createdBy !== user?.id;
    const pirOk =
      cr.status !== 'ROLLED_BACK' || Boolean(cr.pirReportUrl || pirUrl);

    return [
      { key: 'ROLLBACK_PLAN', passed: rollbackOk },
      { key: 'FREEZE_WINDOW', passed: freezeOk },
      { key: 'SOD_APPROVAL', passed: sodOk },
      { key: 'PIR_GATE', passed: pirOk },
    ];
  }, [cr, freezeWindowsQuery.data, user?.id, pirUrl]);

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (detailQuery.isError || !cr) {
    return (
      <ErrorState
        error={detailQuery.error ?? new Error('Change request not found')}
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  const isLeadOrAdmin =
    activeWorkspace?.role === 'ADMIN_SECURITY' ||
    activeWorkspace?.role === 'TECH_LEAD';
  const lockedBySoD = cr.createdBy === user?.id;
  const activeStepIdx = CR_STEPS.indexOf(
    cr.status as (typeof CR_STEPS)[number],
  );

  const handleError = (err: unknown) => {
    const code =
      err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
    toast.error(tErrors.has(code) ? tErrors(code) : code);
  };

  return (
    <div className="space-y-6">
      {/* Header + State Machine Progress + Action Buttons */}
      <Card className="border-border-subtle bg-surface">
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="space-y-1.5">
              <Link
                href="/change-requests"
                className="inline-flex items-center gap-1.5 text-xs text-text-secondary hover:text-text-primary"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t('wizard.backToList')}</span>
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-elevated px-2 py-0.5 font-mono text-xs font-semibold text-accent-primary">
                  {cr.code}
                </span>
                <Badge variant={cr.type === 'EMERGENCY' ? 'danger' : 'outline'}>
                  {cr.type}
                </Badge>
                <Badge variant="secondary" className="font-mono text-xs">
                  {cr.status}
                </Badge>
              </div>
              <h1 className="text-xl font-semibold tracking-tight">
                {cr.title}
              </h1>
            </div>

            {/* Action Cluster */}
            <div className="flex flex-wrap items-center gap-2">
              {cr.status === 'DRAFT' ? (
                <Button
                  size="sm"
                  disabled={submitMutation.isPending}
                  onClick={() =>
                    submitMutation.mutate(
                      { crId: cr.id, version: cr.version },
                      {
                        onSuccess: () => toast.success(t('actions.submitted')),
                        onError: handleError,
                      },
                    )
                  }
                >
                  <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{t('actions.submit')}</span>
                </Button>
              ) : null}

              {cr.status === 'PENDING_APPROVAL' && isLeadOrAdmin ? (
                <>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span>
                          <Button
                            size="sm"
                            disabled={lockedBySoD || approveMutation.isPending}
                            onClick={() =>
                              approveMutation.mutate(
                                { crId: cr.id, version: cr.version },
                                {
                                  onSuccess: () =>
                                    toast.success(t('actions.approved')),
                                  onError: handleError,
                                },
                              )
                            }
                          >
                            {lockedBySoD ? (
                              <motion.span
                                className="inline-flex items-center"
                                whileHover={{ rotate: [0, -10, 10, -5, 0] }}
                                transition={{ duration: 0.35 }}
                              >
                                <Lock
                                  className="h-3.5 w-3.5"
                                  strokeWidth={1.75}
                                />
                              </motion.span>
                            ) : (
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                              />
                            )}
                            <span>
                              {lockedBySoD
                                ? t('actions.lockedBySod')
                                : t('actions.approve')}
                            </span>
                          </Button>
                        </span>
                      </TooltipTrigger>
                      {lockedBySoD ? (
                        <TooltipContent>
                          {tErrors('SOD_SELF_APPROVAL_FORBIDDEN')}
                        </TooltipContent>
                      ) : null}
                    </Tooltip>
                  </TooltipProvider>

                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={rejectMutation.isPending}
                    onClick={() =>
                      rejectMutation.mutate(
                        { crId: cr.id, version: cr.version },
                        {
                          onSuccess: () => toast.success(t('actions.rejected')),
                          onError: handleError,
                        },
                      )
                    }
                  >
                    <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{t('actions.reject')}</span>
                  </Button>
                </>
              ) : null}

              {cr.status === 'APPROVED' ? (
                <Button
                  size="sm"
                  disabled={transitionMutation.isPending}
                  onClick={() =>
                    transitionMutation.mutate(
                      {
                        crId: cr.id,
                        targetStatus: 'IN_PROGRESS',
                        version: cr.version,
                      },
                      { onError: handleError },
                    )
                  }
                >
                  <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{t('actions.startDeploy')}</span>
                </Button>
              ) : null}

              {cr.status === 'IN_PROGRESS' ? (
                <>
                  <Button
                    size="sm"
                    disabled={transitionMutation.isPending}
                    onClick={() =>
                      transitionMutation.mutate(
                        {
                          crId: cr.id,
                          targetStatus: 'DEPLOYED',
                          version: cr.version,
                        },
                        { onError: handleError },
                      )
                    }
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{t('actions.markDeployed')}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={transitionMutation.isPending}
                    onClick={() =>
                      transitionMutation.mutate(
                        {
                          crId: cr.id,
                          targetStatus: 'ROLLED_BACK',
                          version: cr.version,
                        },
                        { onError: handleError },
                      )
                    }
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{t('actions.triggerRollback')}</span>
                  </Button>
                </>
              ) : null}

              {cr.status === 'DEPLOYED' || cr.status === 'ROLLED_BACK' ? (
                <Button
                  size="sm"
                  disabled={
                    transitionMutation.isPending ||
                    (cr.status === 'ROLLED_BACK' &&
                      !pirUrl.trim() &&
                      !cr.pirReportUrl)
                  }
                  onClick={() =>
                    transitionMutation.mutate(
                      {
                        crId: cr.id,
                        targetStatus: 'CLOSED',
                        version: cr.version,
                        pirReportUrl:
                          pirUrl.trim() || cr.pirReportUrl || undefined,
                      },
                      { onError: handleError },
                    )
                  }
                >
                  <span>{t('actions.close')}</span>
                </Button>
              ) : null}
            </div>
          </div>

          {/* State Machine Progress Bar */}
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {CR_STEPS.map((step, idx) => (
              <div
                key={step}
                className={cn(
                  'rounded border px-2 py-1 text-center font-mono text-[10px]',
                  idx <= activeStepIdx
                    ? 'border-accent-primary/40 bg-accent-primary/15 text-accent-primary'
                    : 'border-border-subtle bg-elevated text-text-secondary',
                )}
              >
                {step}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 2-Column Console */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 8 Cols */}
        <div className="min-w-0 space-y-4 lg:col-span-8">
          {cr.status === 'ROLLED_BACK' ? (
            <Card className="border-red-500/30 bg-red-500/10">
              <CardContent className="space-y-3 pt-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-red-400">
                  <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
                  <span>{t('console.pirRequiredTitle')}</span>
                </div>
                <p className="text-xs text-text-secondary">
                  {t('console.pirRequiredDesc')}
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="flex-1 space-y-1">
                    <Label htmlFor="pir-url" className="text-xs">
                      {t('console.pirUrlLabel')}
                    </Label>
                    <Input
                      id="pir-url"
                      placeholder="https://pir.aegisops.local/incidents/1"
                      value={pirUrl || cr.pirReportUrl || ''}
                      onChange={(e) => setPirUrl(e.target.value)}
                    />
                  </div>
                  <Link href="/incidents" className="self-end">
                    <Button size="sm" variant="outline">
                      {t('console.openIncidents')}
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <AnimatedTabs
            layoutId="cr-console-tabs"
            value={tab}
            onValueChange={(next) => void setTab(next)}
            items={TABS.map((item) => ({
              value: item,
              label: t(`console.tabs.${item}`),
            }))}
          />

          {tab === 'details' ? (
            <Card className="border-border-subtle bg-surface">
              <CardContent className="space-y-4 pt-5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                  <span className="shrink-0 text-text-secondary">
                    {t('fields.prUrl')}
                  </span>
                  <a
                    href={cr.prUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-w-0 max-w-full items-center gap-1 font-mono text-xs text-accent-primary hover:underline"
                  >
                    <span className="truncate">{cr.prUrl}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </div>
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase text-text-secondary">
                    {t('fields.rollbackPlan')}
                  </p>
                  <p className="rounded-lg border border-border-subtle bg-elevated p-3 text-xs leading-relaxed">
                    {cr.rollbackPlan}
                  </p>
                </div>
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase text-text-secondary">
                    {t('fields.postDeployTestPlan')}
                  </p>
                  <p className="rounded-lg border border-border-subtle bg-elevated p-3 text-xs leading-relaxed">
                    {cr.postDeployTestPlan}
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {(auditQuery.data ?? []).map((log) => (
                <Card key={log.id} className="border-border-subtle bg-surface">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center justify-between text-xs">
                      <Badge variant="outline">{log.action}</Badge>
                      <span className="font-mono text-text-secondary tabular-nums">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <JsonDiffViewer
                      beforeState={log.beforeState}
                      afterState={log.afterState}
                    />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* Right 4 Cols: 4 Automated Policy Gates + Linked JIT */}
        <div className="min-w-0 space-y-4 lg:col-span-4">
          <Card className="border-border-subtle bg-surface">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <ShieldCheck
                  className="h-4 w-4 text-accent-primary"
                  strokeWidth={1.75}
                />
                <span>{t('console.policyGates')}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {gateChecks.map((gate) => (
                <div
                  key={gate.key}
                  className={cn(
                    'flex items-center justify-between rounded-lg border px-3 py-2 text-xs',
                    gate.passed
                      ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-400'
                      : 'border-red-500/20 bg-red-500/10 text-red-400',
                  )}
                >
                  <span className="font-mono">{gate.key}</span>
                  <span>{gate.passed ? 'PASS' : 'BLOCK'}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-border-subtle bg-surface">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <KeyRound
                  className="h-4 w-4 text-status-warning"
                  strokeWidth={1.75}
                />
                <span>{t('console.linkedJit')}</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {linkedJit ? (
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-text-secondary">
                      {linkedJit.assetCode}
                    </span>
                    <Badge variant="success">ACTIVE</Badge>
                  </div>
                  <p className="font-mono text-lg font-semibold text-emerald-400 tabular-nums">
                    {formatCountdown(linkedJit.expiresAt, nowMs)}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-text-secondary">
                  {t('console.noLinkedJit')}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

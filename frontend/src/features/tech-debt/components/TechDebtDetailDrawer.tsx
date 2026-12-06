'use client';

import { RoleGate } from '@/components/shared/RoleGate';
import { StaggerItem, StaggerList } from '@/components/shared/motion';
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
import { useAuth } from '@/lib/auth/auth-context';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  GitPullRequest,
  History,
  Lock,
  ShieldAlert,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Drawer } from 'vaul';
import {
  type TechDebtItem,
  useApprovePayoff,
  useInterestLogs,
  useSubmitPayoffPr,
  useWaiveTechDebt,
} from '../api/tech-debt-api';

interface TechDebtDetailDrawerProps {
  workspaceId: string;
  entry: TechDebtItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TechDebtDetailDrawer({
  workspaceId,
  entry,
  open,
  onOpenChange,
}: TechDebtDetailDrawerProps) {
  const t = useTranslations('techDebt');
  const tErrors = useTranslations('errors');
  const { user } = useAuth();

  const [refactorPrInput, setRefactorPrInput] = useState('');
  const [showPrForm, setShowPrForm] = useState(false);

  const logsQuery = useInterestLogs(workspaceId, entry?.id);
  const submitPrMutation = useSubmitPayoffPr(workspaceId);
  const approveMutation = useApprovePayoff(workspaceId);
  const waiveMutation = useWaiveTechDebt(workspaceId);

  if (!entry) return null;

  const isCreator = user?.id === entry.createdBy;
  const isTerminal = entry.status === 'PAID' || entry.status === 'WAIVED';
  const hasRefactorPr = Boolean(entry.refactorPrUrl);
  const canApprove = !isCreator && hasRefactorPr && !isTerminal;

  const handleSubmitPr = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await submitPrMutation.mutateAsync({
        debtId: entry.id,
        body: {
          refactorPrUrl: refactorPrInput.trim(),
          version: entry.version,
        },
      });
      toast.success(t('toasts.payoffSubmitted'));
      setShowPrForm(false);
      setRefactorPrInput('');
      onOpenChange(false);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  const handleApprovePayoff = async () => {
    try {
      await approveMutation.mutateAsync({
        debtId: entry.id,
        body: {
          refactorPrUrl: entry.refactorPrUrl ?? undefined,
          version: entry.version,
        },
      });
      toast.success(t('toasts.payoffApproved'));
      onOpenChange(false);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  const handleWaive = async () => {
    try {
      await waiveMutation.mutateAsync({
        debtId: entry.id,
        body: {
          reason: 'Waived via Tech Debt Ledger Drawer',
          version: entry.version,
        },
      });
      toast.success(t('toasts.waived'));
      onOpenChange(false);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} direction="right">
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs" />
        <Drawer.Content className="fixed top-0 right-0 z-50 flex h-dvh max-h-[100dvh] w-full flex-col border-l border-border-subtle bg-elevated shadow-2xl sm:max-w-[520px]">
          <div className="shrink-0 border-b border-border-subtle p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono text-xs">
                    {entry.assetCode}
                  </Badge>
                  <Badge
                    variant={
                      entry.status === 'PAID'
                        ? 'success'
                        : entry.status === 'PAYING_OFF'
                          ? 'warning'
                          : entry.status === 'OPEN'
                            ? 'danger'
                            : 'secondary'
                    }
                  >
                    {t(`status.${entry.status}`)}
                  </Badge>
                </div>
                <Drawer.Title className="text-base font-semibold text-text-primary">
                  {entry.title}
                </Drawer.Title>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onOpenChange(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {!isTerminal ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <RoleGate
                  allowedRoles={['ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER']}
                >
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRefactorPrInput(entry.refactorPrUrl ?? '');
                      setShowPrForm((v) => !v);
                    }}
                  >
                    <GitPullRequest className="mr-1.5 h-3.5 w-3.5" />
                    {t('actions.submitPayoffPr')}
                  </Button>
                </RoleGate>

                <RoleGate allowedRoles={['ADMIN_SECURITY', 'TECH_LEAD']}>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex">
                          <Button
                            size="sm"
                            disabled={!canApprove || approveMutation.isPending}
                            onClick={handleApprovePayoff}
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
                              <>
                                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                                {t('actions.approvePayoff')}
                              </>
                            )}
                          </Button>
                        </span>
                      </TooltipTrigger>
                      {!canApprove ? (
                        <TooltipContent className="max-w-xs">
                          <div className="flex items-start gap-1.5 text-xs">
                            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-warning" />
                            <span>
                              {isCreator
                                ? t('drawer.sodTooltip')
                                : t('drawer.missingPrTooltip')}
                            </span>
                          </div>
                        </TooltipContent>
                      ) : null}
                    </Tooltip>
                  </TooltipProvider>

                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={waiveMutation.isPending}
                    onClick={handleWaive}
                  >
                    {t('actions.waiveDebt')}
                  </Button>
                </RoleGate>
              </div>
            ) : null}

            {showPrForm && !isTerminal ? (
              <form
                onSubmit={handleSubmitPr}
                className="mt-3 space-y-2 rounded-lg border border-border-subtle bg-surface p-3"
              >
                <Label htmlFor="refactor-pr-url" className="text-xs">
                  {t('drawer.submitPrLabel')}
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="refactor-pr-url"
                    type="url"
                    required
                    value={refactorPrInput}
                    onChange={(e) => setRefactorPrInput(e.target.value)}
                    placeholder={t('drawer.submitPrPlaceholder')}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={submitPrMutation.isPending}
                  >
                    {t('actions.submitPayoffPr')}
                  </Button>
                </div>
              </form>
            ) : null}
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto p-5">
            <div className="space-y-3 rounded-lg border border-border-subtle bg-surface p-4 text-sm">
              <p className="text-text-secondary">{entry.description}</p>
              <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                <div>
                  <span className="text-text-secondary">
                    {t('drawer.createdBy')}:{' '}
                  </span>
                  <span className="font-medium text-text-primary">
                    {entry.createdByName}
                  </span>
                </div>
                <div>
                  <span className="text-text-secondary">
                    {t('table.accrued')}:{' '}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-text-primary">
                    {entry.accruedHours}h
                  </span>
                </div>
                <div>
                  <span className="text-text-secondary">
                    {t('drawer.originPr')}:{' '}
                  </span>
                  <a
                    href={entry.prUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-accent-primary hover:underline"
                  >
                    PR <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div>
                  <span className="text-text-secondary">
                    {t('drawer.refactorPr')}:{' '}
                  </span>
                  {entry.refactorPrUrl ? (
                    <a
                      href={entry.refactorPrUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-accent-primary hover:underline"
                    >
                      PR <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="text-text-secondary">
                      {t('drawer.notSubmitted')}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <History className="h-4 w-4 text-accent-primary" />
                {t('drawer.interestHistoryTitle')}
              </h3>

              {logsQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : !logsQuery.data || logsQuery.data.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-subtle p-4 text-center text-xs text-text-secondary">
                  {t('drawer.noInterestLogs')}
                </div>
              ) : (
                <StaggerList
                  staggerDelay={0.03}
                  className="relative space-y-3 pl-5 before:absolute before:top-2 before:bottom-2 before:left-2 before:w-px before:bg-border-subtle"
                >
                  {logsQuery.data.map((log, index) => (
                    <StaggerItem
                      key={log.id}
                      index={index}
                      className="relative rounded-lg border border-border-subtle bg-surface p-3"
                    >
                      <span className="absolute top-4 -left-[17px] h-2.5 w-2.5 rounded-full border-2 border-accent-primary bg-elevated" />
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-text-primary">
                          {t('drawer.weekLabel', { week: log.weekIndex })}
                        </span>
                        <span className="font-mono text-text-secondary">
                          {new Date(log.calculatedAt)
                            .toISOString()
                            .slice(0, 10)}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                        <span className="text-text-secondary">
                          {log.previousHours}h
                        </span>
                        <ArrowRight className="h-3 w-3 text-text-secondary" />
                        <span className="text-status-warning">
                          +{log.interestAdded}h
                        </span>
                        <ArrowRight className="h-3 w-3 text-text-secondary" />
                        <span className="font-bold text-text-primary">
                          {log.newTotalHours}h
                        </span>
                      </div>
                    </StaggerItem>
                  ))}
                </StaggerList>
              )}
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

'use client';

import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { RoleGate } from '@/components/shared/RoleGate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiClientError } from '@/lib/api/client';
import { useWorkspaceEvents } from '@/lib/api/use-workspace-events';
import { useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import {
  CheckCircle2,
  Clock,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { parseAsStringEnum, useQueryState } from 'nuqs';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  type JitGrantItem,
  useJitGrantsList,
  usePostHocReviewMutation,
  useRevokeJitGrantMutation,
} from '../api/jit-access-api';
import { BreakGlassBanner } from './BreakGlassBanner';
import { BreakGlassModal } from './BreakGlassModal';
import { LiveCountdownBar } from './LiveCountdownBar';

type JitTab = 'active' | 'scheduled' | 'pending_review' | 'history';

export function JitAccessPageClient() {
  const t = useTranslations('jitAccess');
  const tErrors = useTranslations('errors');
  const { user, activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const [tab, setTab] = useQueryState(
    'tab',
    parseAsStringEnum<JitTab>([
      'active',
      'scheduled',
      'pending_review',
      'history',
    ]).withDefault('active'),
  );
  const [breakGlassOpen, setBreakGlassOpen] = useState(false);

  useWorkspaceEvents(workspaceId);

  const {
    data: grants = [],
    isLoading,
    error,
    refetch,
  } = useJitGrantsList(workspaceId);

  const revokeMutation = useRevokeJitGrantMutation(workspaceId, (err) => {
    const code =
      err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
    toast.error(tErrors(code));
  });
  const reviewMutation = usePostHocReviewMutation(workspaceId);

  const activeBreakGlassGrants = useMemo(
    () =>
      grants.filter(
        (g) => g.grantType === 'BREAK_GLASS' && g.status === 'ACTIVE',
      ),
    [grants],
  );

  const filteredGrants = useMemo(() => {
    switch (tab) {
      case 'active':
        return grants.filter((g) => g.status === 'ACTIVE');
      case 'scheduled':
        return grants.filter((g) => g.status === 'SCHEDULED');
      case 'pending_review':
        return grants.filter(
          (g) => g.grantType === 'BREAK_GLASS' && g.postHocReviewedBy === null,
        );
      case 'history':
        return grants.filter(
          (g) => g.status === 'REVOKED' || g.status === 'EXPIRED',
        );
    }
  }, [grants, tab]);

  const handleRevoke = async (grantId: string) => {
    await revokeMutation.mutateAsync(grantId);
    toast.success(t('toast.revoked'));
  };

  const handleReview = async (grantId: string) => {
    try {
      await reviewMutation.mutateAsync(grantId);
      toast.success(t('toast.reviewed'));
    } catch (err) {
      const code =
        err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  const canRevoke = (grant: JitGrantItem) => {
    if (grant.status !== 'ACTIVE' && grant.status !== 'SCHEDULED') {
      return false;
    }
    const isPrivileged =
      activeWorkspace?.role === 'ADMIN_SECURITY' ||
      activeWorkspace?.role === 'TECH_LEAD';
    return grant.userId === user?.id || isPrivileged;
  };

  const tabs: Array<{ key: JitTab; label: string; count: number }> = [
    {
      key: 'active',
      label: t('tabs.active'),
      count: grants.filter((g) => g.status === 'ACTIVE').length,
    },
    {
      key: 'scheduled',
      label: t('tabs.scheduled'),
      count: grants.filter((g) => g.status === 'SCHEDULED').length,
    },
    {
      key: 'pending_review',
      label: t('tabs.pendingReview'),
      count: grants.filter(
        (g) => g.grantType === 'BREAK_GLASS' && g.postHocReviewedBy === null,
      ).length,
    },
    {
      key: 'history',
      label: t('tabs.history'),
      count: grants.filter(
        (g) => g.status === 'REVOKED' || g.status === 'EXPIRED',
      ).length,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">
            {t('title')}
          </h1>
          <p className="mt-1 text-sm text-text-secondary">{t('subtitle')}</p>
        </div>

        <RoleGate allowedRoles={['ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER']}>
          <Button
            type="button"
            variant="destructive"
            className="gap-2 bg-red-600 text-white hover:bg-red-700"
            onClick={() => setBreakGlassOpen(true)}
          >
            <ShieldAlert className="h-4 w-4" />
            {t('actions.activateBreakGlass')}
          </Button>
        </RoleGate>
      </div>

      <BreakGlassBanner activeBreakGlassGrants={activeBreakGlassGrants} />

      <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle pb-3">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => void setTab(item.key)}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
              tab === item.key
                ? 'bg-accent-primary/15 text-accent-primary'
                : 'text-text-secondary hover:bg-elevated hover:text-text-primary',
            )}
          >
            <span>{item.label}</span>
            <span className="rounded-full bg-elevated px-2 py-0.5 font-mono text-xs tabular-nums text-text-secondary">
              {item.count}
            </span>
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-40 animate-pulse rounded-xl border border-border-subtle bg-surface"
            />
          ))}
        </div>
      ) : filteredGrants.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title={
            tab === 'active'
              ? t('empty.active')
              : tab === 'scheduled'
                ? t('empty.scheduled')
                : tab === 'pending_review'
                  ? t('empty.pendingReview')
                  : t('empty.history')
          }
          description={t('subtitle')}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredGrants.map((grant) => {
            const isSelfBreakGlass = grant.userId === user?.id;
            const isOverdue =
              grant.grantType === 'BREAK_GLASS' &&
              grant.postHocReviewedBy === null &&
              grant.postHocReviewDueAt !== null &&
              new Date(grant.postHocReviewDueAt).getTime() < Date.now();

            return (
              <div
                key={grant.id}
                className={cn(
                  'flex flex-col justify-between gap-4 rounded-xl border bg-surface p-4',
                  grant.grantType === 'BREAK_GLASS' && grant.status === 'ACTIVE'
                    ? 'border-red-500/30'
                    : 'border-border-subtle',
                )}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          grant.grantType === 'BREAK_GLASS'
                            ? 'danger'
                            : 'secondary'
                        }
                      >
                        {t(`grant.type.${grant.grantType}`)}
                      </Badge>
                      <Badge variant="outline" className="font-mono text-xs">
                        {grant.scope}
                      </Badge>
                      <Badge
                        variant={
                          grant.status === 'ACTIVE'
                            ? 'default'
                            : grant.status === 'REVOKED'
                              ? 'danger'
                              : 'secondary'
                        }
                      >
                        {t(`grant.status.${grant.status}`)}
                      </Badge>
                    </div>
                    <code className="font-mono text-xs text-text-secondary">
                      {grant.assetCode}
                    </code>
                  </div>

                  <div>
                    <p className="text-sm font-medium text-text-primary">
                      {grant.userFullName}{' '}
                      <span className="text-xs text-text-secondary">
                        ({grant.userEmail})
                      </span>
                    </p>
                    <p className="text-xs text-text-secondary">
                      {grant.assetName}
                      {grant.crCode
                        ? ` · ${t('grant.linkedCr')}: ${grant.crCode}`
                        : ''}
                    </p>
                  </div>

                  {grant.breakGlassReason ? (
                    <div className="rounded-lg bg-elevated px-3 py-2 text-xs text-text-secondary">
                      <span className="font-medium text-text-primary">
                        {t('grant.reason')}:{' '}
                      </span>
                      {grant.breakGlassReason}
                    </div>
                  ) : null}

                  {grant.status === 'ACTIVE' ? (
                    <LiveCountdownBar
                      startsAtIso={grant.startsAt}
                      expiresAtIso={grant.expiresAt}
                      label={t('grant.expiresIn')}
                    />
                  ) : null}

                  {grant.status === 'SCHEDULED' ? (
                    <div className="flex items-center gap-2 text-xs text-text-secondary">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{t('grant.startsIn')}:</span>
                      <LiveCountdownBar
                        startsAtIso={grant.createdAt}
                        expiresAtIso={grant.startsAt}
                        compact
                      />
                    </div>
                  ) : null}

                  {grant.grantType === 'BREAK_GLASS' &&
                  grant.postHocReviewedBy === null &&
                  grant.postHocReviewDueAt ? (
                    isOverdue ? (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-red-400">
                        <XCircle className="h-3.5 w-3.5" />
                        <span>{t('grant.reviewOverdue')}</span>
                      </div>
                    ) : (
                      <LiveCountdownBar
                        startsAtIso={grant.startsAt}
                        expiresAtIso={grant.postHocReviewDueAt}
                        label={t('grant.reviewDueIn')}
                      />
                    )
                  ) : null}

                  {grant.grantType === 'BREAK_GLASS' &&
                  grant.postHocReviewedBy !== null ? (
                    <div className="flex items-center gap-1.5 text-xs text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{t('grant.reviewed')}</span>
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle pt-3">
                  {canRevoke(grant) ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-red-500/30 text-red-400 hover:bg-red-500/10"
                      onClick={() => void handleRevoke(grant.id)}
                    >
                      {t('actions.revokeNow')}
                    </Button>
                  ) : null}

                  {grant.grantType === 'BREAK_GLASS' &&
                  grant.postHocReviewedBy === null ? (
                    <RoleGate allowedRoles={['ADMIN_SECURITY', 'TECH_LEAD']}>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isSelfBreakGlass || reviewMutation.isPending}
                        title={
                          isSelfBreakGlass
                            ? t('grant.sodSelfReviewTooltip')
                            : undefined
                        }
                        onClick={() => void handleReview(grant.id)}
                        className="gap-1.5"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {t('actions.approveReview')}
                      </Button>
                    </RoleGate>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BreakGlassModal
        open={breakGlassOpen}
        onOpenChange={setBreakGlassOpen}
        workspaceId={workspaceId}
      />
    </div>
  );
}

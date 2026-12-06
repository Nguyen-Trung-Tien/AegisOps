'use client';

import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { AnimatedTabs } from '@/components/shared/motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuditLogs } from '@/features/audit/api/audit-api';
import { useChangeRequestsList } from '@/features/change-requests/api/change-requests-api';
import { useJitGrantsList } from '@/features/jit-access/api/jit-access-api';
import { useTechDebtsList } from '@/features/tech-debt/api/tech-debt-api';
import { Link } from '@/i18n/routing';
import { ApiClientError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/auth-context';
import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';
import Decimal from 'decimal.js';
import {
  ArrowLeft,
  CheckCircle2,
  FileCode2,
  Flame,
  GitBranch,
  KeyRound,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  useAssetDetail,
  useAssetGraph,
  useVerifyBackupAccess,
} from '../api/assets-api';
import { CreateDependencyModal } from './CreateDependencyModal';

const TABS = [
  'overview',
  'tech-debt',
  'change-requests',
  'active-jit',
  'audit-history',
] as const;

export function AssetDetailClient({ assetId }: { assetId: string }) {
  const t = useTranslations('assets');
  const tErrors = useTranslations('errors');
  const { user, activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const [tab, setTab] = useQueryState(
    'tab',
    parseAsStringLiteral(TABS).withDefault('overview'),
  );
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [depModalOpen, setDepModalOpen] = useState(false);

  const assetQuery = useAssetDetail(workspaceId, assetId);
  const graphQuery = useAssetGraph(workspaceId);
  const debtsQuery = useTechDebtsList({ workspaceId, assetId, limit: 50 });
  const crsQuery = useChangeRequestsList({ workspaceId, assetId });
  const jitQuery = useJitGrantsList(workspaceId, { status: 'ACTIVE' });
  const auditQuery = useAuditLogs({
    workspaceId,
    entityType: 'tech_assets',
    limit: 30,
  });

  const verifyMutation = useVerifyBackupAccess(workspaceId, assetId);

  const asset = assetQuery.data;
  const canVerifyBackup = Boolean(
    asset &&
      (asset.backupOwnerId === user?.id ||
        activeWorkspace?.role === 'ADMIN_SECURITY'),
  );

  const dependencies = useMemo(() => {
    const edges = graphQuery.data?.edges ?? [];
    const nodes = new Map((graphQuery.data?.nodes ?? []).map((a) => [a.id, a]));
    const upstream = edges
      .filter((e) => e.targetAssetId === assetId)
      .map((e) => ({ edge: e, asset: nodes.get(e.sourceAssetId) }));
    const downstream = edges
      .filter((e) => e.sourceAssetId === assetId)
      .map((e) => ({ edge: e, asset: nodes.get(e.targetAssetId) }));
    return { upstream, downstream };
  }, [graphQuery.data, assetId]);

  const assetJitGrants = useMemo(
    () => (jitQuery.data ?? []).filter((g) => g.assetId === assetId),
    [jitQuery.data, assetId],
  );

  const assetAuditLogs = useMemo(
    () =>
      (auditQuery.data?.items ?? []).filter((log) => log.entityId === assetId),
    [auditQuery.data, assetId],
  );

  if (assetQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (assetQuery.isError || !asset) {
    return (
      <ErrorState
        error={assetQuery.error ?? new Error('Asset not found')}
        onRetry={() => void assetQuery.refetch()}
      />
    );
  }

  const currentDebt = new Decimal(asset.currentDebtHours || '0');
  const ceilingDebt = new Decimal(asset.debtCeilingHours || '1');
  const ratio = Decimal.min(
    100,
    currentDebt.div(ceilingDebt).mul(100),
  ).toNumber();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-border-subtle bg-surface p-5 lg:flex-row lg:items-center">
        <div className="space-y-2">
          <Link
            href="/assets"
            className="inline-flex items-center gap-1.5 text-xs text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{t('detail.backToAssets')}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded bg-elevated px-2 py-0.5 font-mono text-sm font-semibold text-accent-primary">
              {asset.code}
            </span>
            <h1 className="text-xl font-semibold tracking-tight">
              {asset.name}
            </h1>
            <Badge
              variant={
                asset.status === 'FROZEN_FOR_REFACTOR' ? 'danger' : 'success'
              }
            >
              {asset.status}
            </Badge>
            <Badge variant="outline">{asset.criticality}</Badge>
            <AnimatePresence mode="popLayout" initial={false}>
              {asset.isSpof ? (
                <motion.span
                  key="spof-risk"
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={SPRING_SNAPPY}
                >
                  <Badge variant="danger" className="gap-1">
                    <ShieldAlert className="h-3 w-3" strokeWidth={1.75} />
                    <span>{t('spofBadge')}</span>
                  </Badge>
                </motion.span>
              ) : asset.lastBackupVerifiedAt ? (
                <motion.span
                  key="spof-verified"
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={SPRING_SNAPPY}
                >
                  <Badge variant="success" className="gap-1">
                    <ShieldCheck className="h-3 w-3" strokeWidth={1.75} />
                    <span>Verified</span>
                  </Badge>
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!canVerifyBackup || verifyMutation.isPending}
            onClick={() => setVerifyOpen(true)}
          >
            <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
            <span>{t('detail.verifyBackupAccess')}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDepModalOpen(true)}
          >
            <GitBranch className="h-4 w-4" strokeWidth={1.75} />
            <span>{t('detail.addDependency')}</span>
          </Button>
        </div>
      </div>

      {/* 5 Tabs */}
      <AnimatedTabs
        layoutId="asset-detail-tabs"
        value={tab}
        onValueChange={(next) => void setTab(next)}
        items={TABS.map((item) => ({
          value: item,
          label: t(`detail.tabs.${item}`),
        }))}
      />

      {/* Tab Content */}
      {tab === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="min-w-0 border-border-subtle bg-surface lg:col-span-6">
            <CardHeader>
              <CardTitle className="text-sm">{t('detail.ownership')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between border-b border-border-subtle pb-2">
                <span className="text-text-secondary">
                  {t('detail.primaryOwner')}
                </span>
                <span className="font-medium">
                  {asset.primaryOwnerName ?? asset.primaryOwnerId}
                </span>
              </div>
              <div className="flex justify-between border-b border-border-subtle pb-2">
                <span className="text-text-secondary">
                  {t('detail.backupOwner')}
                </span>
                <span className="font-medium">
                  {asset.backupOwnerName ?? t('detail.noBackupOwner')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">
                  {t('detail.lastBackupVerified')}
                </span>
                <span className="font-mono text-xs tabular-nums">
                  {asset.lastBackupVerifiedAt
                    ? new Date(asset.lastBackupVerifiedAt).toLocaleString()
                    : t('detail.neverVerified')}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="min-w-0 border-border-subtle bg-surface lg:col-span-6">
            <CardHeader>
              <CardTitle className="text-sm">
                {t('detail.dependenciesSummary')}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase text-text-secondary">
                  {t('detail.upstream')} ({dependencies.upstream.length})
                </p>
                {dependencies.upstream.length === 0 ? (
                  <p className="text-xs text-text-secondary">—</p>
                ) : (
                  dependencies.upstream.map((u) => (
                    <div
                      key={u.edge.id}
                      className="flex items-center justify-between rounded border border-border-subtle bg-elevated px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-mono">
                        {u.asset?.code ?? u.edge.sourceAssetId}
                      </span>
                      <Badge variant="outline">{u.edge.dependencyType}</Badge>
                    </div>
                  ))
                )}
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase text-text-secondary">
                  {t('detail.downstream')} ({dependencies.downstream.length})
                </p>
                {dependencies.downstream.length === 0 ? (
                  <p className="text-xs text-text-secondary">—</p>
                ) : (
                  dependencies.downstream.map((d) => (
                    <div
                      key={d.edge.id}
                      className="flex items-center justify-between rounded border border-border-subtle bg-elevated px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-mono">
                        {d.asset?.code ?? d.edge.targetAssetId}
                      </span>
                      <Badge variant="outline">{d.edge.dependencyType}</Badge>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === 'tech-debt' ? (
        <Card className="border-border-subtle bg-surface">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2">
                <Flame
                  className="h-4 w-4 text-status-warning"
                  strokeWidth={1.75}
                />
                <span>{t('detail.debtCeilingProgress')}</span>
              </span>
              <span className="font-mono text-xs tabular-nums">
                {currentDebt.toFixed(2)}h / {ceilingDebt.toFixed(2)}h
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-elevated">
              <div
                className={cn(
                  'h-full transition-all',
                  ratio >= 100
                    ? 'bg-status-danger'
                    : ratio >= 80
                      ? 'bg-status-warning'
                      : 'bg-accent-primary',
                )}
                style={{ width: `${ratio}%` }}
              />
            </div>

            {(debtsQuery.data?.items ?? []).length === 0 ? (
              <EmptyState
                icon={Flame}
                title={t('detail.emptyDebts')}
                description={t('detail.emptyDebtsDesc')}
              />
            ) : (
              <div className="space-y-2">
                {(debtsQuery.data?.items ?? []).map((debt) => (
                  <div
                    key={debt.id}
                    className="flex items-center justify-between rounded-lg border border-border-subtle bg-elevated p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium">{debt.title}</p>
                      <p className="font-mono text-xs text-text-secondary tabular-nums">
                        {debt.accruedHours}h • {debt.status}
                      </p>
                    </div>
                    <Link href="/tech-debt">
                      <Button size="sm" variant="outline">
                        {t('detail.openLedger')}
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === 'change-requests' ? (
        <Card className="border-border-subtle bg-surface">
          <CardContent className="pt-6">
            {(crsQuery.data ?? []).length === 0 ? (
              <EmptyState
                icon={FileCode2}
                title={t('detail.emptyCrs')}
                description={t('detail.emptyCrsDesc')}
              />
            ) : (
              <div className="space-y-2">
                {(crsQuery.data ?? []).map((cr) => (
                  <Link
                    key={cr.id}
                    href={`/change-requests/${cr.id}`}
                    className="flex items-center justify-between rounded-lg border border-border-subtle bg-elevated p-3 hover:border-border-strong"
                  >
                    <div>
                      <span className="font-mono text-xs text-accent-primary">
                        {cr.code}
                      </span>
                      <p className="text-sm font-medium">{cr.title}</p>
                    </div>
                    <Badge variant="outline">{cr.status}</Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === 'active-jit' ? (
        <Card className="border-border-subtle bg-surface">
          <CardContent className="pt-6">
            {assetJitGrants.length === 0 ? (
              <EmptyState
                icon={KeyRound}
                title={t('detail.emptyJit')}
                description={t('detail.emptyJitDesc')}
              />
            ) : (
              <div className="space-y-2">
                {assetJitGrants.map((grant) => (
                  <div
                    key={grant.id}
                    className="flex items-center justify-between rounded-lg border border-border-subtle bg-elevated p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium">{grant.userFullName}</p>
                      <p className="font-mono text-xs text-text-secondary tabular-nums">
                        Expires {new Date(grant.expiresAt).toLocaleString()}
                      </p>
                    </div>
                    <Badge
                      variant={
                        grant.grantType === 'BREAK_GLASS' ? 'danger' : 'success'
                      }
                    >
                      {grant.grantType}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === 'audit-history' ? (
        <Card className="border-border-subtle bg-surface">
          <CardContent className="pt-6">
            {assetAuditLogs.length === 0 ? (
              <EmptyState
                icon={ScrollText}
                title={t('detail.emptyAudit')}
                description={t('detail.emptyAuditDesc')}
              />
            ) : (
              <div className="space-y-2">
                {assetAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between rounded-lg border border-border-subtle bg-elevated p-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <Badge variant="outline">{log.action}</Badge>
                      <p className="font-mono text-text-secondary">
                        {log.actorName ?? log.actorId}
                      </p>
                    </div>
                    <span className="font-mono text-text-secondary tabular-nums">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      <ConfirmDialog
        open={verifyOpen}
        onOpenChange={setVerifyOpen}
        title={t('detail.verifyConfirmTitle')}
        description={t('detail.verifyConfirmDesc')}
        isLoading={verifyMutation.isPending}
        onConfirm={() => {
          verifyMutation.mutate(undefined, {
            onSuccess: () => {
              setVerifyOpen(false);
              toast.success(t('detail.verifySuccessToast'));
            },
            onError: (err) => {
              const code =
                err instanceof ApiClientError
                  ? err.code
                  : 'INTERNAL_SERVER_ERROR';
              toast.error(tErrors.has(code) ? tErrors(code) : code);
            },
          });
        }}
      />

      <CreateDependencyModal
        open={depModalOpen}
        onOpenChange={setDepModalOpen}
        workspaceId={workspaceId}
        assets={graphQuery.data?.nodes ?? [asset]}
      />
    </div>
  );
}

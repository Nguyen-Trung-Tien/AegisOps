'use client';

import { ErrorState } from '@/components/shared/ErrorState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAssetsList } from '@/features/assets/api/assets-api';
import {
  type ChangeRequestItem,
  useChangeRequestsList,
} from '@/features/change-requests/api/change-requests-api';
import { CrDetailDrawer } from '@/features/change-requests/components/CrDetailDrawer';
import {
  useEndFocusMutation,
  useMyFocusStatus,
  useStartFocusMutation,
} from '@/features/firewall/api/firewall-api';
import { useJitGrantsList } from '@/features/jit-access/api/jit-access-api';
import { useTechDebtsList } from '@/features/tech-debt/api/tech-debt-api';
import { TechDebtSimulatorCard } from '@/features/tech-debt/components/TechDebtSimulatorCard';
import { Link } from '@/i18n/routing';
import { useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import {
  Activity,
  ArrowUpRight,
  Clock,
  FileCode2,
  Flame,
  KeyRound,
  ShieldAlert,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useDashboardSummary } from '../api/dashboard-api';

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

export function DashboardBentoClient() {
  const t = useTranslations('dashboard');
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId;

  const summaryQuery = useDashboardSummary(workspaceId);
  const assetsQuery = useAssetsList({
    workspaceId: workspaceId ?? '',
    page: 1,
    limit: 50,
  });
  const debtsQuery = useTechDebtsList({
    workspaceId: workspaceId ?? '',
    page: 1,
    limit: 100,
  });
  const pendingCrsFullQuery = useChangeRequestsList({
    workspaceId: workspaceId ?? '',
    status: 'PENDING_APPROVAL',
  });
  const activeGrantsQuery = useJitGrantsList(workspaceId ?? '', {
    status: 'ACTIVE',
  });
  const focusQuery = useMyFocusStatus(workspaceId ?? '');
  const startFocusMutation = useStartFocusMutation(workspaceId ?? '');
  const endFocusMutation = useEndFocusMutation(workspaceId ?? '');

  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [horizonWeeks, setHorizonWeeks] = useState(8);
  const [activeTab, setActiveTab] = useState<'pendingCrs' | 'spofAlerts'>(
    'pendingCrs',
  );
  const [selectedCr, setSelectedCr] = useState<ChangeRequestItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const assets = assetsQuery.data?.items ?? [];
  const debts = debtsQuery.data?.items ?? [];
  const liveGrants = useMemo(
    () => (activeGrantsQuery.data ?? []).slice(0, 4),
    [activeGrantsQuery.data],
  );

  const isInFlow =
    focusQuery.data?.status === 'IN_FLOW' && Boolean(focusQuery.data.session);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (summaryQuery.isError) {
    return (
      <ErrorState
        error={summaryQuery.error}
        onRetry={() => void summaryQuery.refetch()}
      />
    );
  }

  const summary = summaryQuery.data;

  const handleOpenCrDrawer = (crId: string) => {
    const fullCr =
      pendingCrsFullQuery.data?.find((item) => item.id === crId) ?? null;
    if (fullCr) {
      setSelectedCr(fullCr);
      setDrawerOpen(true);
    }
  };

  const handleToggleFocus = () => {
    if (!workspaceId) return;
    if (isInFlow) {
      endFocusMutation.mutate();
    } else {
      startFocusMutation.mutate({ durationMinutes: 60 });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
            {t('title')}
          </h1>
          <p className="text-sm text-text-secondary">{t('subtitle')}</p>
        </div>
      </div>

      {/* 12-Column Bento Grid */}
      <div className="grid grid-cols-12 gap-4">
        {/* Row 1: 4 KPI Cards */}
        <Card className="col-span-12 border-border-subtle bg-surface sm:col-span-6 lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-text-secondary">
              {t('kpis.totalTechDebt')}
            </CardTitle>
            <Flame className="h-4 w-4 text-status-warning" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="font-mono text-2xl font-semibold tabular-nums text-text-primary">
              {summary?.totalDebtHours ?? '0.00'}h
            </div>
            <p className="font-mono text-xs text-text-secondary tabular-nums">
              {t('kpis.frozenAssets', {
                count: summary?.frozenAssetsCount ?? 0,
              })}
            </p>
          </CardContent>
        </Card>

        <Link
          href="/assets?spofOnly=true"
          className="col-span-12 block sm:col-span-6 lg:col-span-3"
        >
          <Card
            className={cn(
              'h-full border-border-subtle bg-surface transition-colors hover:border-border-strong',
              (summary?.spofAssetsCount ?? 0) > 0 &&
                'border-status-danger/40 bg-status-danger/5',
            )}
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-text-secondary">
                {t('kpis.busFactorSpof')}
              </CardTitle>
              <ShieldAlert
                className={cn(
                  'h-4 w-4',
                  (summary?.spofAssetsCount ?? 0) > 0
                    ? 'text-status-danger'
                    : 'text-status-active',
                )}
              />
            </CardHeader>
            <CardContent className="space-y-1">
              <div
                className={cn(
                  'font-mono text-2xl font-semibold tabular-nums',
                  (summary?.spofAssetsCount ?? 0) > 0
                    ? 'text-status-danger'
                    : 'text-text-primary',
                )}
              >
                {summary?.spofAssetsCount ?? 0}
              </div>
              <p className="flex items-center gap-1 text-xs text-text-secondary">
                <span>
                  {(summary?.spofAssetsCount ?? 0) > 0
                    ? t('kpis.spofAction')
                    : t('kpis.spofHealthy')}
                </span>
                <ArrowUpRight className="h-3 w-3" />
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link
          href="/change-requests?status=PENDING_APPROVAL"
          className="col-span-12 block sm:col-span-6 lg:col-span-3"
        >
          <Card className="h-full border-border-subtle bg-surface transition-colors hover:border-border-strong">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-text-secondary">
                {t('kpis.pendingCrs')}
              </CardTitle>
              <FileCode2 className="h-4 w-4 text-accent-primary" />
            </CardHeader>
            <CardContent className="space-y-1">
              <div className="font-mono text-2xl font-semibold tabular-nums text-text-primary">
                {summary?.pendingCrsCount ?? 0}
              </div>
              <p className="flex items-center gap-1 text-xs text-text-secondary">
                <span>{t('kpis.pendingCrsAction')}</span>
                <ArrowUpRight className="h-3 w-3" />
              </p>
            </CardContent>
          </Card>
        </Link>

        <Card className="col-span-12 border-border-subtle bg-surface sm:col-span-6 lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-text-secondary">
              {t('kpis.activeJitGrants')}
            </CardTitle>
            <KeyRound className="h-4 w-4 text-accent-primary" />
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="font-mono text-2xl font-semibold tabular-nums text-text-primary">
              {summary?.activeJitGrantsCount ?? 0}
            </div>
            {(summary?.activeBreakGlassCount ?? 0) > 0 ? (
              <Badge variant="danger" className="font-mono text-[11px]">
                {t('kpis.breakGlassActive', {
                  count: summary?.activeBreakGlassCount ?? 0,
                })}
              </Badge>
            ) : (
              <p className="text-xs text-text-secondary">
                {t('kpis.noBreakGlass')}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Row 2 Left: Interactive Tech Debt Simulator (8 cols) */}
        <div className="col-span-12 lg:col-span-8">
          <TechDebtSimulatorCard
            assets={assets}
            debts={debts}
            selectedAssetId={selectedAssetId || (assets[0]?.id ?? '')}
            onSelectAssetId={setSelectedAssetId}
            horizonWeeks={horizonWeeks}
            onHorizonWeeksChange={setHorizonWeeks}
          />
        </div>

        {/* Row 2 Right: Live Operations Panel (4 cols) */}
        <Card className="col-span-12 flex flex-col justify-between border-border-subtle bg-surface lg:col-span-4">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-base font-semibold text-text-primary">
                  <Activity className="h-4 w-4 text-status-active" />
                  {t('liveOps.title')}
                </CardTitle>
                <p className="text-xs text-text-secondary">
                  {t('liveOps.subtitle')}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={isInFlow ? 'default' : 'outline'}
                onClick={handleToggleFocus}
                disabled={
                  !workspaceId ||
                  startFocusMutation.isPending ||
                  endFocusMutation.isPending
                }
                className="shrink-0 text-xs"
              >
                {isInFlow
                  ? t('liveOps.focusActive')
                  : t('liveOps.focusAvailable')}
              </Button>
            </div>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-medium text-text-secondary">
                {t('liveOps.activeGrants')}
              </div>
              {liveGrants.length === 0 ? (
                <div className="rounded-lg border border-border-subtle bg-elevated/50 px-3 py-6 text-center text-xs text-text-secondary">
                  {t('liveOps.noActiveGrants')}
                </div>
              ) : (
                <div className="space-y-2">
                  {liveGrants.map((grant) => (
                    <div
                      key={grant.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-elevated px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-mono text-xs font-semibold text-text-primary">
                            {grant.assetCode}
                          </span>
                          <Badge
                            variant={
                              grant.grantType === 'BREAK_GLASS'
                                ? 'danger'
                                : 'default'
                            }
                            className="px-1.5 py-0 text-[10px]"
                          >
                            {grant.grantType === 'BREAK_GLASS'
                              ? t('liveOps.breakGlass')
                              : t('liveOps.crBound')}
                          </Badge>
                        </div>
                        <p className="truncate text-[11px] text-text-secondary">
                          {grant.userFullName} · {grant.scope}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1 font-mono text-xs font-medium tabular-nums text-status-warning">
                        <Clock className="h-3 w-3" />
                        <span>{formatCountdown(grant.expiresAt, nowMs)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-border-subtle pt-3">
              <span className="font-mono text-[11px] text-text-secondary">
                {t('liveOps.toggleFocus')}
              </span>
              <Link
                href="/jit-access"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary hover:underline"
              >
                <span>{t('liveOps.viewAllJit')}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Row 3: Tabbed Actionable Table (12 cols) */}
        <Card className="col-span-12 border-border-subtle bg-surface">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
            <CardTitle className="text-base font-semibold text-text-primary">
              {t('actionable.title')}
            </CardTitle>
            <div className="flex items-center gap-1 rounded-lg border border-border-subtle bg-elevated p-1">
              <button
                type="button"
                onClick={() => setActiveTab('pendingCrs')}
                className={cn(
                  'cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors',
                  activeTab === 'pendingCrs'
                    ? 'bg-surface text-text-primary shadow-xs'
                    : 'text-text-secondary hover:text-text-primary',
                )}
              >
                {t('actionable.pendingCrsTab')} (
                {summary?.pendingCrs.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('spofAlerts')}
                className={cn(
                  'cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors',
                  activeTab === 'spofAlerts'
                    ? 'bg-surface text-text-primary shadow-xs'
                    : 'text-text-secondary hover:text-text-primary',
                )}
              >
                {t('actionable.spofAlertsTab')} (
                {summary?.spofAlerts.length ?? 0})
              </button>
            </div>
          </CardHeader>

          <CardContent>
            {activeTab === 'pendingCrs' ? (
              (summary?.pendingCrs.length ?? 0) === 0 ? (
                <p className="py-6 text-center text-sm text-text-secondary">
                  {t('actionable.emptyPendingCrs')}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border-subtle text-xs text-text-secondary">
                        <th className="py-2 pr-4 font-medium">
                          {t('actionable.columns.code')}
                        </th>
                        <th className="py-2 pr-4 font-medium">
                          {t('actionable.columns.title')}
                        </th>
                        <th className="py-2 pr-4 font-medium">
                          {t('actionable.columns.asset')}
                        </th>
                        <th className="py-2 pr-4 font-medium">
                          {t('actionable.columns.type')}
                        </th>
                        <th className="py-2 pr-4 font-medium">
                          {t('actionable.columns.creator')}
                        </th>
                        <th className="py-2 text-right font-medium">
                          {t('actionable.columns.action')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {summary?.pendingCrs.map((cr) => (
                        <tr
                          key={cr.id}
                          tabIndex={0}
                          onClick={() => handleOpenCrDrawer(cr.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenCrDrawer(cr.id);
                            }
                          }}
                          className="cursor-pointer transition-colors hover:bg-elevated/60"
                        >
                          <td className="py-2.5 pr-4 font-mono text-xs font-medium text-accent-primary">
                            {cr.code}
                          </td>
                          <td className="py-2.5 pr-4 font-medium text-text-primary">
                            {cr.title}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-xs text-text-secondary">
                            {cr.assetCode}
                          </td>
                          <td className="py-2.5 pr-4">
                            <Badge variant="default" className="text-[11px]">
                              {cr.type}
                            </Badge>
                          </td>
                          <td className="py-2.5 pr-4 text-xs text-text-secondary">
                            {cr.createdByName}
                          </td>
                          <td className="py-2.5 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenCrDrawer(cr.id);
                              }}
                              className="h-7 text-xs"
                            >
                              {t('actionable.openDrawer')}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (summary?.spofAlerts.length ?? 0) === 0 ? (
              <p className="py-6 text-center text-sm text-text-secondary">
                {t('actionable.emptySpofAlerts')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs text-text-secondary">
                      <th className="py-2 pr-4 font-medium">
                        {t('actionable.columns.code')}
                      </th>
                      <th className="py-2 pr-4 font-medium">
                        {t('actionable.columns.asset')}
                      </th>
                      <th className="py-2 pr-4 font-medium">
                        {t('actionable.columns.criticality')}
                      </th>
                      <th className="py-2 pr-4 font-medium">
                        {t('actionable.columns.debt')}
                      </th>
                      <th className="py-2 pr-4 font-medium">
                        {t('actionable.columns.owner')}
                      </th>
                      <th className="py-2 text-right font-medium">
                        {t('actionable.columns.action')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {summary?.spofAlerts.map((asset) => (
                      <tr
                        key={asset.id}
                        className="transition-colors hover:bg-elevated/60"
                      >
                        <td className="py-2.5 pr-4 font-mono text-xs font-medium text-status-danger">
                          {asset.code}
                        </td>
                        <td className="py-2.5 pr-4 font-medium text-text-primary">
                          {asset.name}
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge
                            variant={
                              asset.criticality === 'CRITICAL'
                                ? 'danger'
                                : 'warning'
                            }
                            className="text-[11px]"
                          >
                            {asset.criticality}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-xs tabular-nums text-text-secondary">
                          {asset.currentDebtHours}h / {asset.debtCeilingHours}h
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-text-secondary">
                          {asset.primaryOwnerName}
                          {!asset.backupOwnerId
                            ? ` (${t('actionable.noBackupOwner')})`
                            : ''}
                        </td>
                        <td className="py-2.5 text-right">
                          <Link href="/assets?spofOnly=true">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                            >
                              {t('actionable.openAssets')}
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {workspaceId ? (
        <CrDetailDrawer
          workspaceId={workspaceId}
          cr={selectedCr}
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
        />
      ) : null}
    </div>
  );
}

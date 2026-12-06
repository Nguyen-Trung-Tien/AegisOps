'use client';

import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import {
  AnimatedTabs,
  StaggerItem,
  StaggerList,
} from '@/components/shared/motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAssetsList } from '@/features/assets/api/assets-api';
import {
  type ChangeRequestItem,
  useChangeRequestsList,
  useFreezeWindowsList,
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
  ShieldCheck,
  Snowflake,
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
  const freezeWindowsQuery = useFreezeWindowsList(workspaceId ?? '');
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

  const activeFreezeNow = useMemo(() => {
    const now = new Date(nowMs);
    return (
      (freezeWindowsQuery.data ?? []).find(
        (fw) =>
          fw.isActive &&
          new Date(fw.startAt) <= now &&
          new Date(fw.endAt) >= now,
      ) ?? null
    );
  }, [freezeWindowsQuery.data, nowMs]);

  if (summaryQuery.isLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid grid-cols-12 gap-4">
          <Skeleton className="col-span-12 h-56 rounded-xl lg:col-span-6" />
          <div className="col-span-12 grid grid-cols-2 gap-4 lg:col-span-6">
            <Skeleton className="h-26 rounded-xl" />
            <Skeleton className="h-26 rounded-xl" />
            <Skeleton className="h-26 rounded-xl" />
            <Skeleton className="h-26 rounded-xl" />
          </div>
          <Skeleton className="col-span-12 h-80 rounded-xl lg:col-span-8" />
          <Skeleton className="col-span-12 h-80 rounded-xl lg:col-span-4" />
          <Skeleton className="col-span-12 h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  if (summaryQuery.isError) {
    return (
      <ErrorState
        error={summaryQuery.error}
        onRetry={() => void summaryQuery.refetch()}
      />
    );
  }

  const summary = summaryQuery.data;
  const frozenCount = summary?.frozenAssetsCount ?? 0;
  const spofCount = summary?.spofAssetsCount ?? 0;
  const breakGlassCount = summary?.activeBreakGlassCount ?? 0;
  const posture: 'CRITICAL' | 'ELEVATED' | 'NOMINAL' =
    breakGlassCount > 0 || frozenCount > 0
      ? 'CRITICAL'
      : activeFreezeNow || spofCount > 0
        ? 'ELEVATED'
        : 'NOMINAL';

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">
            {t('title')}
          </h1>
          <p className="text-xs text-text-secondary">{t('subtitle')}</p>
        </div>
      </div>

      {/* Asymmetric 12-Column Mission-Control Bento Grid */}
      <StaggerList staggerDelay={0.05} className="grid grid-cols-12 gap-4">
        {/* Row 1 Left (6 cols): Hero Card — System Health & Active Gates */}
        <StaggerItem className="col-span-12 lg:col-span-6">
          <Card
            className={cn(
              'flex h-full flex-col justify-between border-border-subtle bg-surface transition-colors duration-150 hover:border-zinc-700',
              posture === 'CRITICAL' && 'border-status-danger/40',
              posture === 'ELEVATED' && 'border-status-warning/40',
            )}
          >
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-base font-semibold text-text-primary">
                  <ShieldCheck
                    className={cn(
                      'h-4 w-4',
                      posture === 'CRITICAL'
                        ? 'text-status-danger'
                        : posture === 'ELEVATED'
                          ? 'text-status-warning'
                          : 'text-status-active',
                    )}
                  />
                  <span>{t('hero.title')}</span>
                </CardTitle>
                <p className="text-xs text-text-secondary">
                  {t('hero.subtitle')}
                </p>
              </div>
              <Badge
                variant={
                  posture === 'CRITICAL'
                    ? 'danger'
                    : posture === 'ELEVATED'
                      ? 'warning'
                      : 'success'
                }
                className="font-mono text-[11px] uppercase tracking-wider"
              >
                {t(`hero.posture.${posture}`)}
              </Badge>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2.5">
              <Link
                href="/tech-debt"
                className="group rounded-lg border border-border-subtle bg-elevated/60 p-3 transition-colors hover:border-border-strong"
              >
                <div className="flex items-center justify-between text-[11px] text-text-secondary">
                  <span>{t('hero.gates.debtCeiling')}</span>
                  <Flame
                    className={cn(
                      'h-3.5 w-3.5',
                      frozenCount > 0
                        ? 'text-status-danger'
                        : 'text-status-active',
                    )}
                  />
                </div>
                <div className="mt-1.5 font-mono text-sm font-semibold tabular-nums text-text-primary">
                  {frozenCount > 0
                    ? t('hero.frozenCount', { count: frozenCount })
                    : t('hero.nominal')}
                </div>
              </Link>

              <Link
                href="/change-requests"
                className="group rounded-lg border border-border-subtle bg-elevated/60 p-3 transition-colors hover:border-border-strong"
              >
                <div className="flex items-center justify-between text-[11px] text-text-secondary">
                  <span>{t('hero.gates.freezeWindow')}</span>
                  <Snowflake
                    className={cn(
                      'h-3.5 w-3.5',
                      activeFreezeNow
                        ? 'text-status-warning'
                        : 'text-status-active',
                    )}
                  />
                </div>
                <div className="mt-1.5 truncate font-mono text-sm font-semibold tabular-nums text-text-primary">
                  {activeFreezeNow ? activeFreezeNow.name : t('hero.clear')}
                </div>
              </Link>

              <Link
                href="/jit-access"
                className="group rounded-lg border border-border-subtle bg-elevated/60 p-3 transition-colors hover:border-border-strong"
              >
                <div className="flex items-center justify-between text-[11px] text-text-secondary">
                  <span>{t('hero.gates.breakGlass')}</span>
                  <KeyRound
                    className={cn(
                      'h-3.5 w-3.5',
                      breakGlassCount > 0
                        ? 'text-status-danger'
                        : 'text-status-active',
                    )}
                  />
                </div>
                <div className="mt-1.5 font-mono text-sm font-semibold tabular-nums text-text-primary">
                  {breakGlassCount > 0
                    ? t('kpis.breakGlassActive', { count: breakGlassCount })
                    : t('hero.clear')}
                </div>
              </Link>

              <Link
                href="/assets?spofOnly=true"
                className="group rounded-lg border border-border-subtle bg-elevated/60 p-3 transition-colors hover:border-border-strong"
              >
                <div className="flex items-center justify-between text-[11px] text-text-secondary">
                  <span>{t('hero.gates.spofRisk')}</span>
                  <ShieldAlert
                    className={cn(
                      'h-3.5 w-3.5',
                      spofCount > 0
                        ? 'text-status-warning'
                        : 'text-status-active',
                    )}
                  />
                </div>
                <div className="mt-1.5 font-mono text-sm font-semibold tabular-nums text-text-primary">
                  {spofCount > 0
                    ? t('hero.spofCount', { count: spofCount })
                    : t('hero.nominal')}
                </div>
              </Link>
            </CardContent>
          </Card>
        </StaggerItem>

        {/* Row 1 Right (6 cols): Compact 2x2 KPI Telemetry */}
        <StaggerItem className="col-span-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
          <Card className="border-border-subtle bg-surface transition-colors duration-150 hover:border-zinc-700">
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

          <Link href="/assets?spofOnly=true" className="block">
            <Card
              className={cn(
                'h-full border-border-subtle bg-surface transition-colors hover:border-border-strong',
                spofCount > 0 && 'border-status-danger/40 bg-status-danger/5',
              )}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-medium text-text-secondary">
                  {t('kpis.busFactorSpof')}
                </CardTitle>
                <ShieldAlert
                  className={cn(
                    'h-4 w-4',
                    spofCount > 0 ? 'text-status-danger' : 'text-status-active',
                  )}
                />
              </CardHeader>
              <CardContent className="space-y-1">
                <div
                  className={cn(
                    'font-mono text-2xl font-semibold tabular-nums',
                    spofCount > 0 ? 'text-status-danger' : 'text-text-primary',
                  )}
                >
                  {spofCount}
                </div>
                <p className="flex items-center gap-1 text-xs text-text-secondary">
                  <span>
                    {spofCount > 0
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
            className="block"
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

          <Card className="border-border-subtle bg-surface">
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
              {breakGlassCount > 0 ? (
                <Badge variant="danger" className="font-mono text-[11px]">
                  {t('kpis.breakGlassActive', {
                    count: breakGlassCount,
                  })}
                </Badge>
              ) : (
                <p className="text-xs text-text-secondary">
                  {t('kpis.noBreakGlass')}
                </p>
              )}
            </CardContent>
          </Card>
        </StaggerItem>

        {/* Row 2 Left: Interactive Tech Debt Simulator (8 cols) */}
        <StaggerItem className="col-span-12 lg:col-span-8">
          <TechDebtSimulatorCard
            assets={assets}
            debts={debts}
            selectedAssetId={selectedAssetId || (assets[0]?.id ?? '')}
            onSelectAssetId={setSelectedAssetId}
            horizonWeeks={horizonWeeks}
            onHorizonWeeksChange={setHorizonWeeks}
          />
        </StaggerItem>

        {/* Row 2 Right: Live Operations Panel (4 cols) */}
        <StaggerItem className="col-span-12 lg:col-span-4">
          <Card className="flex h-full flex-col justify-between border-border-subtle bg-surface transition-colors duration-150 hover:border-zinc-700">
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
        </StaggerItem>

        {/* Row 3: Tabbed Actionable Table (12 cols) */}
        <StaggerItem className="col-span-12">
          <Card className="border-border-subtle bg-surface">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
              <CardTitle className="text-base font-semibold text-text-primary">
                {t('actionable.title')}
              </CardTitle>
              <AnimatedTabs
                layoutId="dashboard-tabs"
                value={activeTab}
                onValueChange={setActiveTab}
                items={[
                  {
                    value: 'pendingCrs',
                    label: `${t('actionable.pendingCrsTab')} (${summary?.pendingCrs.length ?? 0})`,
                  },
                  {
                    value: 'spofAlerts',
                    label: `${t('actionable.spofAlertsTab')} (${summary?.spofAlerts.length ?? 0})`,
                  },
                ]}
              />
            </CardHeader>

            <CardContent>
              {activeTab === 'pendingCrs' ? (
                (summary?.pendingCrs.length ?? 0) === 0 ? (
                  <EmptyState
                    icon={FileCode2}
                    title={t('actionable.emptyPendingCrs')}
                    description={t('actionable.emptyPendingCrsDesc')}
                    action={
                      <Link href="/change-requests?new=true">
                        <Button size="sm" variant="outline">
                          {t('actionable.createCrAction')}
                        </Button>
                      </Link>
                    }
                  />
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
                <EmptyState
                  icon={ShieldCheck}
                  title={t('actionable.emptySpofAlerts')}
                  description={t('actionable.emptySpofAlertsDesc')}
                  action={
                    <Link href="/assets">
                      <Button size="sm" variant="outline">
                        {t('actionable.openAssets')}
                      </Button>
                    </Link>
                  }
                />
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
                            {asset.currentDebtHours}h / {asset.debtCeilingHours}
                            h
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
        </StaggerItem>
      </StaggerList>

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

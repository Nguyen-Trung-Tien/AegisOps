'use client';

import { DataTable } from '@/components/shared/DataTable';
import { ErrorState } from '@/components/shared/ErrorState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAssetsList } from '@/features/assets/api/assets-api';
import { useJitGrantsList } from '@/features/jit-access/api/jit-access-api';
import { Link, useRouter } from '@/i18n/routing';
import { useAuth } from '@/lib/auth/auth-context';
import type { ColumnDef } from '@tanstack/react-table';
import { format } from 'date-fns';
import {
  ArrowUpRight,
  CheckCircle2,
  FileCode2,
  Lock,
  Plus,
  ShieldAlert,
  Snowflake,
  XCircle,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { parseAsBoolean, parseAsString, useQueryState } from 'nuqs';
import { useEffect, useMemo, useState } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import {
  type ChangeRequestItem,
  useChangeRequestsList,
  useFreezeWindowsList,
} from '../api/change-requests-api';
import { CrDetailDrawer } from './CrDetailDrawer';
import { CreateCrModal } from './CreateCrModal';
import { FreezeWindowsModal } from './FreezeWindowsModal';

export function ChangeRequestsPageClient() {
  const t = useTranslations('changeRequests');
  const router = useRouter();
  const { user, activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const [statusFilter, setStatusFilter] = useQueryState(
    'status',
    parseAsString.withDefault(''),
  );
  const [typeFilter, setTypeFilter] = useQueryState(
    'type',
    parseAsString.withDefault(''),
  );

  const [newParam, setNewParam] = useQueryState(
    'new',
    parseAsBoolean.withDefault(false),
  );
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (newParam) {
      setCreateOpen(true);
      void setNewParam(null);
    }
  }, [newParam, setNewParam]);
  const [freezeOpen, setFreezeOpen] = useState(false);
  const [selectedCrId, setSelectedCrId] = useState<string | null>(null);

  const { data: freezeWindows = [] } = useFreezeWindowsList(workspaceId);
  const { data: pendingBreakGlass = [] } = useJitGrantsList(workspaceId, {
    grantType: 'BREAK_GLASS',
    pendingReview: true,
  });

  const overdueBreakGlass = useMemo(() => {
    const now = Date.now();
    return pendingBreakGlass.find(
      (g) =>
        g.userId === user?.id &&
        g.postHocReviewedBy === null &&
        g.postHocReviewDueAt !== null &&
        new Date(g.postHocReviewDueAt).getTime() < now,
    );
  }, [pendingBreakGlass, user?.id]);

  const isOverdueLocked = Boolean(overdueBreakGlass);

  useHotkeys(
    'c',
    (e) => {
      e.preventDefault();
      if (!isOverdueLocked) {
        router.push('/change-requests/new');
      }
    },
    { enableOnFormTags: false },
    [isOverdueLocked, router],
  );

  const {
    data: crs = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useChangeRequestsList({
    workspaceId,
    status: (statusFilter || undefined) as ChangeRequestItem['status'],
    type: (typeFilter || undefined) as ChangeRequestItem['type'],
  });

  const { data: assetsData } = useAssetsList({
    workspaceId,
    page: 1,
    limit: 100,
  });
  const assets = assetsData?.items ?? [];

  const activeFreezeNow = useMemo(() => {
    const now = new Date();
    return freezeWindows.find(
      (fw) =>
        fw.isActive && new Date(fw.startAt) <= now && new Date(fw.endAt) >= now,
    );
  }, [freezeWindows]);

  const selectedCr = useMemo(
    () => crs.find((item) => item.id === selectedCrId) ?? null,
    [crs, selectedCrId],
  );

  const columns = useMemo<ColumnDef<ChangeRequestItem>[]>(
    () => [
      {
        accessorKey: 'code',
        header: t('table.code'),
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setSelectedCrId(row.original.id)}
            className="font-mono text-xs font-semibold text-accent-primary hover:underline"
          >
            {row.original.code}
          </button>
        ),
      },
      {
        accessorKey: 'type',
        header: t('table.type'),
        cell: ({ row }) => {
          const type = row.original.type;
          const variant =
            type === 'EMERGENCY'
              ? 'danger'
              : type === 'STANDARD'
                ? 'success'
                : 'outline';
          return (
            <div className="flex items-center gap-1.5">
              <Badge variant={variant} className="font-mono text-[10px]">
                {t(`types.${type}`)}
              </Badge>
              {row.original.isRefactorOnly ? (
                <Badge variant="secondary" className="text-[10px]">
                  {t('table.refactorTag')}
                </Badge>
              ) : null}
            </div>
          );
        },
      },
      {
        accessorKey: 'title',
        header: t('table.title'),
        cell: ({ row }) => (
          <Link
            href={`/change-requests/${row.original.id}`}
            className="block max-w-[260px] truncate text-left text-sm font-medium text-text-primary hover:text-accent-primary"
            title={row.original.title}
          >
            {row.original.title}
          </Link>
        ),
      },
      {
        accessorKey: 'assetCode',
        header: t('table.asset'),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-text-secondary">
            {row.original.assetCode}
          </span>
        ),
      },
      {
        id: 'scheduledWindow',
        header: t('table.scheduledWindow'),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-text-secondary tabular-nums whitespace-nowrap">
            {format(new Date(row.original.scheduledStart), 'MMM d, HH:mm')} →{' '}
            {format(new Date(row.original.scheduledEnd), 'HH:mm')}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: t('table.status'),
        cell: ({ row }) => {
          const st = row.original.status;
          const variant =
            st === 'ROLLED_BACK' || st === 'REJECTED'
              ? 'danger'
              : st === 'APPROVED' || st === 'DEPLOYED' || st === 'CLOSED'
                ? 'success'
                : 'warning';
          return <Badge variant={variant}>{t(`statuses.${st}`)}</Badge>;
        },
      },
      {
        id: 'gateStatus',
        header: t('table.gateStatus'),
        cell: ({ row }) => {
          const evalResult = row.original.gateEvaluation;
          return evalResult.allPassed ? (
            <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t('table.passedCount', {
                passed: evalResult.passedCount,
                total: evalResult.totalCount,
              })}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-red-400">
              <XCircle className="h-3.5 w-3.5" />
              {t('table.blocked')} ({evalResult.passedCount}/
              {evalResult.totalCount})
            </span>
          );
        },
      },
    ],
    [t],
  );

  if (isError) {
    return <ErrorState error={error} onRetry={() => void refetch()} />;
  }

  return (
    <div className="space-y-4">
      {activeFreezeNow ? (
        <div className="flex items-center gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
          <Snowflake className="h-4 w-4 shrink-0 text-amber-400" />
          <p className="min-w-0 truncate">
            <span className="font-semibold">
              {t('banner.activeFreezeTitle')}:
            </span>{' '}
            {t('banner.activeFreezeDesc', {
              name: activeFreezeNow.name,
              endAt: format(new Date(activeFreezeNow.endAt), 'MMM d, HH:mm'),
            })}
          </p>
        </div>
      ) : null}

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-5 w-5 text-accent-primary" />
            <h1 className="text-xl font-semibold tracking-tight text-text-primary">
              {t('title')}
            </h1>
          </div>
          <p className="mt-0.5 text-sm text-text-secondary">{t('subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setFreezeOpen(true)}
          >
            <Snowflake className="mr-1.5 h-4 w-4" />
            {t('actions.manageFreezeWindows')}
          </Button>
          <Button
            type="button"
            disabled={isOverdueLocked}
            onClick={() => router.push('/change-requests/new')}
            title={
              isOverdueLocked ? t('overdueLockout.buttonTooltip') : undefined
            }
          >
            {isOverdueLocked ? (
              <Lock className="mr-1.5 h-4 w-4" />
            ) : (
              <Plus className="mr-1.5 h-4 w-4" />
            )}
            {t('actions.newCr')}
            {!isOverdueLocked ? (
              <kbd className="ml-2 hidden rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                C
              </kbd>
            ) : null}
          </Button>
        </div>
      </div>

      {isOverdueLocked && overdueBreakGlass ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-xs text-status-danger"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-0.5">
              <p className="font-semibold">{t('overdueLockout.title')}</p>
              <p className="text-text-secondary">
                {t('overdueLockout.description', {
                  asset: overdueBreakGlass.assetCode,
                })}
              </p>
            </div>
          </div>
          <Link href="/jit-access?tab=pending_review">
            <Button size="sm" variant="destructive" className="gap-1.5 text-xs">
              <span>{t('overdueLockout.cta')}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      ) : null}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={t('table.status')}
          value={statusFilter}
          onChange={(e) => void setStatusFilter(e.target.value || null)}
          className="h-9 rounded-md border border-border-subtle bg-surface px-3 text-xs text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        >
          <option value="">{t('filters.allStatuses')}</option>
          {(
            [
              'DRAFT',
              'PENDING_APPROVAL',
              'APPROVED',
              'IN_PROGRESS',
              'DEPLOYED',
              'ROLLED_BACK',
              'CLOSED',
              'REJECTED',
            ] as const
          ).map((st) => (
            <option key={st} value={st}>
              {t(`statuses.${st}`)}
            </option>
          ))}
        </select>

        <select
          aria-label={t('table.type')}
          value={typeFilter}
          onChange={(e) => void setTypeFilter(e.target.value || null)}
          className="h-9 rounded-md border border-border-subtle bg-surface px-3 text-xs text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        >
          <option value="">{t('filters.allTypes')}</option>
          {(['NORMAL', 'STANDARD', 'EMERGENCY'] as const).map((tp) => (
            <option key={tp} value={tp}>
              {t(`types.${tp}`)}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={crs}
        isLoading={isLoading}
        searchPlaceholder={t('filters.searchPlaceholder')}
        emptyIcon={FileCode2}
        emptyTitle={t('empty.title')}
        emptyDescription={t('empty.description')}
        emptyAction={
          !isOverdueLocked ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              {t('actions.newCr')}
            </Button>
          ) : undefined
        }
      />

      {/* Modals & Drawer */}
      <CreateCrModal
        workspaceId={workspaceId}
        assets={assets}
        open={createOpen}
        onOpenChange={setCreateOpen}
      />

      <FreezeWindowsModal
        workspaceId={workspaceId}
        open={freezeOpen}
        onOpenChange={setFreezeOpen}
      />

      <CrDetailDrawer
        workspaceId={workspaceId}
        cr={selectedCr}
        open={Boolean(selectedCr)}
        onOpenChange={(open) => {
          if (!open) setSelectedCrId(null);
        }}
      />
    </div>
  );
}

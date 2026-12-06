'use client';

import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { JsonDiffViewer } from '@/components/shared/JsonDiffViewer';
import { RoleGate } from '@/components/shared/RoleGate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkspaceMembers } from '@/features/assets/api/assets-api';
import { useAuth } from '@/lib/auth/auth-context';
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { format } from 'date-fns';
import { ScrollText, ShieldAlert, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { parseAsInteger, parseAsString, useQueryStates } from 'nuqs';
import { useState } from 'react';
import { Drawer } from 'vaul';
import { type AuditLogItem, useAuditLogs } from '../api/audit-api';

const ENTITY_TYPES = [
  'TECH_ASSET',
  'HANDOVER_CHECKLIST',
  'TECH_DEBT_ENTRY',
  'CHANGE_REQUEST',
  'FREEZE_WINDOW',
  'ACCESS_GRANT',
  'FOCUS_SESSION',
  'INTERRUPT_REQUEST',
] as const;

export function AuditLogsPageClient() {
  const t = useTranslations('auditLogs');
  const tCommon = useTranslations('common');
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId;

  const [filters, setFilters] = useQueryStates({
    actorId: parseAsString.withDefault(''),
    action: parseAsString.withDefault(''),
    entityType: parseAsString.withDefault(''),
    from: parseAsString.withDefault(''),
    to: parseAsString.withDefault(''),
    page: parseAsInteger.withDefault(1),
  });

  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const membersQuery = useWorkspaceMembers(workspaceId);

  const fromIso = filters.from
    ? new Date(`${filters.from}T00:00:00.000Z`).toISOString()
    : undefined;
  const toIso = filters.to
    ? new Date(`${filters.to}T23:59:59.999Z`).toISOString()
    : undefined;

  const auditQuery = useAuditLogs({
    workspaceId,
    page: filters.page,
    limit: 20,
    actorId: filters.actorId || undefined,
    action: filters.action || undefined,
    entityType: filters.entityType || undefined,
    from: fromIso,
    to: toIso,
  });

  const columns: ColumnDef<AuditLogItem>[] = [
    {
      accessorKey: 'createdAt',
      header: t('columns.timestamp'),
      cell: ({ row }) => (
        <span className="font-mono text-xs tabular-nums text-text-secondary">
          {format(new Date(row.original.createdAt), 'yyyy-MM-dd HH:mm:ss')}
        </span>
      ),
    },
    {
      accessorKey: 'actorName',
      header: t('columns.actor'),
      cell: ({ row }) => (
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-text-primary">
            {row.original.actorName ?? 'System'}
          </div>
          {row.original.actorEmail ? (
            <div className="truncate font-mono text-[11px] text-text-secondary">
              {row.original.actorEmail}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      accessorKey: 'action',
      header: t('columns.action'),
      cell: ({ row }) => (
        <Badge variant="default" className="font-mono text-[11px]">
          {row.original.action}
        </Badge>
      ),
    },
    {
      accessorKey: 'entityType',
      header: t('columns.entity'),
      cell: ({ row }) => (
        <div className="font-mono text-xs">
          <span className="text-text-primary">{row.original.entityType}</span>
          <span className="ml-1.5 text-text-secondary">
            {row.original.entityId.slice(0, 8)}
          </span>
        </div>
      ),
    },
    {
      accessorKey: 'requestId',
      header: t('columns.requestId'),
      cell: ({ row }) => (
        <span className="font-mono text-xs text-text-secondary">
          {row.original.requestId ?? '-'}
        </span>
      ),
    },
  ];

  const items = auditQuery.data?.items ?? [];
  const pagination = auditQuery.data?.pagination;

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
  });

  return (
    <RoleGate
      allowedRoles={['ADMIN_SECURITY', 'TECH_LEAD']}
      fallback={
        <Card className="border-status-danger/40 bg-surface">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-status-danger">
              <ShieldAlert className="h-5 w-5" />
              {t('restrictedTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-text-secondary">{t('restrictedDesc')}</p>
          </CardContent>
        </Card>
      }
    >
      <div className="space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-text-primary">
            <ScrollText className="h-6 w-6 text-accent-primary" />
            {t('title')}
          </h1>
          <p className="text-sm text-text-secondary">{t('subtitle')}</p>
        </div>

        {/* URL-Synced Filter Bar */}
        <Card className="border-border-subtle bg-surface">
          <CardContent className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-6">
            <div className="space-y-1">
              <Label htmlFor="audit-actor" className="text-xs">
                {t('filters.actor')}
              </Label>
              <select
                id="audit-actor"
                value={filters.actorId}
                onChange={(e) =>
                  void setFilters({ actorId: e.target.value, page: 1 })
                }
                className="flex h-9 w-full rounded-md border border-border-subtle bg-elevated px-2.5 text-xs text-text-primary outline-none focus:border-accent-primary"
              >
                <option value="">{t('filters.allActors')}</option>
                {(membersQuery.data ?? []).map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="audit-action" className="text-xs">
                {t('filters.action')}
              </Label>
              <Input
                id="audit-action"
                value={filters.action}
                onChange={(e) =>
                  void setFilters({ action: e.target.value, page: 1 })
                }
                placeholder={t('filters.actionPlaceholder')}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="audit-entity" className="text-xs">
                {t('filters.entityType')}
              </Label>
              <select
                id="audit-entity"
                value={filters.entityType}
                onChange={(e) =>
                  void setFilters({ entityType: e.target.value, page: 1 })
                }
                className="flex h-9 w-full rounded-md border border-border-subtle bg-elevated px-2.5 text-xs text-text-primary outline-none focus:border-accent-primary"
              >
                <option value="">{t('filters.allEntities')}</option>
                {ENTITY_TYPES.map((entity) => (
                  <option key={entity} value={entity}>
                    {entity}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="audit-from" className="text-xs">
                {t('filters.from')}
              </Label>
              <Input
                id="audit-from"
                type="date"
                value={filters.from}
                onChange={(e) =>
                  void setFilters({ from: e.target.value, page: 1 })
                }
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="audit-to" className="text-xs">
                {t('filters.to')}
              </Label>
              <Input
                id="audit-to"
                type="date"
                value={filters.to}
                onChange={(e) =>
                  void setFilters({ to: e.target.value, page: 1 })
                }
                className="h-9 text-xs"
              />
            </div>

            <div className="flex items-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 w-full text-xs"
                onClick={() =>
                  void setFilters({
                    actorId: '',
                    action: '',
                    entityType: '',
                    from: '',
                    to: '',
                    page: 1,
                  })
                }
              >
                {t('filters.reset')}
              </Button>
            </div>
          </CardContent>
        </Card>

        {auditQuery.isError ? (
          <ErrorState
            error={auditQuery.error}
            onRetry={() => void auditQuery.refetch()}
          />
        ) : auditQuery.isLoading ? (
          <div className="space-y-2 rounded-xl border border-border-subtle bg-surface p-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title={t('emptyTitle')}
            description={t('emptyDesc')}
          />
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-border-subtle bg-surface">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border-subtle bg-elevated/50 text-xs text-text-secondary">
                  {table.getHeaderGroups().map((headerGroup) => (
                    <tr key={headerGroup.id}>
                      {headerGroup.headers.map((header) => (
                        <th key={header.id} className="px-3 py-2.5 font-medium">
                          {header.isPlaceholder
                            ? null
                            : flexRender(
                                header.column.columnDef.header,
                                header.getContext(),
                              )}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      tabIndex={0}
                      onClick={() => {
                        setSelectedLog(row.original);
                        setDrawerOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedLog(row.original);
                          setDrawerOpen(true);
                        }
                      }}
                      className="cursor-pointer transition-colors hover:bg-elevated/60"
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-3 py-2.5">
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pagination ? (
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span className="font-mono tabular-nums">
                  {tCommon('table.pageOf', {
                    page: pagination.page,
                    totalPages: pagination.totalPages,
                  })}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pagination.page <= 1}
                    onClick={() =>
                      void setFilters({
                        page: Math.max(1, pagination.page - 1),
                      })
                    }
                  >
                    {tCommon('actions.previous')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() =>
                      void setFilters({ page: pagination.page + 1 })
                    }
                  >
                    {tCommon('actions.next')}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Slide-over Drawer for Metadata & JSON Diff */}
        <Drawer.Root
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          direction="right"
        >
          <Drawer.Portal>
            <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60" />
            <Drawer.Content className="fixed inset-y-0 right-0 z-50 flex max-h-dvh w-full max-w-2xl flex-col border-l border-border-subtle bg-surface outline-none">
              <div className="flex items-center justify-between border-b border-border-subtle px-6 py-4">
                <div>
                  <Drawer.Title className="text-base font-semibold text-text-primary">
                    {t('drawer.title')}
                  </Drawer.Title>
                  {selectedLog ? (
                    <p className="font-mono text-xs text-accent-primary">
                      {selectedLog.action}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setDrawerOpen(false)}
                  aria-label={tCommon('actions.close')}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {selectedLog ? (
                <div className="flex-1 space-y-5 overflow-y-auto p-6">
                  <div className="grid grid-cols-1 gap-3 rounded-lg border border-border-subtle bg-elevated p-4 sm:grid-cols-2">
                    <div>
                      <div className="text-[11px] text-text-secondary">
                        {t('drawer.requestId')}
                      </div>
                      <div className="font-mono text-xs text-text-primary">
                        {selectedLog.requestId ?? '-'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-text-secondary">
                        {t('drawer.ipAddress')}
                      </div>
                      <div className="font-mono text-xs text-text-primary">
                        {selectedLog.ipAddress ?? '-'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-text-secondary">
                        {t('drawer.timestamp')}
                      </div>
                      <div className="font-mono text-xs tabular-nums text-text-primary">
                        {format(
                          new Date(selectedLog.createdAt),
                          'yyyy-MM-dd HH:mm:ss xxx',
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-text-secondary">
                        {t('drawer.actor')}
                      </div>
                      <div className="text-xs text-text-primary">
                        {selectedLog.actorName ?? 'System'} (
                        {selectedLog.actorEmail ?? '-'})
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-[11px] text-text-secondary">
                        {t('drawer.entity')}
                      </div>
                      <div className="font-mono text-xs text-text-primary">
                        {selectedLog.entityType} · {selectedLog.entityId}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                      {t('drawer.diffTitle')}
                    </h3>
                    <JsonDiffViewer
                      beforeState={selectedLog.beforeState}
                      afterState={selectedLog.afterState}
                      beforeLabel={t('drawer.beforeLabel')}
                      afterLabel={t('drawer.afterLabel')}
                    />
                  </div>
                </div>
              ) : null}
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      </div>
    </RoleGate>
  );
}

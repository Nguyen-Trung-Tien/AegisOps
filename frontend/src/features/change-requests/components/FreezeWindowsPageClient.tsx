'use client';

import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { RoleGate } from '@/components/shared/RoleGate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/routing';
import { useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import { addDays, format, startOfWeek } from 'date-fns';
import {
  CalendarClock,
  CalendarDays,
  List,
  Plus,
  Snowflake,
  Trash2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useMemo, useState } from 'react';
import {
  useChangeRequestsList,
  useDeleteFreezeWindow,
  useFreezeWindowsList,
} from '../api/change-requests-api';
import { FreezeWindowsModal } from './FreezeWindowsModal';

const VIEWS = ['timeline', 'list'] as const;

export function FreezeWindowsPageClient() {
  const t = useTranslations('freezeWindows');
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const [view, setView] = useQueryState(
    'view',
    parseAsStringLiteral(VIEWS).withDefault('timeline'),
  );
  const [modalOpen, setModalOpen] = useState(false);

  const freezeQuery = useFreezeWindowsList(workspaceId);
  const crsQuery = useChangeRequestsList({ workspaceId });
  const deleteMutation = useDeleteFreezeWindow(workspaceId);

  const weekDays = useMemo(() => {
    const start = startOfWeek(new Date(), { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, []);

  const freezeWindows = freezeQuery.data ?? [];
  const crs = crsQuery.data ?? [];

  if (freezeQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (freezeQuery.isError) {
    return (
      <ErrorState
        error={freezeQuery.error}
        onRetry={() => void freezeQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t('title')}
          </h1>
          <p className="text-sm text-text-secondary">{t('subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border-subtle bg-surface p-1">
            <button
              type="button"
              onClick={() => void setView('timeline')}
              className={cn(
                'flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium',
                view === 'timeline'
                  ? 'bg-accent-primary/15 text-accent-primary'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{t('views.timeline')}</span>
            </button>
            <button
              type="button"
              onClick={() => void setView('list')}
              className={cn(
                'flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium',
                view === 'list'
                  ? 'bg-accent-primary/15 text-accent-primary'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              <List className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{t('views.list')}</span>
            </button>
          </div>

          <RoleGate allowedRoles={['ADMIN_SECURITY', 'TECH_LEAD']}>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>{t('actions.newFreezeWindow')}</span>
            </Button>
          </RoleGate>
        </div>
      </div>

      {view === 'timeline' ? (
        <Card className="border-border-subtle bg-surface">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <CalendarClock
                className="h-4 w-4 text-status-warning"
                strokeWidth={1.75}
              />
              <span>{t('timelineTitle')}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-7">
              {weekDays.map((day) => {
                const dayStart = new Date(day);
                dayStart.setHours(0, 0, 0, 0);
                const dayEnd = new Date(day);
                dayEnd.setHours(23, 59, 59, 999);

                const dayFreezes = freezeWindows.filter(
                  (fw) =>
                    fw.isActive &&
                    new Date(fw.startAt) <= dayEnd &&
                    new Date(fw.endAt) >= dayStart,
                );
                const dayCrs = crs.filter(
                  (cr) =>
                    new Date(cr.scheduledStart) <= dayEnd &&
                    new Date(cr.scheduledEnd) >= dayStart,
                );

                return (
                  <div
                    key={day.toISOString()}
                    className="flex min-h-[180px] flex-col gap-2 rounded-lg border border-border-subtle bg-elevated p-2.5"
                  >
                    <div className="border-b border-border-subtle pb-1.5 font-mono text-xs font-semibold tabular-nums">
                      {format(day, 'EEE dd/MM')}
                    </div>

                    {dayFreezes.map((fw) => (
                      <div
                        key={fw.id}
                        className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[11px] text-amber-300"
                      >
                        <div className="flex items-center gap-1 font-medium">
                          <Snowflake className="h-3 w-3 shrink-0" />
                          <span className="truncate">{fw.name}</span>
                        </div>
                      </div>
                    ))}

                    {dayCrs.map((cr) => {
                      const hasConflict =
                        cr.type !== 'EMERGENCY' &&
                        dayFreezes.some(
                          (fw) =>
                            new Date(cr.scheduledStart) <= new Date(fw.endAt) &&
                            new Date(cr.scheduledEnd) >= new Date(fw.startAt),
                        );
                      return (
                        <Link
                          key={cr.id}
                          href={`/change-requests/${cr.id}`}
                          className={cn(
                            'rounded border px-2 py-1 text-[11px] transition-colors',
                            hasConflict
                              ? 'border-red-500 bg-red-500/15 text-red-300'
                              : 'border-border-strong bg-surface text-text-primary hover:border-accent-primary',
                          )}
                        >
                          <p className="font-mono text-[10px] font-semibold">
                            {cr.code}
                          </p>
                          <p className="truncate">{cr.title}</p>
                        </Link>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : freezeWindows.length === 0 ? (
        <EmptyState
          icon={Snowflake}
          title={t('emptyTitle')}
          description={t('emptyDescription')}
        />
      ) : (
        <div className="space-y-2">
          {freezeWindows.map((fw) => (
            <Card key={fw.id} className="border-border-subtle bg-surface">
              <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Snowflake
                      className="h-4 w-4 text-status-warning"
                      strokeWidth={1.75}
                    />
                    <span className="font-medium">{fw.name}</span>
                    <Badge variant={fw.isActive ? 'warning' : 'secondary'}>
                      {fw.isActive ? t('active') : t('inactive')}
                    </Badge>
                  </div>
                  <p className="font-mono text-xs text-text-secondary tabular-nums">
                    {new Date(fw.startAt).toLocaleString()} →{' '}
                    {new Date(fw.endAt).toLocaleString()}
                  </p>
                </div>
                <RoleGate allowedRoles={['ADMIN_SECURITY', 'TECH_LEAD']}>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-status-danger"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(fw.id)}
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </Button>
                </RoleGate>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {workspaceId ? (
        <FreezeWindowsModal
          open={modalOpen}
          onOpenChange={setModalOpen}
          workspaceId={workspaceId}
        />
      ) : null}
    </div>
  );
}

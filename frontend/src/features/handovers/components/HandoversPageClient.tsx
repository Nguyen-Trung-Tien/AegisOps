'use client';

import { RoleGate } from '@/components/shared/RoleGate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/routing';
import { useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import { ClipboardCheck, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { parseAsString, useQueryStates } from 'nuqs';
import { useEffect, useState } from 'react';
import { useHandoversList } from '../api/handovers-api';
import { CreateHandoverModal } from './CreateHandoverModal';
import { HandoverDetailPanel } from './HandoverDetailPanel';

export function HandoversPageClient() {
  const t = useTranslations('handovers');
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const [queryParams, setQueryParams] = useQueryStates({
    assetId: parseAsString.withDefault(''),
    selected: parseAsString.withDefault(''),
  });

  const [createOpen, setCreateOpen] = useState(Boolean(queryParams.assetId));

  useEffect(() => {
    if (queryParams.assetId) {
      setCreateOpen(true);
    }
  }, [queryParams.assetId]);

  const handoversQuery = useHandoversList(workspaceId);
  const handovers = handoversQuery.data ?? [];

  const activeHandover =
    handovers.find((h) => h.id === queryParams.selected) ??
    handovers[0] ??
    null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">
            {t('title')}
          </h1>
          <p className="mt-1 text-sm text-text-secondary">{t('subtitle')}</p>
        </div>

        <RoleGate allowedRoles={['ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER']}>
          <Button
            size="sm"
            onClick={() => setCreateOpen(true)}
            disabled={!workspaceId}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            {t('actions.newHandover')}
          </Button>
        </RoleGate>
      </div>

      {handoversQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-[10px] lg:col-span-4" />
          <Skeleton className="h-72 rounded-[10px] lg:col-span-8" />
        </div>
      ) : handovers.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[10px] border border-border-subtle bg-surface p-12 text-center text-sm text-text-secondary">
          <ClipboardCheck className="h-8 w-8 opacity-50" />
          <p>{t('empty')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Checklist Selector */}
          <div className="space-y-2 lg:col-span-4">
            {handovers.map((h) => {
              const isSelected = activeHandover?.id === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => void setQueryParams({ selected: h.id })}
                  className={cn(
                    'w-full rounded-[10px] border p-3.5 text-left transition-colors',
                    isSelected
                      ? 'border-accent-primary bg-accent-primary/10'
                      : 'border-border-subtle bg-surface hover:bg-elevated/60',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-text-primary">
                      {h.assetCode}
                    </span>
                    <Badge
                      variant={
                        h.status === 'COMPLETED'
                          ? 'success'
                          : h.assetCriticality === 'CRITICAL'
                            ? 'danger'
                            : 'secondary'
                      }
                    >
                      {h.status}
                    </Badge>
                  </div>
                  <p className="mt-1 truncate text-sm font-medium text-text-primary">
                    {h.assetName}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-xs text-text-secondary">
                    <span>
                      {h.fromUserName ?? h.fromUserId.slice(0, 8)} →{' '}
                      {h.toUserName ?? h.toUserId.slice(0, 8)}
                    </span>
                    <Link
                      href={`/handovers/${h.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium text-accent-primary hover:underline"
                    >
                      {t('workspace.open')}
                    </Link>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Detail & 5-Step State Machine */}
          <div className="lg:col-span-8">
            {activeHandover && workspaceId ? (
              <HandoverDetailPanel
                handover={activeHandover}
                workspaceId={workspaceId}
              />
            ) : null}
          </div>
        </div>
      )}

      {workspaceId ? (
        <CreateHandoverModal
          open={createOpen}
          onOpenChange={(open) => {
            setCreateOpen(open);
            if (!open && queryParams.assetId) {
              void setQueryParams({ assetId: null });
            }
          }}
          workspaceId={workspaceId}
          initialAssetId={queryParams.assetId || undefined}
          onCreated={(id) =>
            void setQueryParams({ selected: id, assetId: null })
          }
        />
      ) : null}
    </div>
  );
}

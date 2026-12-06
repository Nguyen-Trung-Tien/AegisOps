'use client';

import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { FormModal } from '@/components/shared/FormModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useAssetsList } from '@/features/assets/api/assets-api';
import { ApiClientError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import { AlertTriangle, Flame, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { parseAsString, useQueryState } from 'nuqs';
import { useState } from 'react';
import { toast } from 'sonner';
import { Drawer } from 'vaul';
import {
  type PirItem,
  useConvertPirActionToDebtMutation,
  useIncidentsList,
  useUpdatePirMutation,
} from '../api/incidents-api';

export function IncidentsPageClient() {
  const t = useTranslations('incidents');
  const tErrors = useTranslations('errors');
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const [statusFilter, setStatusFilter] = useQueryState(
    'status',
    parseAsString.withDefault(''),
  );
  const [selectedPir, setSelectedPir] = useState<PirItem | null>(null);
  const [rootCause, setRootCause] = useState('');
  const [impactSummary, setImpactSummary] = useState('');
  const [newActionTitle, setNewActionTitle] = useState('');

  const [convertItem, setConvertItem] = useState<{
    pirId: string;
    itemId: string;
    title: string;
    assetId: string;
  } | null>(null);
  const [debtPrUrl, setDebtPrUrl] = useState(
    'https://github.com/aegisops/core/pull/1',
  );
  const [debtHours, setDebtHours] = useState('8');

  const incidentsQuery = useIncidentsList(
    workspaceId,
    (statusFilter || undefined) as
      | 'OPEN'
      | 'IN_REVIEW'
      | 'RESOLVED'
      | undefined,
  );
  const assetsQuery = useAssetsList({ workspaceId, page: 1, limit: 100 });
  const updateMutation = useUpdatePirMutation(workspaceId);
  const convertMutation = useConvertPirActionToDebtMutation(workspaceId);

  const openDrawer = (pir: PirItem) => {
    setSelectedPir(pir);
    setRootCause(pir.rootCause);
    setImpactSummary(pir.impactSummary);
    setNewActionTitle('');
  };

  const handleSavePir = (nextStatus?: 'IN_REVIEW' | 'RESOLVED') => {
    if (!selectedPir) return;
    updateMutation.mutate(
      {
        pirId: selectedPir.id,
        status: nextStatus ?? selectedPir.status,
        rootCause,
        impactSummary,
        newActionItems: newActionTitle.trim()
          ? [{ title: newActionTitle.trim() }]
          : undefined,
      },
      {
        onSuccess: (updated) => {
          setSelectedPir(updated);
          setNewActionTitle('');
          toast.success(t('savedToast'));
        },
        onError: (err) => {
          const code =
            err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
          toast.error(tErrors.has(code) ? tErrors(code) : code);
        },
      },
    );
  };

  const handleConvertToDebt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertItem) return;
    convertMutation.mutate(
      {
        pirId: convertItem.pirId,
        itemId: convertItem.itemId,
        assetId: convertItem.assetId,
        title: convertItem.title,
        description: `Converted from PIR action item: ${convertItem.title}`,
        prUrl: debtPrUrl,
        principalHours: debtHours,
        interestRateWeekly: '0.1000',
      },
      {
        onSuccess: () => {
          toast.success(t('convertedToast'));
          setConvertItem(null);
        },
        onError: (err) => {
          const code =
            err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
          toast.error(tErrors.has(code) ? tErrors(code) : code);
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t('title')}
          </h1>
          <p className="text-sm text-text-secondary">{t('subtitle')}</p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => void setStatusFilter(e.target.value || null)}
          className="h-9 rounded-md border border-border-subtle bg-surface px-3 text-xs"
        >
          <option value="">{t('filters.all')}</option>
          <option value="OPEN">OPEN</option>
          <option value="IN_REVIEW">IN_REVIEW</option>
          <option value="RESOLVED">RESOLVED</option>
        </select>
      </div>

      {incidentsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : incidentsQuery.isError ? (
        <ErrorState
          error={incidentsQuery.error}
          onRetry={() => void incidentsQuery.refetch()}
        />
      ) : (incidentsQuery.data ?? []).length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title={t('emptyTitle')}
          description={t('emptyDescription')}
        />
      ) : (
        <div className="space-y-2">
          {(incidentsQuery.data ?? []).map((pir) => (
            <Card
              key={pir.id}
              onClick={() => openDrawer(pir)}
              className="cursor-pointer border-border-subtle bg-surface transition-colors hover:border-border-strong"
            >
              <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-accent-primary">
                      {pir.code}
                    </span>
                    <Badge variant="outline">{pir.sourceType}</Badge>
                    <Badge
                      variant={
                        pir.status === 'RESOLVED'
                          ? 'success'
                          : pir.status === 'IN_REVIEW'
                            ? 'warning'
                            : 'danger'
                      }
                    >
                      {pir.status}
                    </Badge>
                  </div>
                  <p className="font-medium">{pir.title}</p>
                </div>
                <span className="font-mono text-xs text-text-secondary tabular-nums">
                  {pir.actionItems.length} {t('actionItemsCount')}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* PIR Detail Slide-over Drawer */}
      <Drawer.Root
        open={Boolean(selectedPir)}
        onOpenChange={(open) => !open && setSelectedPir(null)}
        direction="right"
      >
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60" />
          <Drawer.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[520px] flex-col border-l border-border-subtle bg-surface p-6">
            <Drawer.Title className="text-lg font-semibold">
              {selectedPir?.code} — {selectedPir?.title}
            </Drawer.Title>

            <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1">
              <div className="space-y-1.5">
                <Label>{t('fields.rootCause')}</Label>
                <textarea
                  rows={3}
                  value={rootCause}
                  onChange={(e) => setRootCause(e.target.value)}
                  className="w-full rounded-md border border-border-subtle bg-elevated p-2.5 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label>{t('fields.impactSummary')}</Label>
                <textarea
                  rows={3}
                  value={impactSummary}
                  onChange={(e) => setImpactSummary(e.target.value)}
                  className="w-full rounded-md border border-border-subtle bg-elevated p-2.5 text-sm"
                />
              </div>

              <div className="space-y-2">
                <Label>{t('fields.actionItems')}</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder={t('fields.newActionPlaceholder')}
                    value={newActionTitle}
                    onChange={(e) => setNewActionTitle(e.target.value)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleSavePir()}
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                  </Button>
                </div>

                <div className="space-y-2">
                  {(selectedPir?.actionItems ?? []).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-elevated p-2.5 text-xs"
                    >
                      <span
                        className={cn(
                          'truncate',
                          item.status === 'CONVERTED_TO_DEBT' &&
                            'text-text-secondary line-through',
                        )}
                      >
                        {item.title}
                      </span>
                      {item.status === 'CONVERTED_TO_DEBT' ? (
                        <Badge variant="success">{t('convertedBadge')}</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 shrink-0 gap-1 text-[11px]"
                          onClick={() => {
                            if (!selectedPir) return;
                            setConvertItem({
                              pirId: selectedPir.id,
                              itemId: item.id,
                              title: item.title,
                              assetId:
                                selectedPir.assetId ??
                                assetsQuery.data?.items[0]?.id ??
                                '',
                            });
                          }}
                        >
                          <Flame className="h-3 w-3 text-status-warning" />
                          <span>{t('convertToDebt')}</span>
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2 border-t border-border-subtle pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleSavePir('IN_REVIEW')}
              >
                {t('actions.saveDraft')}
              </Button>
              <Button size="sm" onClick={() => handleSavePir('RESOLVED')}>
                {t('actions.resolve')}
              </Button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Convert to Tech Debt Modal */}
      <FormModal
        open={Boolean(convertItem)}
        onOpenChange={(open) => !open && setConvertItem(null)}
        title={t('convertModal.title')}
        description={t('convertModal.description')}
      >
        <form onSubmit={handleConvertToDebt} className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t('convertModal.asset')}</Label>
            <select
              value={convertItem?.assetId ?? ''}
              onChange={(e) =>
                setConvertItem((prev) =>
                  prev ? { ...prev, assetId: e.target.value } : null,
                )
              }
              className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm"
            >
              {(assetsQuery.data?.items ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>{t('convertModal.titleLabel')}</Label>
            <Input
              value={convertItem?.title ?? ''}
              onChange={(e) =>
                setConvertItem((prev) =>
                  prev ? { ...prev, title: e.target.value } : null,
                )
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>{t('convertModal.principalHours')}</Label>
              <Input
                value={debtHours}
                onChange={(e) => setDebtHours(e.target.value)}
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t('convertModal.prUrl')}</Label>
              <Input
                value={debtPrUrl}
                onChange={(e) => setDebtPrUrl(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConvertItem(null)}
            >
              {t('actions.cancel')}
            </Button>
            <Button type="submit" disabled={convertMutation.isPending}>
              {t('convertToDebt')}
            </Button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}

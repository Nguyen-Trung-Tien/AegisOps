'use client';

import { ErrorState } from '@/components/shared/ErrorState';
import { RoleGate } from '@/components/shared/RoleGate';
import { Button } from '@/components/ui/button';
import { useAssetsList } from '@/features/assets/api/assets-api';
import { useAuth } from '@/lib/auth/auth-context';
import { Flame, Play, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  type TechDebtItem,
  useRunCompounding,
  useTechDebtsList,
} from '../api/tech-debt-api';
import { CreateTechDebtModal } from './CreateTechDebtModal';
import { TechDebtDetailDrawer } from './TechDebtDetailDrawer';
import { TechDebtLedgerTable } from './TechDebtLedgerTable';
import { TechDebtSimulatorCard } from './TechDebtSimulatorCard';

export function TechDebtPageClient() {
  const t = useTranslations('techDebt');
  const tErrors = useTranslations('errors');
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const [selectedAssetId, setSelectedAssetId] = useQueryState('assetId', {
    defaultValue: '',
  });
  const [horizonWeeks, setHorizonWeeks] = useQueryState(
    'horizon',
    parseAsInteger.withDefault(8),
  );
  const [deepLinkDebtId, setDeepLinkDebtId] = useQueryState(
    'debtId',
    parseAsString.withDefault(''),
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<TechDebtItem | null>(null);

  const assetsQuery = useAssetsList({
    workspaceId,
    limit: 100,
  });

  const debtsQuery = useTechDebtsList({
    workspaceId,
    limit: 100,
  });

  const runCompoundingMutation = useRunCompounding(workspaceId);

  const assets = assetsQuery.data?.items ?? [];
  const debts = debtsQuery.data?.items ?? [];

  useEffect(() => {
    if (!selectedAssetId && assets.length > 0 && assets[0]) {
      void setSelectedAssetId(assets[0].id);
    }
  }, [assets, selectedAssetId, setSelectedAssetId]);

  useEffect(() => {
    if (deepLinkDebtId && debts.length > 0) {
      const target = debts.find((d) => d.id === deepLinkDebtId);
      if (target) {
        setSelectedEntry(target);
        void setDeepLinkDebtId(null);
      }
    }
  }, [deepLinkDebtId, debts, setDeepLinkDebtId]);

  const handleRunCompounding = async () => {
    try {
      const result = await runCompoundingMutation.mutateAsync({});
      toast.success(
        t('toasts.compoundingRun', { count: result.entriesCompounded }),
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  if (debtsQuery.isError) {
    return (
      <ErrorState
        error={debtsQuery.error}
        onRetry={() => void debtsQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-text-primary">
            <Flame className="h-6 w-6 text-status-warning" />
            {t('title')}
          </h1>
          <p className="text-sm text-text-secondary">{t('subtitle')}</p>
        </div>

        <div className="flex items-center gap-2">
          <RoleGate allowedRoles={['ADMIN_SECURITY']}>
            <Button
              variant="outline"
              disabled={runCompoundingMutation.isPending}
              onClick={handleRunCompounding}
            >
              <Play className="mr-1.5 h-4 w-4" />
              {t('actions.runCompounding')}
            </Button>
          </RoleGate>

          <Button
            onClick={() => setCreateOpen(true)}
            disabled={assets.length === 0}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            {t('actions.logDebt')}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <TechDebtSimulatorCard
          assets={assets}
          debts={debts}
          selectedAssetId={selectedAssetId}
          onSelectAssetId={(id) => void setSelectedAssetId(id)}
          horizonWeeks={Math.min(12, Math.max(1, horizonWeeks))}
          onHorizonWeeksChange={(w) => void setHorizonWeeks(w)}
        />

        <TechDebtLedgerTable
          items={debts}
          isLoading={debtsQuery.isLoading}
          onSelectEntry={(entry) => setSelectedEntry(entry)}
        />
      </div>

      <CreateTechDebtModal
        workspaceId={workspaceId}
        assets={assets}
        open={createOpen}
        onOpenChange={setCreateOpen}
      />

      <TechDebtDetailDrawer
        workspaceId={workspaceId}
        entry={selectedEntry}
        open={Boolean(selectedEntry)}
        onOpenChange={(open) => {
          if (!open) setSelectedEntry(null);
        }}
      />
    </div>
  );
}

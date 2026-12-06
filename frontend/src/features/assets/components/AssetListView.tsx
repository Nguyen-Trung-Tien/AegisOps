'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/routing';
import { cn } from '@/lib/utils';
import Decimal from 'decimal.js';
import {
  ArrowRightLeft,
  Cloud,
  Database,
  GitBranch,
  KeyRound,
  Server,
  ShieldAlert,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AssetItem } from '../api/assets-api';

const TYPE_ICONS: Record<AssetItem['type'], typeof Server> = {
  SERVICE: Server,
  REPO: GitBranch,
  DATABASE: Database,
  CLOUD_ACCOUNT: Cloud,
  SECRET_GROUP: KeyRound,
};

function getCriticalityVariant(
  criticality: AssetItem['criticality'],
): 'danger' | 'warning' | 'default' | 'secondary' {
  switch (criticality) {
    case 'CRITICAL':
      return 'danger';
    case 'HIGH':
      return 'warning';
    case 'MEDIUM':
      return 'default';
    default:
      return 'secondary';
  }
}

export function AssetListView({
  items,
  isLoading,
}: {
  items: AssetItem[];
  isLoading: boolean;
}) {
  const t = useTranslations('assets');

  if (isLoading) {
    return (
      <div className="space-y-2 rounded-[10px] border border-border-subtle bg-surface p-4">
        {['sk-1', 'sk-2', 'sk-3', 'sk-4', 'sk-5'].map((sk) => (
          <Skeleton key={sk} className="h-12 w-full rounded-md" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-[10px] border border-border-subtle bg-surface p-10 text-center text-sm text-text-secondary">
        {t('empty')}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[10px] border border-border-subtle bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border-subtle bg-elevated/50 text-xs font-medium uppercase tracking-wider text-text-secondary">
              <th className="px-3 py-2.5">{t('table.code')}</th>
              <th className="px-3 py-2.5">{t('table.nameAndType')}</th>
              <th className="px-3 py-2.5">{t('table.criticality')}</th>
              <th className="px-3 py-2.5">{t('table.status')}</th>
              <th className="px-3 py-2.5">{t('table.debtProgress')}</th>
              <th className="px-3 py-2.5">{t('table.owners')}</th>
              <th className="px-3 py-2.5 text-right">{t('table.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {items.map((asset) => {
              const TypeIcon = TYPE_ICONS[asset.type];
              const current = new Decimal(asset.currentDebtHours);
              const ceiling = new Decimal(asset.debtCeilingHours);
              const rawPct = ceiling.gt(0)
                ? current.div(ceiling).mul(100).toNumber()
                : 0;
              const clampedPct = Math.min(100, Math.max(0, rawPct));
              const isFrozen = asset.status === 'FROZEN_FOR_REFACTOR';

              return (
                <tr
                  key={asset.id}
                  className="transition-colors hover:bg-elevated/40"
                >
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold text-text-primary">
                    {asset.code}
                  </td>
                  <td className="max-w-[180px] px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-elevated text-text-secondary">
                        <TypeIcon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-text-primary">
                          {asset.name}
                        </p>
                        <p className="text-xs text-text-secondary">
                          {t(`types.${asset.type}`)}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge variant={getCriticalityVariant(asset.criticality)}>
                      {t(`criticality.${asset.criticality}`)}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                        isFrozen
                          ? 'bg-status-danger/15 text-status-danger'
                          : 'bg-status-active/15 text-status-active',
                      )}
                    >
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          isFrozen ? 'bg-status-danger' : 'bg-status-active',
                        )}
                      />
                      {t(`status.${asset.status}`)}
                    </span>
                  </td>
                  <td className="min-w-[120px] px-3 py-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                        <span className="text-text-primary">
                          {asset.currentDebtHours}h
                        </span>
                        <span className="text-text-secondary">
                          / {asset.debtCeilingHours}h
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            clampedPct >= 100
                              ? 'bg-status-danger'
                              : clampedPct >= 75
                                ? 'bg-status-warning'
                                : 'bg-status-active',
                          )}
                          style={{ width: `${clampedPct}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1 text-xs">
                      <span className="text-text-primary">
                        {t('table.primary')}:{' '}
                        {asset.primaryOwnerName ??
                          asset.primaryOwnerId.slice(0, 8)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-text-secondary">
                          {t('table.backup')}:{' '}
                          {asset.backupOwnerName ?? t('table.noBackup')}
                        </span>
                        {asset.isSpof ? (
                          <Badge variant="danger" className="gap-1 px-1.5 py-0">
                            <ShieldAlert className="h-3 w-3" />
                            {t('table.spofBadge')}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1">
                      <Button asChild variant="ghost" size="sm">
                        <Link href={`/assets/${asset.id}`}>
                          {t('actions.view360')}
                        </Link>
                      </Button>
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/handovers?assetId=${asset.id}`}>
                          <ArrowRightLeft className="mr-1.5 h-3.5 w-3.5" />
                          {t('actions.initiateHandover')}
                        </Link>
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

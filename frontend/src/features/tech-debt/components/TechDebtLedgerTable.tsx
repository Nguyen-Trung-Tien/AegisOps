'use client';

import { DataTable } from '@/components/shared/DataTable';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { ColumnDef } from '@tanstack/react-table';
import Decimal from 'decimal.js';
import { ExternalLink } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import type { TechDebtItem } from '../api/tech-debt-api';

interface TechDebtLedgerTableProps {
  items: TechDebtItem[];
  isLoading: boolean;
  onSelectEntry: (entry: TechDebtItem) => void;
}

function getStatusVariant(status: TechDebtItem['status']) {
  switch (status) {
    case 'OPEN':
      return 'danger';
    case 'PAYING_OFF':
      return 'warning';
    case 'PAID':
      return 'success';
    case 'WAIVED':
      return 'secondary';
  }
}

export function TechDebtLedgerTable({
  items,
  isLoading,
  onSelectEntry,
}: TechDebtLedgerTableProps) {
  const t = useTranslations('techDebt');

  const columns = useMemo<ColumnDef<TechDebtItem>[]>(
    () => [
      {
        accessorKey: 'title',
        header: t('table.title'),
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => onSelectEntry(row.original)}
            className="max-w-[280px] truncate text-left font-medium text-text-primary hover:text-accent-primary hover:underline"
          >
            {row.original.title}
          </button>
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
        accessorKey: 'principalHours',
        header: t('table.principal'),
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums text-text-secondary">
            {row.original.principalHours}h
          </span>
        ),
      },
      {
        accessorKey: 'weeklyInterestRate',
        header: t('table.rate'),
        cell: ({ row }) => {
          const pct = new Decimal(row.original.weeklyInterestRate)
            .mul(100)
            .toFixed(2);
          return (
            <span className="font-mono text-xs tabular-nums text-text-secondary">
              {pct}%
            </span>
          );
        },
      },
      {
        accessorKey: 'accruedHours',
        header: t('table.accrued'),
        cell: ({ row }) => (
          <span className="font-mono text-sm font-bold tabular-nums text-text-primary">
            {row.original.accruedHours}h
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: t('table.status'),
        cell: ({ row }) => (
          <Badge variant={getStatusVariant(row.original.status)}>
            {t(`status.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'prLink',
        header: t('table.prLink'),
        cell: ({ row }) => {
          const targetUrl = row.original.refactorPrUrl || row.original.prUrl;
          return (
            <a
              href={targetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-accent-primary hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              {row.original.refactorPrUrl
                ? t('actions.viewRefactorPr')
                : t('actions.viewPr')}
              <ExternalLink className="h-3 w-3" />
            </a>
          );
        },
      },
    ],
    [onSelectEntry, t],
  );

  return (
    <Card className="col-span-12 border-border-subtle bg-surface">
      <CardContent className="pt-4">
        <DataTable
          columns={columns}
          data={items}
          isLoading={isLoading}
          searchPlaceholder={t('filters.searchPlaceholder')}
          pageSize={10}
        />
      </CardContent>
    </Card>
  );
}

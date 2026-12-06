'use client';

import { RoleGate } from '@/components/shared/RoleGate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import {
  GitFork,
  List,
  Network,
  Plus,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import {
  parseAsBoolean,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from 'nuqs';
import { useState } from 'react';
import {
  type AssetItem,
  useAssetGraph,
  useAssetsList,
} from '../api/assets-api';
import { AssetListView } from './AssetListView';
import { BlastRadiusGraph } from './BlastRadiusGraph';
import { CreateAssetModal } from './CreateAssetModal';
import { CreateDependencyModal } from './CreateDependencyModal';

const TAB_VALUES = ['list', 'graph'] as const;

export function AssetsPageClient() {
  const t = useTranslations('assets');
  const { activeWorkspace } = useAuth();
  const shouldReduceMotion = useReducedMotion();

  const [createOpen, setCreateOpen] = useState(false);
  const [depOpen, setDepOpen] = useState(false);

  const [filters, setFilters] = useQueryStates({
    tab: parseAsStringLiteral(TAB_VALUES).withDefault('list'),
    search: parseAsString.withDefault(''),
    status: parseAsString.withDefault(''),
    criticality: parseAsString.withDefault(''),
    spofOnly: parseAsBoolean.withDefault(false),
  });

  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const listQuery = useAssetsList({
    workspaceId,
    search: filters.search || undefined,
    status: (filters.status || undefined) as AssetItem['status'] | undefined,
    criticality: (filters.criticality || undefined) as
      | AssetItem['criticality']
      | undefined,
    spofOnly: filters.spofOnly,
    page: 1,
    limit: 50,
  });

  const graphQuery = useAssetGraph(
    filters.tab === 'graph' || depOpen ? workspaceId : undefined,
  );

  const springTransition = shouldReduceMotion
    ? { duration: 0.01 }
    : { type: 'spring' as const, stiffness: 380, damping: 32 };

  return (
    <div className="space-y-4">
      {/* PageHeader */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">
            {t('title')}
          </h1>
          <p className="mt-1 text-sm text-text-secondary">{t('subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented Tabs with motion layoutId */}
          <div className="inline-flex items-center rounded-lg border border-border-subtle bg-surface p-1">
            <button
              type="button"
              onClick={() => void setFilters({ tab: 'list' })}
              className={cn(
                'relative flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                filters.tab === 'list'
                  ? 'text-text-primary'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              {filters.tab === 'list' ? (
                <motion.span
                  layoutId="assets-tab"
                  transition={springTransition}
                  className="absolute inset-0 rounded-md bg-elevated shadow-sm"
                />
              ) : null}
              <List className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{t('tabs.list')}</span>
            </button>

            <button
              type="button"
              onClick={() => void setFilters({ tab: 'graph' })}
              className={cn(
                'relative flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                filters.tab === 'graph'
                  ? 'text-text-primary'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              {filters.tab === 'graph' ? (
                <motion.span
                  layoutId="assets-tab"
                  transition={springTransition}
                  className="absolute inset-0 rounded-md bg-elevated shadow-sm"
                />
              ) : null}
              <Network className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{t('tabs.graph')}</span>
            </button>
          </div>

          <RoleGate allowedRoles={['ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER']}>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDepOpen(true)}
              disabled={!workspaceId}
            >
              <GitFork className="mr-1.5 h-3.5 w-3.5" />
              {t('actions.addDependency')}
            </Button>
            <Button
              size="sm"
              onClick={() => setCreateOpen(true)}
              disabled={!workspaceId}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              {t('actions.newAsset')}
            </Button>
          </RoleGate>
        </div>
      </div>

      {/* Filter Bar synced with URL via nuqs */}
      {filters.tab === 'list' ? (
        <div className="flex flex-wrap items-center gap-3 rounded-[10px] border border-border-subtle bg-surface p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-text-secondary" />
            <Input
              value={filters.search}
              onChange={(e) =>
                void setFilters({ search: e.target.value || null })
              }
              placeholder={t('filters.searchPlaceholder')}
              className="pl-8"
            />
          </div>

          <select
            value={filters.status}
            onChange={(e) =>
              void setFilters({ status: e.target.value || null })
            }
            className="h-9 rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary"
          >
            <option value="">{t('filters.allStatuses')}</option>
            <option value="ACTIVE">{t('status.ACTIVE')}</option>
            <option value="FROZEN_FOR_REFACTOR">
              {t('status.FROZEN_FOR_REFACTOR')}
            </option>
          </select>

          <select
            value={filters.criticality}
            onChange={(e) =>
              void setFilters({ criticality: e.target.value || null })
            }
            className="h-9 rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary"
          >
            <option value="">{t('filters.allCriticalities')}</option>
            <option value="CRITICAL">{t('criticality.CRITICAL')}</option>
            <option value="HIGH">{t('criticality.HIGH')}</option>
            <option value="MEDIUM">{t('criticality.MEDIUM')}</option>
            <option value="LOW">{t('criticality.LOW')}</option>
          </select>

          <button
            type="button"
            onClick={() => void setFilters({ spofOnly: !filters.spofOnly })}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors',
              filters.spofOnly
                ? 'border-status-danger bg-status-danger/15 text-status-danger'
                : 'border-border-subtle bg-elevated text-text-secondary hover:text-text-primary',
            )}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {t('filters.spofOnly')}
          </button>
        </div>
      ) : null}

      {/* Main Tab View */}
      {filters.tab === 'list' ? (
        <AssetListView
          items={listQuery.data?.items ?? []}
          isLoading={listQuery.isLoading}
        />
      ) : (
        <BlastRadiusGraph
          assets={graphQuery.data?.nodes ?? []}
          dependencies={graphQuery.data?.edges ?? []}
          isLoading={graphQuery.isLoading}
        />
      )}

      {workspaceId ? (
        <>
          <CreateAssetModal
            open={createOpen}
            onOpenChange={setCreateOpen}
            workspaceId={workspaceId}
          />
          <CreateDependencyModal
            open={depOpen}
            onOpenChange={setDepOpen}
            workspaceId={workspaceId}
            assets={graphQuery.data?.nodes ?? listQuery.data?.items ?? []}
          />
        </>
      ) : null}
    </div>
  );
}

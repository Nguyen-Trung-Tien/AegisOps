'use client';

import { StatusPulse } from '@/components/shared/motion';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import type { AssetItem } from '@/features/assets/api/assets-api';
import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { Flame, ShieldAlert, TrendingUp } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TechDebtItem } from '../api/tech-debt-api';
import { simulateAssetDebt } from '../domain/debt-simulator';

interface TechDebtSimulatorCardProps {
  assets: AssetItem[];
  debts: TechDebtItem[];
  selectedAssetId: string;
  onSelectAssetId: (assetId: string) => void;
  horizonWeeks: number;
  onHorizonWeeksChange: (weeks: number) => void;
}

export function TechDebtSimulatorCard({
  assets,
  debts,
  selectedAssetId,
  onSelectAssetId,
  horizonWeeks,
  onHorizonWeeksChange,
}: TechDebtSimulatorCardProps) {
  const t = useTranslations('techDebt.simulator');

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedAssetId) ?? assets[0] ?? null,
    [assets, selectedAssetId],
  );

  const assetDebts = useMemo(() => {
    if (!selectedAsset) return [];
    return debts.filter((d) => d.assetId === selectedAsset.id);
  }, [debts, selectedAsset]);

  const simulation = useMemo(() => {
    if (!selectedAsset) {
      return null;
    }
    return simulateAssetDebt({
      entries: assetDebts,
      assetCurrentDebtHours: selectedAsset.currentDebtHours,
      debtCeilingHours: selectedAsset.debtCeilingHours,
      horizonWeeks,
    });
  }, [selectedAsset, assetDebts, horizonWeeks]);

  const ceilingRatioOffset = useMemo(() => {
    if (!simulation || simulation.points.length === 0) return 1;
    const maxVal = Math.max(
      ...simulation.points.map((p) => p.projectedHours),
      Number(simulation.ceilingFormatted),
    );
    const minVal = Math.min(...simulation.points.map((p) => p.projectedHours));
    if (maxVal <= minVal) return 1;
    const ceilingVal = Number(simulation.ceilingFormatted);
    if (maxVal <= ceilingVal) return 1;
    if (minVal >= ceilingVal) return 0;
    return (maxVal - ceilingVal) / (maxVal - minVal);
  }, [simulation]);

  const freezeText = useMemo(() => {
    if (!simulation) return '--';
    if (simulation.freezeWeek === 0) return t('alreadyFrozen');
    if (simulation.freezeWeek === null || !simulation.projectedFreezeDate) {
      return t('noFreezeInWindow', { weeks: horizonWeeks });
    }
    const dateStr = simulation.projectedFreezeDate.toISOString().slice(0, 10);
    return t('freezeInWeeks', { week: simulation.freezeWeek, date: dateStr });
  }, [simulation, horizonWeeks, t]);

  return (
    <Card className="col-span-12 border-border-subtle bg-surface">
      <CardHeader className="flex flex-row items-center justify-between gap-4 pb-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-text-primary">
            <TrendingUp className="h-4 w-4 text-accent-primary" />
            {t('title')}
          </CardTitle>
          <p className="text-xs text-text-secondary">{t('subtitle')}</p>
        </div>
        <AnimatePresence mode="popLayout">
          {selectedAsset ? (
            <motion.div
              key={`${selectedAsset.id}-${selectedAsset.status}`}
              initial={{ x: 12, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 12, opacity: 0 }}
              transition={SPRING_SNAPPY}
            >
              <Badge
                variant={
                  selectedAsset.status === 'FROZEN_FOR_REFACTOR'
                    ? 'danger'
                    : 'success'
                }
                className="gap-1.5 font-mono text-xs"
              >
                {selectedAsset.status === 'FROZEN_FOR_REFACTOR' ? (
                  <StatusPulse variant="frozen" />
                ) : null}
                <span>
                  {selectedAsset.code} · {selectedAsset.status}
                </span>
              </Badge>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </CardHeader>

      <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between gap-4 lg:col-span-4">
          <div className="space-y-2">
            <Label htmlFor="sim-asset-select">{t('selectAsset')}</Label>
            <select
              id="sim-asset-select"
              value={selectedAsset?.id ?? ''}
              onChange={(e) => onSelectAssetId(e.target.value)}
              className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-primary"
            >
              {assets.length === 0 ? (
                <option value="">{t('noAssets')}</option>
              ) : (
                assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.code} — {asset.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
            <div className="rounded-lg border border-border-subtle bg-elevated/60 p-3">
              <div className="text-xs text-text-secondary">
                {t('currentDebt')}
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-text-primary">
                {simulation ? `${simulation.currentDebtFormatted}h` : '--'}
              </div>
            </div>

            <div className="rounded-lg border border-border-subtle bg-elevated/60 p-3">
              <div className="text-xs text-text-secondary">
                {t('debtCeiling')}
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-text-primary">
                {simulation ? `${simulation.ceilingFormatted}h` : '--'}
              </div>
            </div>

            <div
              className={cn(
                'rounded-lg border p-3 transition-colors duration-200',
                simulation?.freezeWeek !== null
                  ? 'border-status-danger/40 bg-status-danger/10'
                  : 'border-border-subtle bg-elevated/60',
              )}
            >
              <div className="flex items-center justify-between gap-1.5 text-xs text-text-secondary">
                <span className="flex items-center gap-1.5">
                  {simulation?.freezeWeek !== null ? (
                    <ShieldAlert className="h-3.5 w-3.5 text-status-danger" />
                  ) : (
                    <Flame className="h-3.5 w-3.5 text-status-warning" />
                  )}
                  {t('projectedFreeze')}
                </span>
                <AnimatePresence>
                  {simulation?.freezeWeek !== null ? (
                    <motion.span
                      key="sim-frozen-badge"
                      initial={{ x: 12, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      exit={{ x: 12, opacity: 0 }}
                      transition={SPRING_SNAPPY}
                      className="inline-flex items-center gap-1 rounded bg-status-danger/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-status-danger"
                    >
                      <StatusPulse variant="frozen" className="h-1.5 w-1.5" />
                      FROZEN
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </div>
              <div
                className={cn(
                  'mt-1 font-mono text-sm font-semibold tabular-nums',
                  simulation?.freezeWeek !== null
                    ? 'text-status-danger'
                    : 'text-status-active',
                )}
              >
                {freezeText}
              </div>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-border-subtle bg-elevated/40 p-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="sim-horizon-slider" className="text-xs">
                {t('horizonLabel')}
              </Label>
              <span className="font-mono text-xs font-semibold tabular-nums text-accent-primary">
                {t('weeksCount', { weeks: horizonWeeks })}
              </span>
            </div>
            <input
              id="sim-horizon-slider"
              type="range"
              min={1}
              max={12}
              step={1}
              value={horizonWeeks}
              onChange={(e) => onHorizonWeeksChange(Number(e.target.value))}
              className="w-full accent-accent-primary"
            />
            <div className="flex justify-between font-mono text-[10px] text-text-secondary">
              <span>1w</span>
              <span>4w</span>
              <span>8w</span>
              <span>12w</span>
            </div>
          </div>
        </div>

        <div className="bg-dot-grid h-[220px] w-full rounded-lg border border-border-subtle bg-canvas/70 p-3 lg:col-span-8">
          {simulation ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={simulation.points}
                margin={{ top: 14, right: 16, left: 0, bottom: 4 }}
              >
                <defs>
                  <linearGradient
                    id="debtCeilingGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#EF4444" stopOpacity={0.55} />
                    <stop
                      offset={`${Math.round(ceilingRatioOffset * 100)}%`}
                      stopColor="#EF4444"
                      stopOpacity={0.25}
                    />
                    <stop
                      offset={`${Math.round(ceilingRatioOffset * 100)}%`}
                      stopColor="#3B82F6"
                      stopOpacity={0.35}
                    />
                    <stop
                      offset="100%"
                      stopColor="#3B82F6"
                      stopOpacity={0.05}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.06)"
                />
                <XAxis
                  dataKey="week"
                  tickFormatter={(w) => t('weekAxisLabel', { week: w })}
                  stroke="#A1A1AA"
                  fontSize={11}
                  tickLine={false}
                />
                <YAxis
                  stroke="#A1A1AA"
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(v) => `${v}h`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#18181B',
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value) => [
                    `${Number(value).toFixed(2)}h`,
                    t('projectedDebtLabel'),
                  ]}
                  labelFormatter={(week) =>
                    t('weekAxisLabel', { week: String(week) })
                  }
                />
                <ReferenceLine
                  y={Number(simulation.ceilingFormatted)}
                  stroke="#EF4444"
                  strokeDasharray="5 5"
                  strokeWidth={1.5}
                  label={{
                    value: t('ceilingLine', {
                      hours: simulation.ceilingFormatted,
                    }),
                    position: 'insideTopRight',
                    fill: '#EF4444',
                    fontSize: 11,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="projectedHours"
                  stroke={
                    simulation.freezeWeek !== null ? '#EF4444' : '#3B82F6'
                  }
                  strokeWidth={2}
                  fill="url(#debtCeilingGradient)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

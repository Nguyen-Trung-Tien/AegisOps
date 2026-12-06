import Decimal from 'decimal.js';
import type { TechDebtItem } from '../api/tech-debt-api';

export interface DebtProjectionPoint {
  week: number;
  projectedHours: number;
  projectedHoursFormatted: string;
  ceilingHours: number;
  isAboveCeiling: boolean;
}

export interface DebtSimulationResult {
  points: DebtProjectionPoint[];
  currentDebtFormatted: string;
  ceilingFormatted: string;
  freezeWeek: number | null;
  projectedFreezeDate: Date | null;
}

/**
 * Computes live 0..horizonWeeks compounding projection for an asset's active debt entries
 * using decimal.js (ROUND_HALF_UP, 2 decimal places).
 */
export function simulateAssetDebt(params: {
  entries: TechDebtItem[];
  assetCurrentDebtHours: string;
  debtCeilingHours: string;
  horizonWeeks: number;
  now?: Date;
}): DebtSimulationResult {
  const ceiling = new Decimal(
    params.debtCeilingHours || '1.00',
  ).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const activeEntries = params.entries.filter(
    (e) => e.status === 'OPEN' || e.status === 'PAYING_OFF',
  );

  // Track each open entry's running balance independently for exact weekly compounding
  let balances = activeEntries.map((e) => ({
    amount: new Decimal(e.accruedHours).toDecimalPlaces(
      2,
      Decimal.ROUND_HALF_UP,
    ),
    rate: new Decimal(e.weeklyInterestRate),
  }));

  const initialTotal =
    balances.length > 0
      ? balances
          .reduce((acc, b) => acc.plus(b.amount), new Decimal('0.00'))
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      : new Decimal(params.assetCurrentDebtHours || '0.00').toDecimalPlaces(
          2,
          Decimal.ROUND_HALF_UP,
        );

  const ceilingNum = ceiling.toNumber();
  const points: DebtProjectionPoint[] = [
    {
      week: 0,
      projectedHours: initialTotal.toNumber(),
      projectedHoursFormatted: initialTotal.toFixed(2),
      ceilingHours: ceilingNum,
      isAboveCeiling: initialTotal.gte(ceiling),
    },
  ];

  let freezeWeek: number | null = initialTotal.gte(ceiling) ? 0 : null;

  for (let week = 1; week <= params.horizonWeeks; week += 1) {
    balances = balances.map((b) => {
      const interest = b.amount
        .mul(b.rate)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      return {
        amount: b.amount
          .plus(interest)
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP),
        rate: b.rate,
      };
    });

    const weekTotal =
      balances.length > 0
        ? balances
            .reduce((acc, b) => acc.plus(b.amount), new Decimal('0.00'))
            .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        : initialTotal;

    const isAbove = weekTotal.gte(ceiling);
    if (isAbove && freezeWeek === null) {
      freezeWeek = week;
    }

    points.push({
      week,
      projectedHours: weekTotal.toNumber(),
      projectedHoursFormatted: weekTotal.toFixed(2),
      ceilingHours: ceilingNum,
      isAboveCeiling: isAbove,
    });
  }

  let projectedFreezeDate: Date | null = null;
  if (freezeWeek !== null) {
    const base = params.now ? new Date(params.now) : new Date();
    projectedFreezeDate = new Date(
      base.getTime() + freezeWeek * 7 * 24 * 60 * 60 * 1000,
    );
  }

  return {
    points,
    currentDebtFormatted: initialTotal.toFixed(2),
    ceilingFormatted: ceiling.toFixed(2),
    freezeWeek,
    projectedFreezeDate,
  };
}

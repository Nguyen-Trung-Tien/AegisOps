import Decimal from 'decimal.js';

export type AssetCriticalityValue = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type AssetTypeValue =
  | 'SERVICE'
  | 'REPO'
  | 'DATABASE'
  | 'CLOUD_ACCOUNT'
  | 'SECRET_GROUP';
export type AssetStatusValue =
  | 'ACTIVE'
  | 'FROZEN_FOR_REFACTOR'
  | 'DECOMMISSIONED';
export type DependencyTypeValue = 'HARD' | 'SOFT';

export const SPOF_MAX_BACKUP_AGE_DAYS = 90;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function computeIsSpof(
  criticality: AssetCriticalityValue,
  backupOwnerId: string | null | undefined,
  lastBackupVerifiedAt: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  if (criticality !== 'CRITICAL' && criticality !== 'HIGH') {
    return false;
  }

  if (!backupOwnerId) {
    return true;
  }

  if (!lastBackupVerifiedAt) {
    return true;
  }

  const ageMs = now.getTime() - lastBackupVerifiedAt.getTime();
  return ageMs > SPOF_MAX_BACKUP_AGE_DAYS * MS_PER_DAY;
}

export interface DependencyEdge {
  sourceAssetId: string;
  targetAssetId: string;
}

export function wouldCreateCycle(
  existingEdges: ReadonlyArray<DependencyEdge>,
  sourceAssetId: string,
  targetAssetId: string,
): boolean {
  if (sourceAssetId === targetAssetId) {
    return true;
  }

  const adjacency = new Map<string, string[]>();
  for (const edge of existingEdges) {
    const list = adjacency.get(edge.sourceAssetId);
    if (list) {
      list.push(edge.targetAssetId);
    } else {
      adjacency.set(edge.sourceAssetId, [edge.targetAssetId]);
    }
  }

  const visited = new Set<string>();
  const queue: string[] = [targetAssetId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === sourceAssetId) {
      return true;
    }
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);

    const neighbors = adjacency.get(current);
    if (neighbors) {
      for (const next of neighbors) {
        if (!visited.has(next)) {
          queue.push(next);
        }
      }
    }
  }

  return false;
}

export function computeDebtRatioPercent(
  currentDebtHours: string,
  debtCeilingHours: string,
): string {
  const current = new Decimal(currentDebtHours);
  const ceiling = new Decimal(debtCeilingHours);
  if (ceiling.lte(0)) {
    return '0.00';
  }
  return current
    .div(ceiling)
    .mul(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    .toFixed(2);
}

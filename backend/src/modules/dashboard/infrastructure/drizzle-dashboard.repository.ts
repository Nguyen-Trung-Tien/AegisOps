import { Inject, Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { and, desc, eq, gt, isNull, ne, or, lt, sql } from 'drizzle-orm';
import { DRIZZLE_DB, type DrizzleDb } from '@/infrastructure/database/database.module';
import {
  accessGrants,
  changeRequests,
  techAssets,
  users,
} from '@/infrastructure/database/schema';
import type { DashboardRepositoryPort } from '../application/ports/dashboard.repository.port';
import type {
  DashboardSummary,
  PendingCrSummary,
  SpofAlertSummary,
} from '../domain/dashboard.types';

@Injectable()
export class DrizzleDashboardRepository implements DashboardRepositoryPort {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async getSummary(workspaceId: string): Promise<DashboardSummary> {
    const spofCutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const spofCutoffIso = spofCutoff.toISOString();
    const nowIso = new Date().toISOString();

    const [aggregateRows, pendingCrRows, spofAlertRows] = await Promise.all([
      this.db.execute(sql`
        SELECT
          COALESCE((
            SELECT SUM(${techAssets.currentDebtHours})
            FROM ${techAssets}
            WHERE ${techAssets.workspaceId} = ${workspaceId}
              AND ${techAssets.deletedAt} IS NULL
              AND ${techAssets.status} <> 'DECOMMISSIONED'
          ), 0)::text AS total_debt_hours,
          COALESCE((
            SELECT COUNT(*)::int
            FROM ${techAssets}
            WHERE ${techAssets.workspaceId} = ${workspaceId}
              AND ${techAssets.deletedAt} IS NULL
              AND ${techAssets.status} = 'FROZEN_FOR_REFACTOR'
          ), 0)::int AS frozen_assets_count,
          COALESCE((
            SELECT COUNT(*)::int
            FROM ${techAssets}
            WHERE ${techAssets.workspaceId} = ${workspaceId}
              AND ${techAssets.deletedAt} IS NULL
              AND ${techAssets.status} <> 'DECOMMISSIONED'
              AND ${techAssets.criticality} IN ('CRITICAL', 'HIGH')
              AND (
                ${techAssets.backupOwnerId} IS NULL
                OR ${techAssets.lastBackupVerifiedAt} IS NULL
                OR ${techAssets.lastBackupVerifiedAt} < ${spofCutoffIso}::timestamptz
              )
          ), 0)::int AS spof_assets_count,
          COALESCE((
            SELECT COUNT(*)::int
            FROM ${changeRequests}
            WHERE ${changeRequests.workspaceId} = ${workspaceId}
              AND ${changeRequests.status} = 'PENDING_APPROVAL'
          ), 0)::int AS pending_crs_count,
          COALESCE((
            SELECT COUNT(*)::int
            FROM ${accessGrants}
            WHERE ${accessGrants.workspaceId} = ${workspaceId}
              AND ${accessGrants.status} = 'ACTIVE'
              AND ${accessGrants.expiresAt} > ${nowIso}::timestamptz
          ), 0)::int AS active_jit_grants_count,
          COALESCE((
            SELECT COUNT(*)::int
            FROM ${accessGrants}
            WHERE ${accessGrants.workspaceId} = ${workspaceId}
              AND ${accessGrants.status} = 'ACTIVE'
              AND ${accessGrants.grantType} = 'BREAK_GLASS'
              AND ${accessGrants.expiresAt} > ${nowIso}::timestamptz
          ), 0)::int AS active_break_glass_count
      `),
      this.db
        .select({
          id: changeRequests.id,
          code: changeRequests.code,
          title: changeRequests.title,
          type: changeRequests.type,
          isRefactorOnly: changeRequests.isRefactorOnly,
          status: changeRequests.status,
          assetId: changeRequests.assetId,
          assetCode: techAssets.code,
          assetStatus: techAssets.status,
          scheduledStart: changeRequests.scheduledStart,
          scheduledEnd: changeRequests.scheduledEnd,
          createdBy: changeRequests.createdBy,
          createdByName: users.fullName,
          createdAt: changeRequests.createdAt,
        })
        .from(changeRequests)
        .innerJoin(techAssets, eq(changeRequests.assetId, techAssets.id))
        .innerJoin(users, eq(changeRequests.createdBy, users.id))
        .where(
          and(
            eq(changeRequests.workspaceId, workspaceId),
            eq(changeRequests.status, 'PENDING_APPROVAL'),
          ),
        )
        .orderBy(desc(changeRequests.createdAt))
        .limit(5),
      this.db
        .select({
          id: techAssets.id,
          code: techAssets.code,
          name: techAssets.name,
          criticality: techAssets.criticality,
          status: techAssets.status,
          currentDebtHours: techAssets.currentDebtHours,
          debtCeilingHours: techAssets.debtCeilingHours,
          primaryOwnerId: techAssets.primaryOwnerId,
          primaryOwnerName: users.fullName,
          backupOwnerId: techAssets.backupOwnerId,
          lastBackupVerifiedAt: techAssets.lastBackupVerifiedAt,
        })
        .from(techAssets)
        .innerJoin(users, eq(techAssets.primaryOwnerId, users.id))
        .where(
          and(
            eq(techAssets.workspaceId, workspaceId),
            isNull(techAssets.deletedAt),
            ne(techAssets.status, 'DECOMMISSIONED'),
            or(
              eq(techAssets.criticality, 'CRITICAL'),
              eq(techAssets.criticality, 'HIGH'),
            ),
            or(
              isNull(techAssets.backupOwnerId),
              isNull(techAssets.lastBackupVerifiedAt),
              lt(techAssets.lastBackupVerifiedAt, spofCutoff),
            ),
          ),
        )
        .orderBy(desc(techAssets.currentDebtHours))
        .limit(5),
    ]);

    const agg = aggregateRows[0] as
      | {
          total_debt_hours: string;
          frozen_assets_count: number;
          spof_assets_count: number;
          pending_crs_count: number;
          active_jit_grants_count: number;
          active_break_glass_count: number;
        }
      | undefined;

    const totalDebtHours = new Decimal(agg?.total_debt_hours ?? '0').toFixed(
      2,
      Decimal.ROUND_HALF_UP,
    );

    const pendingCrs: PendingCrSummary[] = pendingCrRows.map((row) => ({
      ...row,
    }));

    const spofAlerts: SpofAlertSummary[] = spofAlertRows.map((row) => ({
      ...row,
    }));

    return {
      totalDebtHours,
      frozenAssetsCount: Number(agg?.frozen_assets_count ?? 0),
      spofAssetsCount: Number(agg?.spof_assets_count ?? 0),
      pendingCrsCount: Number(agg?.pending_crs_count ?? 0),
      activeJitGrantsCount: Number(agg?.active_jit_grants_count ?? 0),
      activeBreakGlassCount: Number(agg?.active_break_glass_count ?? 0),
      pendingCrs,
      spofAlerts,
    };
  }
}

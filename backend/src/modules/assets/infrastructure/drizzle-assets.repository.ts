import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  eq,
  ilike,
  inArray,
  isNull,
  or,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '@/infrastructure/database/database.module';
import {
  assetDependencies,
  auditLogs,
  techAssets,
  users,
} from '@/infrastructure/database/schema';
import type {
  AssetDependencyRecord,
  AssetRecord,
  AssetsRepositoryPort,
  CreateAssetInput,
  ListAssetsFilter,
  UpdateAssetInput,
} from '../application/ports/assets.repository.port';
import type { DependencyTypeValue } from '../domain/asset.logic';

const primaryOwner = alias(users, 'primary_owner');
const backupOwner = alias(users, 'backup_owner');

function mapAssetRow(row: {
  asset: typeof techAssets.$inferSelect;
  primaryOwnerName: string | null;
  backupOwnerName: string | null;
}): AssetRecord {
  return {
    ...row.asset,
    primaryOwnerName: row.primaryOwnerName,
    backupOwnerName: row.backupOwnerName,
  };
}

@Injectable()
export class DrizzleAssetsRepository implements AssetsRepositoryPort {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async list(filter: ListAssetsFilter): Promise<{
    items: AssetRecord[];
    totalItems: number;
  }> {
    const conditions = [
      eq(techAssets.workspaceId, filter.workspaceId),
      isNull(techAssets.deletedAt),
    ];

    if (filter.status) {
      conditions.push(eq(techAssets.status, filter.status));
    }
    if (filter.criticality) {
      conditions.push(eq(techAssets.criticality, filter.criticality));
    }
    if (filter.search?.trim()) {
      const pattern = `%${filter.search.trim()}%`;
      conditions.push(
        or(ilike(techAssets.code, pattern), ilike(techAssets.name, pattern))!,
      );
    }
    if (filter.spofOnly) {
      conditions.push(
        sql`${techAssets.criticality} IN ('CRITICAL', 'HIGH') AND (${techAssets.backupOwnerId} IS NULL OR ${techAssets.lastBackupVerifiedAt} IS NULL OR ${techAssets.lastBackupVerifiedAt} < now() - interval '90 days')`,
      );
    }

    const whereClause = and(...conditions);

    const [rows, totalRows] = await Promise.all([
      this.db
        .select({
          asset: techAssets,
          primaryOwnerName: primaryOwner.fullName,
          backupOwnerName: backupOwner.fullName,
        })
        .from(techAssets)
        .leftJoin(primaryOwner, eq(techAssets.primaryOwnerId, primaryOwner.id))
        .leftJoin(backupOwner, eq(techAssets.backupOwnerId, backupOwner.id))
        .where(whereClause)
        .orderBy(asc(techAssets.code))
        .limit(filter.limit)
        .offset((filter.page - 1) * filter.limit),
      this.db
        .select({ value: count() })
        .from(techAssets)
        .where(whereClause),
    ]);

    return {
      items: rows.map(mapAssetRow),
      totalItems: Number(totalRows[0]?.value ?? 0),
    };
  }

  async findById(
    workspaceId: string,
    assetId: string,
  ): Promise<AssetRecord | null> {
    const [row] = await this.db
      .select({
        asset: techAssets,
        primaryOwnerName: primaryOwner.fullName,
        backupOwnerName: backupOwner.fullName,
      })
      .from(techAssets)
      .leftJoin(primaryOwner, eq(techAssets.primaryOwnerId, primaryOwner.id))
      .leftJoin(backupOwner, eq(techAssets.backupOwnerId, backupOwner.id))
      .where(
        and(
          eq(techAssets.workspaceId, workspaceId),
          eq(techAssets.id, assetId),
          isNull(techAssets.deletedAt),
        ),
      )
      .limit(1);

    return row ? mapAssetRow(row) : null;
  }

  async findByCode(
    workspaceId: string,
    code: string,
  ): Promise<AssetRecord | null> {
    const [row] = await this.db
      .select({
        asset: techAssets,
        primaryOwnerName: primaryOwner.fullName,
        backupOwnerName: backupOwner.fullName,
      })
      .from(techAssets)
      .leftJoin(primaryOwner, eq(techAssets.primaryOwnerId, primaryOwner.id))
      .leftJoin(backupOwner, eq(techAssets.backupOwnerId, backupOwner.id))
      .where(
        and(
          eq(techAssets.workspaceId, workspaceId),
          eq(techAssets.code, code),
          isNull(techAssets.deletedAt),
        ),
      )
      .limit(1);

    return row ? mapAssetRow(row) : null;
  }

  async create(input: CreateAssetInput): Promise<AssetRecord> {
    return this.db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(techAssets)
        .values({
          workspaceId: input.workspaceId,
          code: input.code,
          name: input.name,
          type: input.type,
          criticality: input.criticality,
          debtCeilingHours: input.debtCeilingHours,
          currentDebtHours: '0.00',
          primaryOwnerId: input.primaryOwnerId,
          backupOwnerId: input.backupOwnerId,
          lastBackupVerifiedAt: input.lastBackupVerifiedAt,
        })
        .returning();

      if (!inserted) {
        throw new Error('Failed to insert tech_asset');
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'tech_assets',
        entityId: inserted.id,
        action: 'ASSET_CREATED',
        beforeState: null,
        afterState: {
          code: inserted.code,
          name: inserted.name,
          criticality: inserted.criticality,
          primaryOwnerId: inserted.primaryOwnerId,
          backupOwnerId: inserted.backupOwnerId,
        },
        requestId: input.requestId,
      });

      const [hydrated] = await tx
        .select({
          asset: techAssets,
          primaryOwnerName: primaryOwner.fullName,
          backupOwnerName: backupOwner.fullName,
        })
        .from(techAssets)
        .leftJoin(primaryOwner, eq(techAssets.primaryOwnerId, primaryOwner.id))
        .leftJoin(backupOwner, eq(techAssets.backupOwnerId, backupOwner.id))
        .where(eq(techAssets.id, inserted.id))
        .limit(1);

      return hydrated
        ? mapAssetRow(hydrated)
        : {
            ...inserted,
            primaryOwnerName: null,
            backupOwnerName: null,
          };
    });
  }

  async update(
    input: UpdateAssetInput,
  ): Promise<AssetRecord | 'CONFLICT' | null> {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(techAssets)
        .where(
          and(
            eq(techAssets.workspaceId, input.workspaceId),
            eq(techAssets.id, input.assetId),
            isNull(techAssets.deletedAt),
          ),
        )
        .limit(1);

      if (!existing) {
        return null;
      }

      const [updated] = await tx
        .update(techAssets)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(input.criticality !== undefined
            ? { criticality: input.criticality }
            : {}),
          ...(input.debtCeilingHours !== undefined
            ? { debtCeilingHours: input.debtCeilingHours }
            : {}),
          ...(input.primaryOwnerId !== undefined
            ? { primaryOwnerId: input.primaryOwnerId }
            : {}),
          ...(input.backupOwnerId !== undefined
            ? { backupOwnerId: input.backupOwnerId }
            : {}),
          ...(input.lastBackupVerifiedAt !== undefined
            ? { lastBackupVerifiedAt: input.lastBackupVerifiedAt }
            : {}),
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(techAssets.id, input.assetId),
            eq(techAssets.workspaceId, input.workspaceId),
            eq(techAssets.version, input.version),
            isNull(techAssets.deletedAt),
          ),
        )
        .returning();

      if (!updated) {
        return 'CONFLICT';
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'tech_assets',
        entityId: updated.id,
        action: 'ASSET_UPDATED',
        beforeState: {
          name: existing.name,
          criticality: existing.criticality,
          debtCeilingHours: existing.debtCeilingHours,
          primaryOwnerId: existing.primaryOwnerId,
          backupOwnerId: existing.backupOwnerId,
          version: existing.version,
        },
        afterState: {
          name: updated.name,
          criticality: updated.criticality,
          debtCeilingHours: updated.debtCeilingHours,
          primaryOwnerId: updated.primaryOwnerId,
          backupOwnerId: updated.backupOwnerId,
          version: updated.version,
        },
        requestId: input.requestId,
      });

      const [hydrated] = await tx
        .select({
          asset: techAssets,
          primaryOwnerName: primaryOwner.fullName,
          backupOwnerName: backupOwner.fullName,
        })
        .from(techAssets)
        .leftJoin(primaryOwner, eq(techAssets.primaryOwnerId, primaryOwner.id))
        .leftJoin(backupOwner, eq(techAssets.backupOwnerId, backupOwner.id))
        .where(eq(techAssets.id, updated.id))
        .limit(1);

      return hydrated
        ? mapAssetRow(hydrated)
        : {
            ...updated,
            primaryOwnerName: null,
            backupOwnerName: null,
          };
    });
  }

  async softDelete(
    workspaceId: string,
    assetId: string,
    actorId: string,
    requestId: string,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [deleted] = await tx
        .update(techAssets)
        .set({
          status: 'DECOMMISSIONED',
          deletedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(techAssets.workspaceId, workspaceId),
            eq(techAssets.id, assetId),
            isNull(techAssets.deletedAt),
          ),
        )
        .returning();

      if (!deleted) {
        return false;
      }

      await tx
        .delete(assetDependencies)
        .where(
          and(
            eq(assetDependencies.workspaceId, workspaceId),
            or(
              eq(assetDependencies.sourceAssetId, assetId),
              eq(assetDependencies.targetAssetId, assetId),
            ),
          ),
        );

      await tx.insert(auditLogs).values({
        workspaceId,
        actorId,
        entityType: 'tech_assets',
        entityId: assetId,
        action: 'ASSET_DECOMMISSIONED',
        beforeState: { status: deleted.status },
        afterState: { status: 'DECOMMISSIONED', deletedAt: deleted.deletedAt },
        requestId,
      });

      return true;
    });
  }

  async listAllActiveForGraph(workspaceId: string): Promise<AssetRecord[]> {
    const rows = await this.db
      .select({
        asset: techAssets,
        primaryOwnerName: primaryOwner.fullName,
        backupOwnerName: backupOwner.fullName,
      })
      .from(techAssets)
      .leftJoin(primaryOwner, eq(techAssets.primaryOwnerId, primaryOwner.id))
      .leftJoin(backupOwner, eq(techAssets.backupOwnerId, backupOwner.id))
      .where(
        and(
          eq(techAssets.workspaceId, workspaceId),
          isNull(techAssets.deletedAt),
          inArray(techAssets.status, ['ACTIVE', 'FROZEN_FOR_REFACTOR']),
        ),
      )
      .orderBy(asc(techAssets.code));

    return rows.map(mapAssetRow);
  }

  async listDependencies(
    workspaceId: string,
  ): Promise<AssetDependencyRecord[]> {
    return this.db
      .select()
      .from(assetDependencies)
      .where(eq(assetDependencies.workspaceId, workspaceId))
      .orderBy(asc(assetDependencies.createdAt));
  }

  async createDependency(input: {
    workspaceId: string;
    actorId: string;
    requestId: string;
    sourceAssetId: string;
    targetAssetId: string;
    dependencyType: DependencyTypeValue;
  }): Promise<AssetDependencyRecord> {
    return this.db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(assetDependencies)
        .values({
          workspaceId: input.workspaceId,
          sourceAssetId: input.sourceAssetId,
          targetAssetId: input.targetAssetId,
          dependencyType: input.dependencyType,
        })
        .onConflictDoUpdate({
          target: [
            assetDependencies.workspaceId,
            assetDependencies.sourceAssetId,
            assetDependencies.targetAssetId,
          ],
          set: { dependencyType: input.dependencyType },
        })
        .returning();

      if (!inserted) {
        throw new Error('Failed to create asset dependency');
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'asset_dependencies',
        entityId: inserted.id,
        action: 'ASSET_DEPENDENCY_CREATED',
        beforeState: null,
        afterState: {
          sourceAssetId: inserted.sourceAssetId,
          targetAssetId: inserted.targetAssetId,
          dependencyType: inserted.dependencyType,
        },
        requestId: input.requestId,
      });

      return inserted;
    });
  }

  async deleteDependency(
    workspaceId: string,
    dependencyId: string,
    actorId: string,
    requestId: string,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(assetDependencies)
        .where(
          and(
            eq(assetDependencies.workspaceId, workspaceId),
            eq(assetDependencies.id, dependencyId),
          ),
        )
        .returning();

      if (!deleted) {
        return false;
      }

      await tx.insert(auditLogs).values({
        workspaceId,
        actorId,
        entityType: 'asset_dependencies',
        entityId: dependencyId,
        action: 'ASSET_DEPENDENCY_DELETED',
        beforeState: {
          sourceAssetId: deleted.sourceAssetId,
          targetAssetId: deleted.targetAssetId,
          dependencyType: deleted.dependencyType,
        },
        afterState: null,
        requestId,
      });

      return true;
    });
  }
}

import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  sql,
} from 'drizzle-orm';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '@/infrastructure/database/database.module';
import {
  accessGrants,
  auditLogs,
  changeRequests,
  techAssets,
  users,
  workspaceMembers,
} from '@/infrastructure/database/schema';
import type { JitReviewCheckPort } from '@/modules/change-requests/application/ports/change-requests.repository.port';
import {
  JIT_ACCESS_REPOSITORY,
  type CreateBreakGlassGrantInput,
  type CreateCrBoundGrantInput,
  type JitAccessRepositoryPort,
  type JitGrantRecord,
  type ListJitGrantsFilter,
  type SecurityRecipient,
} from '../application/ports/jit-access.repository.port';

@Injectable()
export class DrizzleJitAccessRepository implements JitAccessRepositoryPort {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  private async hydrateGrant(grantId: string): Promise<JitGrantRecord> {
    const [row] = await this.db
      .select({
        id: accessGrants.id,
        workspaceId: accessGrants.workspaceId,
        userId: accessGrants.userId,
        userEmail: users.email,
        userFullName: users.fullName,
        assetId: accessGrants.assetId,
        assetCode: techAssets.code,
        assetName: techAssets.name,
        crId: accessGrants.crId,
        crCode: changeRequests.code,
        grantType: accessGrants.grantType,
        scope: accessGrants.scope,
        status: accessGrants.status,
        startsAt: accessGrants.startsAt,
        expiresAt: accessGrants.expiresAt,
        revokedAt: accessGrants.revokedAt,
        revokedBy: accessGrants.revokedBy,
        breakGlassReason: accessGrants.breakGlassReason,
        postHocReviewDueAt: accessGrants.postHocReviewDueAt,
        postHocReviewedBy: accessGrants.postHocReviewedBy,
        version: accessGrants.version,
        createdAt: accessGrants.createdAt,
        updatedAt: accessGrants.updatedAt,
      })
      .from(accessGrants)
      .innerJoin(users, eq(accessGrants.userId, users.id))
      .innerJoin(techAssets, eq(accessGrants.assetId, techAssets.id))
      .leftJoin(changeRequests, eq(accessGrants.crId, changeRequests.id))
      .where(eq(accessGrants.id, grantId))
      .limit(1);

    if (!row) {
      throw new Error(`Grant ${grantId} not found after mutation`);
    }
    return row;
  }

  async listGrants(
    workspaceId: string,
    filter: ListJitGrantsFilter,
  ): Promise<JitGrantRecord[]> {
    const conditions = [eq(accessGrants.workspaceId, workspaceId)];

    if (filter.status) {
      conditions.push(eq(accessGrants.status, filter.status));
    }
    if (filter.grantType) {
      conditions.push(eq(accessGrants.grantType, filter.grantType));
    }
    if (filter.pendingReview) {
      conditions.push(eq(accessGrants.grantType, 'BREAK_GLASS'));
      conditions.push(isNull(accessGrants.postHocReviewedBy));
      conditions.push(isNotNull(accessGrants.postHocReviewDueAt));
    }

    return this.db
      .select({
        id: accessGrants.id,
        workspaceId: accessGrants.workspaceId,
        userId: accessGrants.userId,
        userEmail: users.email,
        userFullName: users.fullName,
        assetId: accessGrants.assetId,
        assetCode: techAssets.code,
        assetName: techAssets.name,
        crId: accessGrants.crId,
        crCode: changeRequests.code,
        grantType: accessGrants.grantType,
        scope: accessGrants.scope,
        status: accessGrants.status,
        startsAt: accessGrants.startsAt,
        expiresAt: accessGrants.expiresAt,
        revokedAt: accessGrants.revokedAt,
        revokedBy: accessGrants.revokedBy,
        breakGlassReason: accessGrants.breakGlassReason,
        postHocReviewDueAt: accessGrants.postHocReviewDueAt,
        postHocReviewedBy: accessGrants.postHocReviewedBy,
        version: accessGrants.version,
        createdAt: accessGrants.createdAt,
        updatedAt: accessGrants.updatedAt,
      })
      .from(accessGrants)
      .innerJoin(users, eq(accessGrants.userId, users.id))
      .innerJoin(techAssets, eq(accessGrants.assetId, techAssets.id))
      .leftJoin(changeRequests, eq(accessGrants.crId, changeRequests.id))
      .where(and(...conditions))
      .orderBy(desc(accessGrants.createdAt));
  }

  async getGrantById(
    workspaceId: string,
    grantId: string,
  ): Promise<JitGrantRecord | null> {
    const [row] = await this.db
      .select({
        id: accessGrants.id,
        workspaceId: accessGrants.workspaceId,
        userId: accessGrants.userId,
        userEmail: users.email,
        userFullName: users.fullName,
        assetId: accessGrants.assetId,
        assetCode: techAssets.code,
        assetName: techAssets.name,
        crId: accessGrants.crId,
        crCode: changeRequests.code,
        grantType: accessGrants.grantType,
        scope: accessGrants.scope,
        status: accessGrants.status,
        startsAt: accessGrants.startsAt,
        expiresAt: accessGrants.expiresAt,
        revokedAt: accessGrants.revokedAt,
        revokedBy: accessGrants.revokedBy,
        breakGlassReason: accessGrants.breakGlassReason,
        postHocReviewDueAt: accessGrants.postHocReviewDueAt,
        postHocReviewedBy: accessGrants.postHocReviewedBy,
        version: accessGrants.version,
        createdAt: accessGrants.createdAt,
        updatedAt: accessGrants.updatedAt,
      })
      .from(accessGrants)
      .innerJoin(users, eq(accessGrants.userId, users.id))
      .innerJoin(techAssets, eq(accessGrants.assetId, techAssets.id))
      .leftJoin(changeRequests, eq(accessGrants.crId, changeRequests.id))
      .where(
        and(
          eq(accessGrants.id, grantId),
          eq(accessGrants.workspaceId, workspaceId),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  async createCrBoundGrant(
    input: CreateCrBoundGrantInput,
  ): Promise<JitGrantRecord> {
    const grantId = await this.db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(accessGrants)
        .values({
          workspaceId: input.workspaceId,
          userId: input.userId,
          assetId: input.assetId,
          crId: input.crId,
          grantType: 'CR_BOUND',
          scope: input.scope,
          status: input.status,
          startsAt: input.startsAt,
          expiresAt: input.expiresAt,
        })
        .returning({ id: accessGrants.id });

      if (!inserted) {
        throw new Error('Failed to create CR_BOUND access grant');
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'access_grants',
        entityId: inserted.id,
        action: 'JIT_GRANT_CREATED',
        beforeState: null,
        afterState: {
          grantType: 'CR_BOUND',
          crId: input.crId,
          scope: input.scope,
          status: input.status,
          startsAt: input.startsAt.toISOString(),
          expiresAt: input.expiresAt.toISOString(),
        },
        requestId: input.requestId,
      });

      return inserted.id;
    });

    return this.hydrateGrant(grantId);
  }

  async createBreakGlassGrant(
    input: CreateBreakGlassGrantInput,
  ): Promise<JitGrantRecord> {
    const grantId = await this.db.transaction(async (tx) => {
      const [asset] = await tx
        .select({ id: techAssets.id })
        .from(techAssets)
        .where(
          and(
            eq(techAssets.id, input.assetId),
            eq(techAssets.workspaceId, input.workspaceId),
            isNull(techAssets.deletedAt),
          ),
        )
        .limit(1);

      if (!asset) {
        throw new DomainException({
          httpStatus: 404,
          code: ERROR_CODES.NOT_FOUND,
          params: { assetId: input.assetId },
        });
      }

      const [inserted] = await tx
        .insert(accessGrants)
        .values({
          workspaceId: input.workspaceId,
          userId: input.userId,
          assetId: input.assetId,
          crId: null,
          grantType: 'BREAK_GLASS',
          scope: 'ADMIN',
          status: 'ACTIVE',
          startsAt: input.startsAt,
          expiresAt: input.expiresAt,
          breakGlassReason: input.breakGlassReason,
          postHocReviewDueAt: input.postHocReviewDueAt,
        })
        .returning({ id: accessGrants.id });

      if (!inserted) {
        throw new Error('Failed to create BREAK_GLASS access grant');
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.userId,
        entityType: 'access_grants',
        entityId: inserted.id,
        action: 'JIT_BREAK_GLASS_ACTIVATED',
        beforeState: null,
        afterState: {
          grantType: 'BREAK_GLASS',
          scope: 'ADMIN',
          status: 'ACTIVE',
          assetId: input.assetId,
          breakGlassReason: input.breakGlassReason,
          expiresAt: input.expiresAt.toISOString(),
          postHocReviewDueAt: input.postHocReviewDueAt.toISOString(),
        },
        requestId: input.requestId,
      });

      return inserted.id;
    });

    return this.hydrateGrant(grantId);
  }

  async getUserTotpSecret(userId: string): Promise<{
    totpEnabled: boolean;
    totpSecretEncrypted: string | null;
  } | null> {
    const [row] = await this.db
      .select({
        totpEnabled: users.totpEnabled,
        totpSecretEncrypted: users.totpSecretEncrypted,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return row ?? null;
  }

  async activateScheduledGrant(grantId: string): Promise<JitGrantRecord | null> {
    const updatedId = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(accessGrants)
        .set({
          status: 'ACTIVE',
          version: sql`${accessGrants.version} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(accessGrants.id, grantId),
            eq(accessGrants.status, 'SCHEDULED'),
          ),
        )
        .returning({
          id: accessGrants.id,
          workspaceId: accessGrants.workspaceId,
        });

      if (!row) {
        return null;
      }

      await tx.insert(auditLogs).values({
        workspaceId: row.workspaceId,
        actorId: null,
        entityType: 'access_grants',
        entityId: row.id,
        action: 'JIT_GRANT_ACTIVATED',
        beforeState: { status: 'SCHEDULED' },
        afterState: { status: 'ACTIVE' },
        requestId: null,
      });

      return row.id;
    });

    return updatedId ? this.hydrateGrant(updatedId) : null;
  }

  async expireActiveGrant(grantId: string): Promise<JitGrantRecord | null> {
    const updatedId = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(accessGrants)
        .set({
          status: 'EXPIRED',
          version: sql`${accessGrants.version} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(accessGrants.id, grantId),
            eq(accessGrants.status, 'ACTIVE'),
          ),
        )
        .returning({
          id: accessGrants.id,
          workspaceId: accessGrants.workspaceId,
        });

      if (!row) {
        return null;
      }

      await tx.insert(auditLogs).values({
        workspaceId: row.workspaceId,
        actorId: null,
        entityType: 'access_grants',
        entityId: row.id,
        action: 'JIT_GRANT_EXPIRED',
        beforeState: { status: 'ACTIVE' },
        afterState: { status: 'EXPIRED' },
        requestId: null,
      });

      return row.id;
    });

    return updatedId ? this.hydrateGrant(updatedId) : null;
  }

  async revokeGrant(input: {
    workspaceId: string;
    grantId: string;
    actorId: string;
    requestId: string;
  }): Promise<JitGrantRecord | null> {
    const updatedId = await this.db.transaction(async (tx) => {
      const now = new Date();
      const [row] = await tx
        .update(accessGrants)
        .set({
          status: 'REVOKED',
          revokedAt: now,
          revokedBy: input.actorId,
          version: sql`${accessGrants.version} + 1`,
          updatedAt: now,
        })
        .where(
          and(
            eq(accessGrants.id, input.grantId),
            eq(accessGrants.workspaceId, input.workspaceId),
            inArray(accessGrants.status, ['SCHEDULED', 'ACTIVE']),
          ),
        )
        .returning({ id: accessGrants.id });

      if (!row) {
        return null;
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'access_grants',
        entityId: row.id,
        action: 'JIT_GRANT_REVOKED',
        beforeState: null,
        afterState: {
          status: 'REVOKED',
          revokedAt: now.toISOString(),
          revokedBy: input.actorId,
        },
        requestId: input.requestId,
      });

      return row.id;
    });

    return updatedId ? this.hydrateGrant(updatedId) : null;
  }

  async revokeGrantsByCrId(input: {
    workspaceId: string;
    crId: string;
    actorId: string;
    requestId: string;
  }): Promise<JitGrantRecord[]> {
    const revokedIds = await this.db.transaction(async (tx) => {
      const now = new Date();
      const rows = await tx
        .update(accessGrants)
        .set({
          status: 'REVOKED',
          revokedAt: now,
          revokedBy: input.actorId,
          version: sql`${accessGrants.version} + 1`,
          updatedAt: now,
        })
        .where(
          and(
            eq(accessGrants.workspaceId, input.workspaceId),
            eq(accessGrants.crId, input.crId),
            inArray(accessGrants.status, ['SCHEDULED', 'ACTIVE']),
          ),
        )
        .returning({ id: accessGrants.id });

      for (const row of rows) {
        await tx.insert(auditLogs).values({
          workspaceId: input.workspaceId,
          actorId: input.actorId,
          entityType: 'access_grants',
          entityId: row.id,
          action: 'JIT_GRANT_REVOKED',
          beforeState: null,
          afterState: {
            status: 'REVOKED',
            crId: input.crId,
            revokedAt: now.toISOString(),
          },
          requestId: input.requestId,
        });
      }

      return rows.map((r) => r.id);
    });

    return Promise.all(revokedIds.map((id) => this.hydrateGrant(id)));
  }

  async postHocReviewBreakGlass(input: {
    workspaceId: string;
    grantId: string;
    reviewerId: string;
    requestId: string;
  }): Promise<JitGrantRecord> {
    const updatedId = await this.db.transaction(async (tx) => {
      const now = new Date();
      const [row] = await tx
        .update(accessGrants)
        .set({
          postHocReviewedBy: input.reviewerId,
          version: sql`${accessGrants.version} + 1`,
          updatedAt: now,
        })
        .where(
          and(
            eq(accessGrants.id, input.grantId),
            eq(accessGrants.workspaceId, input.workspaceId),
            eq(accessGrants.grantType, 'BREAK_GLASS'),
            isNull(accessGrants.postHocReviewedBy),
          ),
        )
        .returning({ id: accessGrants.id });

      if (!row) {
        throw new DomainException({
          httpStatus: 409,
          code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
        });
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.reviewerId,
        entityType: 'access_grants',
        entityId: row.id,
        action: 'JIT_BREAK_GLASS_REVIEWED',
        beforeState: { postHocReviewedBy: null },
        afterState: { postHocReviewedBy: input.reviewerId },
        requestId: input.requestId,
      });

      return row.id;
    });

    return this.hydrateGrant(updatedId);
  }

  async hasOverdueBreakGlassReview(
    workspaceId: string,
    userId: string,
  ): Promise<boolean> {
    const now = new Date();
    const [row] = await this.db
      .select({ id: accessGrants.id })
      .from(accessGrants)
      .where(
        and(
          eq(accessGrants.workspaceId, workspaceId),
          eq(accessGrants.userId, userId),
          eq(accessGrants.grantType, 'BREAK_GLASS'),
          isNull(accessGrants.postHocReviewedBy),
          isNotNull(accessGrants.postHocReviewDueAt),
          lt(accessGrants.postHocReviewDueAt, now),
        ),
      )
      .limit(1);

    return Boolean(row);
  }

  async listSecurityRecipients(
    workspaceId: string,
  ): Promise<SecurityRecipient[]> {
    return this.db
      .select({
        userId: users.id,
        email: users.email,
        fullName: users.fullName,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          inArray(workspaceMembers.role, ['ADMIN_SECURITY', 'TECH_LEAD']),
        ),
      );
  }
}

@Injectable()
export class JitReviewCheckAdapter implements JitReviewCheckPort {
  constructor(
    @Inject(JIT_ACCESS_REPOSITORY)
    private readonly repo: JitAccessRepositoryPort,
  ) {}

  hasOverdueBreakGlassReview(
    workspaceId: string,
    userId: string,
  ): Promise<boolean> {
    return this.repo.hasOverdueBreakGlassReview(workspaceId, userId);
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '@/infrastructure/database/database.module';
import {
  type AssetStatus,
  type CrStatus,
  type CrType,
  auditLogs,
  changeRequests,
  freezeWindows,
  techAssets,
} from '@/infrastructure/database/schema';
import type {
  ApproveChangeRequestInput,
  ChangeRequestRecord,
  ChangeRequestsRepositoryPort,
  CrAuditLogRecord,
  CreateChangeRequestInput,
  CreateFreezeWindowInput,
  DeleteFreezeWindowInput,
  FreezeWindowRecord,
  ListChangeRequestsFilter,
  RejectChangeRequestInput,
  SubmitChangeRequestInput,
  TransitionChangeRequestInput,
  UpdateFreezeWindowInput,
} from '../application/ports/change-requests.repository.port';
import {
  assertAssetNotFrozenForCr,
  assertCrApprovalSoD,
  assertNoFreezeWindowOverlap,
  assertPirReportForClose,
  assertPlansMeetMinLength,
  assertValidCrTransition,
  evaluatePolicyGates,
} from '../domain/change-requests.logic';

function serializeCrState(row: {
  id: string;
  code: string;
  type: CrType;
  isRefactorOnly: boolean;
  status: CrStatus;
  rollbackPlan: string;
  postDeployTestPlan: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  approvedBy: string | null;
  pirReportUrl: string | null;
  version: number;
}): Record<string, unknown> {
  return {
    id: row.id,
    code: row.code,
    type: row.type,
    isRefactorOnly: row.isRefactorOnly,
    status: row.status,
    rollbackPlan: row.rollbackPlan,
    postDeployTestPlan: row.postDeployTestPlan,
    scheduledStart: row.scheduledStart.toISOString(),
    scheduledEnd: row.scheduledEnd.toISOString(),
    approvedBy: row.approvedBy,
    pirReportUrl: row.pirReportUrl,
    version: row.version,
  };
}

@Injectable()
export class DrizzleChangeRequestsRepository
  implements ChangeRequestsRepositoryPort
{
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  private async findOverlappingFreezeWindow(
    tx: Pick<DrizzleDb, 'select'>,
    workspaceId: string,
    scheduledStart: Date,
    scheduledEnd: Date,
  ): Promise<{ id: string; name: string } | null> {
    const [overlap] = await tx
      .select({ id: freezeWindows.id, name: freezeWindows.name })
      .from(freezeWindows)
      .where(
        and(
          eq(freezeWindows.workspaceId, workspaceId),
          eq(freezeWindows.isActive, true),
          lt(freezeWindows.startAt, scheduledEnd),
          gt(freezeWindows.endAt, scheduledStart),
        ),
      )
      .limit(1);
    return overlap ?? null;
  }

  private async generateNextCrCode(
    tx: Pick<DrizzleDb, 'select'>,
    workspaceId: string,
  ): Promise<string> {
    const year = new Date().getUTCFullYear();
    const prefix = `CR-${year}-`;
    const [latest] = await tx
      .select({ code: changeRequests.code })
      .from(changeRequests)
      .where(
        and(
          eq(changeRequests.workspaceId, workspaceId),
          sql`${changeRequests.code} LIKE ${`${prefix}%`}`,
        ),
      )
      .orderBy(desc(changeRequests.code))
      .limit(1);

    let nextSeq = 1;
    if (latest) {
      const suffix = latest.code.slice(prefix.length);
      const parsed = Number.parseInt(suffix, 10);
      if (Number.isFinite(parsed) && parsed >= 1) {
        nextSeq = parsed + 1;
      }
    }
    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
  }

  private toRecord(
    cr: typeof changeRequests.$inferSelect,
    asset: { code: string; name: string; status: AssetStatus },
    hasFreezeOverlap: boolean,
    viewerId: string,
  ): ChangeRequestRecord {
    return {
      ...cr,
      assetCode: asset.code,
      assetName: asset.name,
      assetStatus: asset.status,
      gateEvaluation: evaluatePolicyGates({
        rollbackPlan: cr.rollbackPlan,
        postDeployTestPlan: cr.postDeployTestPlan,
        assetStatus: asset.status,
        crType: cr.type,
        isRefactorOnly: cr.isRefactorOnly,
        hasFreezeOverlap,
        createdBy: cr.createdBy,
        viewerId,
      }),
    };
  }

  async listChangeRequests(
    workspaceId: string,
    viewerId: string,
    filter: ListChangeRequestsFilter,
  ): Promise<ChangeRequestRecord[]> {
    const conditions = [eq(changeRequests.workspaceId, workspaceId)];
    if (filter.status) {
      conditions.push(eq(changeRequests.status, filter.status));
    }
    if (filter.type) {
      conditions.push(eq(changeRequests.type, filter.type));
    }
    if (filter.assetId) {
      conditions.push(eq(changeRequests.assetId, filter.assetId));
    }
    if (filter.search?.trim()) {
      const q = `%${filter.search.trim()}%`;
      conditions.push(
        or(
          sql`${changeRequests.code} ILIKE ${q}`,
          sql`${changeRequests.title} ILIKE ${q}`,
        )!,
      );
    }

    const rows = await this.db
      .select({
        cr: changeRequests,
        assetCode: techAssets.code,
        assetName: techAssets.name,
        assetStatus: techAssets.status,
      })
      .from(changeRequests)
      .innerJoin(techAssets, eq(changeRequests.assetId, techAssets.id))
      .where(and(...conditions))
      .orderBy(desc(changeRequests.createdAt));

    const activeFreezes = await this.db
      .select({
        startAt: freezeWindows.startAt,
        endAt: freezeWindows.endAt,
      })
      .from(freezeWindows)
      .where(
        and(
          eq(freezeWindows.workspaceId, workspaceId),
          eq(freezeWindows.isActive, true),
        ),
      );

    return rows.map((row) => {
      const hasOverlap = activeFreezes.some(
        (fw) =>
          fw.startAt < row.cr.scheduledEnd &&
          fw.endAt > row.cr.scheduledStart,
      );
      return this.toRecord(
        row.cr,
        {
          code: row.assetCode,
          name: row.assetName,
          status: row.assetStatus,
        },
        hasOverlap,
        viewerId,
      );
    });
  }

  async getChangeRequestById(
    workspaceId: string,
    crId: string,
    viewerId: string,
  ): Promise<ChangeRequestRecord | null> {
    const [row] = await this.db
      .select({
        cr: changeRequests,
        assetCode: techAssets.code,
        assetName: techAssets.name,
        assetStatus: techAssets.status,
      })
      .from(changeRequests)
      .innerJoin(techAssets, eq(changeRequests.assetId, techAssets.id))
      .where(
        and(
          eq(changeRequests.workspaceId, workspaceId),
          eq(changeRequests.id, crId),
        ),
      )
      .limit(1);

    if (!row) {
      return null;
    }

    const overlap = await this.findOverlappingFreezeWindow(
      this.db,
      workspaceId,
      row.cr.scheduledStart,
      row.cr.scheduledEnd,
    );

    return this.toRecord(
      row.cr,
      {
        code: row.assetCode,
        name: row.assetName,
        status: row.assetStatus,
      },
      overlap !== null,
      viewerId,
    );
  }

  async createChangeRequest(
    input: CreateChangeRequestInput,
  ): Promise<ChangeRequestRecord> {
    return this.db.transaction(async (tx) => {
      // Lock tech_assets row FOR UPDATE to prevent race conditions with Debt Freeze Cron
      const [asset] = await tx
        .select()
        .from(techAssets)
        .where(
          and(
            eq(techAssets.id, input.assetId),
            eq(techAssets.workspaceId, input.workspaceId),
            isNull(techAssets.deletedAt),
          ),
        )
        .for('update');

      if (!asset) {
        throw new DomainException({
          httpStatus: 404,
          code: ERROR_CODES.NOT_FOUND,
          params: { assetId: input.assetId },
        });
      }

      assertAssetNotFrozenForCr(
        asset.status,
        input.type,
        input.isRefactorOnly,
        asset.code,
      );

      const code = await this.generateNextCrCode(tx, input.workspaceId);

      const [created] = await tx
        .insert(changeRequests)
        .values({
          workspaceId: input.workspaceId,
          assetId: input.assetId,
          code,
          type: input.type,
          isRefactorOnly: input.isRefactorOnly,
          title: input.title,
          prUrl: input.prUrl,
          rollbackPlan: input.rollbackPlan,
          postDeployTestPlan: input.postDeployTestPlan,
          scheduledStart: input.scheduledStart,
          scheduledEnd: input.scheduledEnd,
          status: 'DRAFT',
          createdBy: input.actorId,
        })
        .returning();

      if (!created) {
        throw new DomainException({
          httpStatus: 500,
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        });
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'change_requests',
        entityId: created.id,
        action: 'CR_CREATED',
        beforeState: null,
        afterState: serializeCrState(created),
        requestId: input.requestId,
      });

      const overlap = await this.findOverlappingFreezeWindow(
        tx,
        input.workspaceId,
        created.scheduledStart,
        created.scheduledEnd,
      );

      return this.toRecord(
        created,
        { code: asset.code, name: asset.name, status: asset.status },
        overlap !== null,
        input.actorId,
      );
    });
  }

  async submitChangeRequest(
    input: SubmitChangeRequestInput,
  ): Promise<ChangeRequestRecord> {
    return this.db.transaction(async (tx) => {
      const [cr] = await tx
        .select()
        .from(changeRequests)
        .where(
          and(
            eq(changeRequests.id, input.crId),
            eq(changeRequests.workspaceId, input.workspaceId),
          ),
        )
        .limit(1);

      if (!cr) {
        throw new DomainException({
          httpStatus: 404,
          code: ERROR_CODES.NOT_FOUND,
          params: { crId: input.crId },
        });
      }

      const [asset] = await tx
        .select()
        .from(techAssets)
        .where(
          and(
            eq(techAssets.id, cr.assetId),
            eq(techAssets.workspaceId, input.workspaceId),
          ),
        )
        .for('update');

      if (!asset) {
        throw new DomainException({
          httpStatus: 404,
          code: ERROR_CODES.NOT_FOUND,
          params: { assetId: cr.assetId },
        });
      }

      assertPlansMeetMinLength(cr.rollbackPlan, cr.postDeployTestPlan);

      const overlap = await this.findOverlappingFreezeWindow(
        tx,
        input.workspaceId,
        cr.scheduledStart,
        cr.scheduledEnd,
      );

      let nextStatus: CrStatus = 'PENDING_APPROVAL';
      if (cr.type === 'STANDARD') {
        assertAssetNotFrozenForCr(
          asset.status,
          cr.type,
          cr.isRefactorOnly,
          asset.code,
        );
        assertNoFreezeWindowOverlap(cr.type, overlap !== null, overlap?.name);
        nextStatus = 'APPROVED';
      }

      assertValidCrTransition(cr.status, nextStatus);

      const [updated] = await tx
        .update(changeRequests)
        .set({
          status: nextStatus,
          version: cr.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(changeRequests.id, cr.id),
            eq(changeRequests.workspaceId, input.workspaceId),
            eq(changeRequests.version, input.version),
          ),
        )
        .returning();

      if (!updated) {
        throw new DomainException({
          httpStatus: 409,
          code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
        });
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'change_requests',
        entityId: updated.id,
        action:
          nextStatus === 'APPROVED' ? 'CR_AUTO_APPROVED' : 'CR_SUBMITTED',
        beforeState: serializeCrState(cr),
        afterState: serializeCrState(updated),
        requestId: input.requestId,
      });

      return this.toRecord(
        updated,
        { code: asset.code, name: asset.name, status: asset.status },
        overlap !== null,
        input.actorId,
      );
    });
  }

  async approveChangeRequest(
    input: ApproveChangeRequestInput,
  ): Promise<ChangeRequestRecord> {
    return this.db.transaction(async (tx) => {
      const [cr] = await tx
        .select()
        .from(changeRequests)
        .where(
          and(
            eq(changeRequests.id, input.crId),
            eq(changeRequests.workspaceId, input.workspaceId),
          ),
        )
        .limit(1);

      if (!cr) {
        throw new DomainException({
          httpStatus: 404,
          code: ERROR_CODES.NOT_FOUND,
          params: { crId: input.crId },
        });
      }

      // Lock tech_assets row FOR UPDATE before evaluating Policy Gates
      const [asset] = await tx
        .select()
        .from(techAssets)
        .where(
          and(
            eq(techAssets.id, cr.assetId),
            eq(techAssets.workspaceId, input.workspaceId),
          ),
        )
        .for('update');

      if (!asset) {
        throw new DomainException({
          httpStatus: 404,
          code: ERROR_CODES.NOT_FOUND,
          params: { assetId: cr.assetId },
        });
      }

      assertValidCrTransition(cr.status, 'APPROVED');
      assertPlansMeetMinLength(cr.rollbackPlan, cr.postDeployTestPlan);
      assertAssetNotFrozenForCr(
        asset.status,
        cr.type,
        cr.isRefactorOnly,
        asset.code,
      );

      const overlap = await this.findOverlappingFreezeWindow(
        tx,
        input.workspaceId,
        cr.scheduledStart,
        cr.scheduledEnd,
      );
      assertNoFreezeWindowOverlap(cr.type, overlap !== null, overlap?.name);
      assertCrApprovalSoD(cr.createdBy, input.actorId);

      const [updated] = await tx
        .update(changeRequests)
        .set({
          status: 'APPROVED',
          approvedBy: input.actorId,
          version: cr.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(changeRequests.id, cr.id),
            eq(changeRequests.workspaceId, input.workspaceId),
            eq(changeRequests.version, input.version),
          ),
        )
        .returning();

      if (!updated) {
        throw new DomainException({
          httpStatus: 409,
          code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
        });
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'change_requests',
        entityId: updated.id,
        action: 'CR_APPROVED',
        beforeState: serializeCrState(cr),
        afterState: serializeCrState(updated),
        requestId: input.requestId,
      });

      return this.toRecord(
        updated,
        { code: asset.code, name: asset.name, status: asset.status },
        overlap !== null,
        input.actorId,
      );
    });
  }

  async rejectChangeRequest(
    input: RejectChangeRequestInput,
  ): Promise<ChangeRequestRecord> {
    return this.db.transaction(async (tx) => {
      const [cr] = await tx
        .select()
        .from(changeRequests)
        .where(
          and(
            eq(changeRequests.id, input.crId),
            eq(changeRequests.workspaceId, input.workspaceId),
          ),
        )
        .limit(1);

      if (!cr) {
        throw new DomainException({
          httpStatus: 404,
          code: ERROR_CODES.NOT_FOUND,
          params: { crId: input.crId },
        });
      }

      assertValidCrTransition(cr.status, 'REJECTED');

      const [updated] = await tx
        .update(changeRequests)
        .set({
          status: 'REJECTED',
          version: cr.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(changeRequests.id, cr.id),
            eq(changeRequests.workspaceId, input.workspaceId),
            eq(changeRequests.version, input.version),
          ),
        )
        .returning();

      if (!updated) {
        throw new DomainException({
          httpStatus: 409,
          code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
        });
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'change_requests',
        entityId: updated.id,
        action: 'CR_REJECTED',
        beforeState: serializeCrState(cr),
        afterState: serializeCrState(updated),
        requestId: input.requestId,
      });

      const [asset] = await tx
        .select({
          code: techAssets.code,
          name: techAssets.name,
          status: techAssets.status,
        })
        .from(techAssets)
        .where(eq(techAssets.id, cr.assetId))
        .limit(1);

      const overlap = await this.findOverlappingFreezeWindow(
        tx,
        input.workspaceId,
        cr.scheduledStart,
        cr.scheduledEnd,
      );

      return this.toRecord(
        updated,
        asset ?? { code: 'UNKNOWN', name: 'Unknown', status: 'ACTIVE' },
        overlap !== null,
        input.actorId,
      );
    });
  }

  async transitionChangeRequest(
    input: TransitionChangeRequestInput,
  ): Promise<ChangeRequestRecord> {
    return this.db.transaction(async (tx) => {
      const [cr] = await tx
        .select()
        .from(changeRequests)
        .where(
          and(
            eq(changeRequests.id, input.crId),
            eq(changeRequests.workspaceId, input.workspaceId),
          ),
        )
        .limit(1);

      if (!cr) {
        throw new DomainException({
          httpStatus: 404,
          code: ERROR_CODES.NOT_FOUND,
          params: { crId: input.crId },
        });
      }

      assertValidCrTransition(cr.status, input.targetStatus);
      const effectivePirUrl = input.pirReportUrl ?? cr.pirReportUrl;
      assertPirReportForClose(cr.status, input.targetStatus, effectivePirUrl);

      const [updated] = await tx
        .update(changeRequests)
        .set({
          status: input.targetStatus,
          ...(input.pirReportUrl !== undefined
            ? { pirReportUrl: input.pirReportUrl.trim() }
            : {}),
          version: cr.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(changeRequests.id, cr.id),
            eq(changeRequests.workspaceId, input.workspaceId),
            eq(changeRequests.version, input.version),
          ),
        )
        .returning();

      if (!updated) {
        throw new DomainException({
          httpStatus: 409,
          code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
        });
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'change_requests',
        entityId: updated.id,
        action: `CR_${input.targetStatus}`,
        beforeState: serializeCrState(cr),
        afterState: serializeCrState(updated),
        requestId: input.requestId,
      });

      const [asset] = await tx
        .select({
          code: techAssets.code,
          name: techAssets.name,
          status: techAssets.status,
        })
        .from(techAssets)
        .where(eq(techAssets.id, cr.assetId))
        .limit(1);

      const overlap = await this.findOverlappingFreezeWindow(
        tx,
        input.workspaceId,
        cr.scheduledStart,
        cr.scheduledEnd,
      );

      return this.toRecord(
        updated,
        asset ?? { code: 'UNKNOWN', name: 'Unknown', status: 'ACTIVE' },
        overlap !== null,
        input.actorId,
      );
    });
  }

  async listCrAuditLogs(
    workspaceId: string,
    crId: string,
  ): Promise<CrAuditLogRecord[]> {
    return this.db
      .select()
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.workspaceId, workspaceId),
          eq(auditLogs.entityType, 'change_requests'),
          eq(auditLogs.entityId, crId),
        ),
      )
      .orderBy(desc(auditLogs.createdAt));
  }

  async listFreezeWindows(workspaceId: string): Promise<FreezeWindowRecord[]> {
    return this.db
      .select()
      .from(freezeWindows)
      .where(eq(freezeWindows.workspaceId, workspaceId))
      .orderBy(desc(freezeWindows.startAt));
  }

  async createFreezeWindow(
    input: CreateFreezeWindowInput,
  ): Promise<FreezeWindowRecord> {
    return this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(freezeWindows)
        .values({
          workspaceId: input.workspaceId,
          name: input.name,
          startAt: input.startAt,
          endAt: input.endAt,
          isActive: input.isActive,
          createdBy: input.actorId,
        })
        .returning();

      if (!created) {
        throw new DomainException({
          httpStatus: 500,
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        });
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'freeze_windows',
        entityId: created.id,
        action: 'FREEZE_WINDOW_CREATED',
        beforeState: null,
        afterState: {
          id: created.id,
          name: created.name,
          startAt: created.startAt.toISOString(),
          endAt: created.endAt.toISOString(),
          isActive: created.isActive,
        },
        requestId: input.requestId,
      });

      return created;
    });
  }

  async updateFreezeWindow(
    input: UpdateFreezeWindowInput,
  ): Promise<FreezeWindowRecord> {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(freezeWindows)
        .where(
          and(
            eq(freezeWindows.id, input.freezeWindowId),
            eq(freezeWindows.workspaceId, input.workspaceId),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new DomainException({
          httpStatus: 404,
          code: ERROR_CODES.NOT_FOUND,
          params: { freezeWindowId: input.freezeWindowId },
        });
      }

      const nextStart = input.startAt ?? existing.startAt;
      const nextEnd = input.endAt ?? existing.endAt;
      if (nextEnd <= nextStart) {
        throw new DomainException({
          httpStatus: 400,
          code: ERROR_CODES.FREEZE_WINDOW_INVALID_RANGE,
        });
      }

      const [updated] = await tx
        .update(freezeWindows)
        .set({
          name: input.name ?? existing.name,
          startAt: nextStart,
          endAt: nextEnd,
          isActive: input.isActive ?? existing.isActive,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(freezeWindows.id, existing.id),
            eq(freezeWindows.workspaceId, input.workspaceId),
          ),
        )
        .returning();

      if (!updated) {
        throw new DomainException({
          httpStatus: 500,
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        });
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'freeze_windows',
        entityId: updated.id,
        action: 'FREEZE_WINDOW_UPDATED',
        beforeState: {
          name: existing.name,
          startAt: existing.startAt.toISOString(),
          endAt: existing.endAt.toISOString(),
          isActive: existing.isActive,
        },
        afterState: {
          name: updated.name,
          startAt: updated.startAt.toISOString(),
          endAt: updated.endAt.toISOString(),
          isActive: updated.isActive,
        },
        requestId: input.requestId,
      });

      return updated;
    });
  }

  async deleteFreezeWindow(input: DeleteFreezeWindowInput): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(freezeWindows)
        .where(
          and(
            eq(freezeWindows.id, input.freezeWindowId),
            eq(freezeWindows.workspaceId, input.workspaceId),
          ),
        )
        .returning();

      if (!deleted) {
        throw new DomainException({
          httpStatus: 404,
          code: ERROR_CODES.NOT_FOUND,
          params: { freezeWindowId: input.freezeWindowId },
        });
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'freeze_windows',
        entityId: deleted.id,
        action: 'FREEZE_WINDOW_DELETED',
        beforeState: {
          name: deleted.name,
          startAt: deleted.startAt.toISOString(),
          endAt: deleted.endAt.toISOString(),
          isActive: deleted.isActive,
        },
        afterState: null,
        requestId: input.requestId,
      });
    });
  }
}

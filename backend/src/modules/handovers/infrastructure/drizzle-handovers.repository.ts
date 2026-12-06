import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '@/infrastructure/database/database.module';
import {
  auditLogs,
  handoverChecklists,
  handoverItems,
  techAssets,
  users,
} from '@/infrastructure/database/schema';
import {
  GRANT_REVOCATION_PORT,
  type GrantRevocationPort,
} from '../application/ports/grant-revocation.port';
import type {
  HandoverItemRecord,
  HandoverRecord,
  HandoversRepositoryPort,
} from '../application/ports/handovers.repository.port';
import {
  assertHandoverTransition,
  assertSignOffGates,
} from '../domain/handover.state-machine';

const fromUser = alias(users, 'from_user');
const toUser = alias(users, 'to_user');

@Injectable()
export class DrizzleHandoversRepository implements HandoversRepositoryPort {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    @Inject(GRANT_REVOCATION_PORT)
    private readonly grantRevocation: GrantRevocationPort,
  ) {}

  async list(workspaceId: string): Promise<HandoverRecord[]> {
    const rows = await this.db
      .select({
        checklist: handoverChecklists,
        assetCode: techAssets.code,
        assetName: techAssets.name,
        assetCriticality: techAssets.criticality,
        fromUserName: fromUser.fullName,
        toUserName: toUser.fullName,
      })
      .from(handoverChecklists)
      .innerJoin(techAssets, eq(handoverChecklists.assetId, techAssets.id))
      .leftJoin(fromUser, eq(handoverChecklists.fromUserId, fromUser.id))
      .leftJoin(toUser, eq(handoverChecklists.toUserId, toUser.id))
      .where(eq(handoverChecklists.workspaceId, workspaceId))
      .orderBy(desc(handoverChecklists.createdAt));

    if (rows.length === 0) {
      return [];
    }

    const items = await this.db
      .select()
      .from(handoverItems)
      .orderBy(asc(handoverItems.createdAt));

    const itemsByChecklist = new Map<string, HandoverItemRecord[]>();
    for (const item of items) {
      const list = itemsByChecklist.get(item.checklistId);
      if (list) {
        list.push(item);
      } else {
        itemsByChecklist.set(item.checklistId, [item]);
      }
    }

    return rows.map((row) => ({
      ...row.checklist,
      assetCode: row.assetCode,
      assetName: row.assetName,
      assetCriticality: row.assetCriticality,
      fromUserName: row.fromUserName,
      toUserName: row.toUserName,
      items: itemsByChecklist.get(row.checklist.id) ?? [],
    }));
  }

  async findById(
    workspaceId: string,
    handoverId: string,
  ): Promise<HandoverRecord | null> {
    const [row] = await this.db
      .select({
        checklist: handoverChecklists,
        assetCode: techAssets.code,
        assetName: techAssets.name,
        assetCriticality: techAssets.criticality,
        fromUserName: fromUser.fullName,
        toUserName: toUser.fullName,
      })
      .from(handoverChecklists)
      .innerJoin(techAssets, eq(handoverChecklists.assetId, techAssets.id))
      .leftJoin(fromUser, eq(handoverChecklists.fromUserId, fromUser.id))
      .leftJoin(toUser, eq(handoverChecklists.toUserId, toUser.id))
      .where(
        and(
          eq(handoverChecklists.workspaceId, workspaceId),
          eq(handoverChecklists.id, handoverId),
        ),
      )
      .limit(1);

    if (!row) {
      return null;
    }

    const items = await this.db
      .select()
      .from(handoverItems)
      .where(eq(handoverItems.checklistId, row.checklist.id))
      .orderBy(asc(handoverItems.createdAt));

    return {
      ...row.checklist,
      assetCode: row.assetCode,
      assetName: row.assetName,
      assetCriticality: row.assetCriticality,
      fromUserName: row.fromUserName,
      toUserName: row.toUserName,
      items,
    };
  }

  async create(input: {
    workspaceId: string;
    assetId: string;
    fromUserId: string;
    toUserId: string;
    actorId: string;
    requestId: string;
    items: string[];
  }): Promise<HandoverRecord> {
    const createdId = await this.db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(handoverChecklists)
        .values({
          workspaceId: input.workspaceId,
          assetId: input.assetId,
          fromUserId: input.fromUserId,
          toUserId: input.toUserId,
          status: input.items.length > 0 ? 'DRY_RUN_PENDING' : 'INITIATED',
          receiverConfirmed: false,
        })
        .returning();

      if (!inserted) {
        throw new Error('Failed to create handover checklist');
      }

      if (input.items.length > 0) {
        await tx.insert(handoverItems).values(
          input.items.map((title) => ({
            checklistId: inserted.id,
            title,
          })),
        );
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'handover_checklists',
        entityId: inserted.id,
        action: 'HANDOVER_INITIATED',
        beforeState: null,
        afterState: {
          assetId: input.assetId,
          fromUserId: input.fromUserId,
          toUserId: input.toUserId,
          status: inserted.status,
        },
        requestId: input.requestId,
      });

      return inserted.id;
    });

    const record = await this.findById(input.workspaceId, createdId);
    if (!record) {
      throw new Error('Failed to reload created handover');
    }
    return record;
  }

  async attachItemEvidence(input: {
    workspaceId: string;
    handoverId: string;
    itemId: string;
    evidenceUrl: string;
    actorId: string;
    requestId: string;
  }): Promise<HandoverRecord | null> {
    const found = await this.db.transaction(async (tx) => {
      const [updatedItem] = await tx
        .update(handoverItems)
        .set({
          dryRunEvidenceUrl: input.evidenceUrl,
          verifiedAt: new Date(),
        })
        .where(
          and(
            eq(handoverItems.id, input.itemId),
            eq(handoverItems.checklistId, input.handoverId),
          ),
        )
        .returning();

      if (!updatedItem) {
        return false;
      }

      const [checklist] = await tx
        .select()
        .from(handoverChecklists)
        .where(
          and(
            eq(handoverChecklists.id, input.handoverId),
            eq(handoverChecklists.workspaceId, input.workspaceId),
          ),
        )
        .limit(1);

      if (!checklist) {
        return false;
      }

      const allItems = await tx
        .select()
        .from(handoverItems)
        .where(eq(handoverItems.checklistId, input.handoverId));

      const allHaveEvidence =
        allItems.length > 0 &&
        allItems.every((i) => Boolean(i.dryRunEvidenceUrl));

      const nextStatus = allHaveEvidence
        ? 'DRY_RUN_SUBMITTED'
        : checklist.status === 'INITIATED'
          ? 'DRY_RUN_PENDING'
          : checklist.status;

      if (nextStatus !== checklist.status) {
        await tx
          .update(handoverChecklists)
          .set({
            status: nextStatus,
            version: checklist.version + 1,
            updatedAt: new Date(),
          })
          .where(eq(handoverChecklists.id, checklist.id));
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'handover_items',
        entityId: updatedItem.id,
        action: 'HANDOVER_EVIDENCE_ATTACHED',
        beforeState: null,
        afterState: {
          checklistId: input.handoverId,
          dryRunEvidenceUrl: input.evidenceUrl,
          checklistStatus: nextStatus,
        },
        requestId: input.requestId,
      });

      return true;
    });

    if (!found) {
      return null;
    }
    return this.findById(input.workspaceId, input.handoverId);
  }

  async confirmReceiver(input: {
    workspaceId: string;
    handoverId: string;
    actorId: string;
    requestId: string;
  }): Promise<HandoverRecord | null> {
    const updated = await this.db.transaction(async (tx) => {
      const [checklist] = await tx
        .select()
        .from(handoverChecklists)
        .where(
          and(
            eq(handoverChecklists.id, input.handoverId),
            eq(handoverChecklists.workspaceId, input.workspaceId),
          ),
        )
        .limit(1);

      if (!checklist) {
        return false;
      }

      await tx
        .update(handoverChecklists)
        .set({
          receiverConfirmed: true,
          version: checklist.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(handoverChecklists.id, checklist.id));

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'handover_checklists',
        entityId: checklist.id,
        action: 'HANDOVER_RECEIVER_CONFIRMED',
        beforeState: { receiverConfirmed: checklist.receiverConfirmed },
        afterState: { receiverConfirmed: true },
        requestId: input.requestId,
      });

      return true;
    });

    if (!updated) {
      return null;
    }
    return this.findById(input.workspaceId, input.handoverId);
  }

  async signOffAndCompleteAtomic(input: {
    workspaceId: string;
    handoverId: string;
    actorId: string;
    requestId: string;
  }): Promise<HandoverRecord> {
    await this.db.transaction(async (tx) => {
      const [checklist] = await tx
        .select()
        .from(handoverChecklists)
        .where(
          and(
            eq(handoverChecklists.id, input.handoverId),
            eq(handoverChecklists.workspaceId, input.workspaceId),
          ),
        )
        .for('update');

      if (!checklist) {
        throw new DomainException({
          code: ERROR_CODES.NOT_FOUND,
          httpStatus: HttpStatus.NOT_FOUND,
          params: { handoverId: input.handoverId },
        });
      }

      const [asset] = await tx
        .select()
        .from(techAssets)
        .where(
          and(
            eq(techAssets.id, checklist.assetId),
            eq(techAssets.workspaceId, input.workspaceId),
            isNull(techAssets.deletedAt),
          ),
        )
        .for('update');

      if (!asset) {
        throw new DomainException({
          code: ERROR_CODES.NOT_FOUND,
          httpStatus: HttpStatus.NOT_FOUND,
          params: { assetId: checklist.assetId },
        });
      }

      const items = await tx
        .select()
        .from(handoverItems)
        .where(eq(handoverItems.checklistId, checklist.id));

      assertHandoverTransition(checklist.status, 'SIGNED_OFF');
      assertSignOffGates({
        actorId: input.actorId,
        fromUserId: checklist.fromUserId,
        toUserId: checklist.toUserId,
        receiverConfirmed: checklist.receiverConfirmed,
        assetCriticality: asset.criticality,
        items,
      });

      const now = new Date();

      await tx
        .update(handoverChecklists)
        .set({
          status: 'COMPLETED',
          signedOffBy: input.actorId,
          completedAt: now,
          version: checklist.version + 1,
          updatedAt: now,
        })
        .where(eq(handoverChecklists.id, checklist.id));

      await tx
        .update(techAssets)
        .set({
          primaryOwnerId: checklist.toUserId,
          version: asset.version + 1,
          updatedAt: now,
        })
        .where(eq(techAssets.id, asset.id));

      await this.grantRevocation.revokeActiveGrantsForAssetAndUser({
        workspaceId: input.workspaceId,
        assetId: asset.id,
        userId: checklist.fromUserId,
        actorId: input.actorId,
        requestId: input.requestId,
        tx,
      });

      await tx.insert(auditLogs).values([
        {
          workspaceId: input.workspaceId,
          actorId: input.actorId,
          entityType: 'handover_checklists',
          entityId: checklist.id,
          action: 'HANDOVER_COMPLETED',
          beforeState: {
            status: checklist.status,
            signedOffBy: checklist.signedOffBy,
          },
          afterState: {
            status: 'COMPLETED',
            signedOffBy: input.actorId,
            completedAt: now.toISOString(),
          },
          requestId: input.requestId,
        },
        {
          workspaceId: input.workspaceId,
          actorId: input.actorId,
          entityType: 'tech_assets',
          entityId: asset.id,
          action: 'ASSET_OWNER_TRANSFERRED',
          beforeState: {
            primaryOwnerId: asset.primaryOwnerId,
            version: asset.version,
          },
          afterState: {
            primaryOwnerId: checklist.toUserId,
            version: asset.version + 1,
          },
          requestId: input.requestId,
        },
      ]);
    });

    const reloaded = await this.findById(input.workspaceId, input.handoverId);
    if (!reloaded) {
      throw new Error('Failed to reload completed handover');
    }
    return reloaded;
  }
}

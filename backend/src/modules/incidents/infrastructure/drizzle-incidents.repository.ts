import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '@/infrastructure/database/database.module';
import {
  auditLogs,
  pirActionItems,
  postIncidentReviews,
  techAssets,
  techDebtEntries,
  users,
  type PirSourceType,
  type PirStatus,
} from '@/infrastructure/database/schema';
import type { IncidentsRepositoryPort } from '../application/ports/incidents.repository.port';
import type { PirActionItemRecord, PirRecord } from '../domain/incidents.types';

@Injectable()
export class DrizzleIncidentsRepository implements IncidentsRepositoryPort {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async list(workspaceId: string, status?: PirStatus): Promise<PirRecord[]> {
    const conditions = [eq(postIncidentReviews.workspaceId, workspaceId)];
    if (status) {
      conditions.push(eq(postIncidentReviews.status, status));
    }

    const rows = await this.db
      .select({
        id: postIncidentReviews.id,
        workspaceId: postIncidentReviews.workspaceId,
        code: postIncidentReviews.code,
        title: postIncidentReviews.title,
        sourceType: postIncidentReviews.sourceType,
        sourceId: postIncidentReviews.sourceId,
        assetId: postIncidentReviews.assetId,
        assetCode: techAssets.code,
        status: postIncidentReviews.status,
        rootCause: postIncidentReviews.rootCause,
        impactSummary: postIncidentReviews.impactSummary,
        createdBy: postIncidentReviews.createdBy,
        resolvedBy: postIncidentReviews.resolvedBy,
        createdAt: postIncidentReviews.createdAt,
        resolvedAt: postIncidentReviews.resolvedAt,
        updatedAt: postIncidentReviews.updatedAt,
      })
      .from(postIncidentReviews)
      .leftJoin(techAssets, eq(postIncidentReviews.assetId, techAssets.id))
      .where(and(...conditions))
      .orderBy(desc(postIncidentReviews.createdAt));

    if (rows.length === 0) return [];

    const pirIds = rows.map((r) => r.id);
    const items = await this.db
      .select({
        id: pirActionItems.id,
        pirId: pirActionItems.pirId,
        workspaceId: pirActionItems.workspaceId,
        title: pirActionItems.title,
        ownerId: pirActionItems.ownerId,
        ownerName: users.fullName,
        status: pirActionItems.status,
        linkedDebtId: pirActionItems.linkedDebtId,
        createdAt: pirActionItems.createdAt,
      })
      .from(pirActionItems)
      .leftJoin(users, eq(pirActionItems.ownerId, users.id))
      .where(inArray(pirActionItems.pirId, pirIds));

    const itemMap = new Map<string, PirActionItemRecord[]>();
    for (const item of items) {
      const list = itemMap.get(item.pirId) ?? [];
      list.push(item);
      itemMap.set(item.pirId, list);
    }

    return rows.map((r) => ({
      ...r,
      actionItems: itemMap.get(r.id) ?? [],
    }));
  }

  async findById(
    workspaceId: string,
    pirId: string,
  ): Promise<PirRecord | null> {
    const all = await this.list(workspaceId);
    return all.find((r) => r.id === pirId) ?? null;
  }

  async create(input: {
    workspaceId: string;
    title: string;
    sourceType: PirSourceType;
    sourceId: string;
    assetId: string | null;
    rootCause: string;
    impactSummary: string;
    actionItems: Array<{ title: string; ownerId?: string | null }>;
    actorId: string;
    requestId: string;
  }): Promise<PirRecord> {
    const code = `PIR-${Date.now().toString().slice(-6)}`;
    const [inserted] = await this.db
      .insert(postIncidentReviews)
      .values({
        workspaceId: input.workspaceId,
        code,
        title: input.title,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        assetId: input.assetId,
        status: 'OPEN',
        rootCause: input.rootCause,
        impactSummary: input.impactSummary,
        createdBy: input.actorId,
      })
      .returning();

    if (!inserted) {
      throw new Error('Failed to create PIR');
    }

    if (input.actionItems.length > 0) {
      await this.db.insert(pirActionItems).values(
        input.actionItems.map((item) => ({
          pirId: inserted.id,
          workspaceId: input.workspaceId,
          title: item.title,
          ownerId: item.ownerId ?? null,
        })),
      );
    }

    await this.db.insert(auditLogs).values({
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      entityType: 'post_incident_reviews',
      entityId: inserted.id,
      action: 'PIR_CREATED',
      beforeState: null,
      afterState: { code: inserted.code, sourceType: input.sourceType },
      requestId: input.requestId,
    });

    const record = await this.findById(input.workspaceId, inserted.id);
    if (!record) throw new Error('Created PIR not found');
    return record;
  }

  async update(input: {
    workspaceId: string;
    pirId: string;
    status?: PirStatus;
    rootCause?: string;
    impactSummary?: string;
    newActionItems?: Array<{ title: string; ownerId?: string | null }>;
    actorId: string;
    requestId: string;
  }): Promise<PirRecord | null> {
    const existing = await this.findById(input.workspaceId, input.pirId);
    if (!existing) return null;

    const now = new Date();
    await this.db
      .update(postIncidentReviews)
      .set({
        status: input.status ?? existing.status,
        rootCause: input.rootCause ?? existing.rootCause,
        impactSummary: input.impactSummary ?? existing.impactSummary,
        resolvedBy:
          input.status === 'RESOLVED' ? input.actorId : existing.resolvedBy,
        resolvedAt: input.status === 'RESOLVED' ? now : existing.resolvedAt,
        updatedAt: now,
      })
      .where(
        and(
          eq(postIncidentReviews.id, input.pirId),
          eq(postIncidentReviews.workspaceId, input.workspaceId),
        ),
      );

    if (input.newActionItems && input.newActionItems.length > 0) {
      await this.db.insert(pirActionItems).values(
        input.newActionItems.map((item) => ({
          pirId: input.pirId,
          workspaceId: input.workspaceId,
          title: item.title,
          ownerId: item.ownerId ?? null,
        })),
      );
    }

    await this.db.insert(auditLogs).values({
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      entityType: 'post_incident_reviews',
      entityId: input.pirId,
      action: 'PIR_UPDATED',
      beforeState: { status: existing.status },
      afterState: { status: input.status ?? existing.status },
      requestId: input.requestId,
    });

    return this.findById(input.workspaceId, input.pirId);
  }

  async convertActionItemToDebt(input: {
    workspaceId: string;
    pirId: string;
    itemId: string;
    assetId: string;
    title: string;
    description: string;
    prUrl: string;
    principalHours: string;
    interestRateWeekly: string;
    actorId: string;
    requestId: string;
  }): Promise<{ pir: PirRecord; debtId: string } | null> {
    const [item] = await this.db
      .select()
      .from(pirActionItems)
      .where(
        and(
          eq(pirActionItems.id, input.itemId),
          eq(pirActionItems.pirId, input.pirId),
          eq(pirActionItems.workspaceId, input.workspaceId),
        ),
      )
      .limit(1);

    if (!item) return null;

    const [debt] = await this.db
      .insert(techDebtEntries)
      .values({
        workspaceId: input.workspaceId,
        assetId: input.assetId,
        title: input.title,
        description: input.description,
        prUrl: input.prUrl,
        principalHours: input.principalHours,
        weeklyInterestRate: input.interestRateWeekly,
        accruedHours: input.principalHours,
        status: 'OPEN',
        createdBy: input.actorId,
      })
      .returning({ id: techDebtEntries.id });

    if (!debt) throw new Error('Failed to create tech debt from PIR action item');

    await this.db
      .update(pirActionItems)
      .set({
        status: 'CONVERTED_TO_DEBT',
        linkedDebtId: debt.id,
      })
      .where(eq(pirActionItems.id, input.itemId));

    await this.db.insert(auditLogs).values({
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      entityType: 'pir_action_items',
      entityId: input.itemId,
      action: 'PIR_ACTION_CONVERTED_TO_DEBT',
      beforeState: { status: item.status },
      afterState: { status: 'CONVERTED_TO_DEBT', linkedDebtId: debt.id },
      requestId: input.requestId,
    });

    const pir = await this.findById(input.workspaceId, input.pirId);
    if (!pir) return null;
    return { pir, debtId: debt.id };
  }
}

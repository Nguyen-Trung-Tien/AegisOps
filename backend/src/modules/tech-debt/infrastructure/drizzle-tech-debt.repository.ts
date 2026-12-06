import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  max,
  or,
  sql,
} from 'drizzle-orm';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '@/infrastructure/database/database.module';
import {
  type AssetStatus,
  type TechDebtStatus,
  auditLogs,
  debtInterestLogs,
  techAssets,
  techDebtEntries,
  users,
  workspaces,
} from '@/infrastructure/database/schema';
import {
  type ApprovePayoffInput,
  type CompoundWorkspaceResult,
  type CreateTechDebtInput,
  type CreateTechDebtResult,
  type DebtInterestLogRecord,
  type ListTechDebtsFilter,
  type PayoffOrWaiveResult,
  type SubmitPayoffPrInput,
  type TechDebtRecord,
  type TechDebtRepositoryPort,
  type WaiveDebtInput,
} from '../application/ports/tech-debt.repository.port';
import {
  assertDebtPayoffSoD,
  assertValidDebtTransition,
  calculateWeeklyCompound,
  shouldFreezeAsset,
} from '../domain/tech-debt.logic';

type DbTransaction = Parameters<Parameters<DrizzleDb['transaction']>[0]>[0];

type LockedAssetRow = Record<string, unknown> & {
  id: string;
  workspace_id: string;
  code: string;
  name: string;
  status: AssetStatus;
  debt_ceiling_hours: string;
  current_debt_hours: string;
  version: number;
};

@Injectable()
export class DrizzleTechDebtRepository implements TechDebtRepositoryPort {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  private async lockAssetRow(
    tx: DbTransaction,
    workspaceId: string,
    assetId: string,
  ): Promise<LockedAssetRow> {
    const rows = await tx.execute<LockedAssetRow>(sql`
      SELECT id, workspace_id, code, name, status, debt_ceiling_hours, current_debt_hours, version
      FROM tech_assets
      WHERE id = ${assetId} AND workspace_id = ${workspaceId} AND deleted_at IS NULL
      FOR UPDATE
    `);

    const asset = rows[0];
    if (!asset) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
      });
    }
    return asset;
  }

  private async recomputeAssetDebtSum(
    tx: DbTransaction,
    workspaceId: string,
    assetId: string,
  ): Promise<string> {
    const rows = await tx
      .select({
        accruedHours: techDebtEntries.accruedHours,
      })
      .from(techDebtEntries)
      .where(
        and(
          eq(techDebtEntries.workspaceId, workspaceId),
          eq(techDebtEntries.assetId, assetId),
          inArray(techDebtEntries.status, ['OPEN', 'PAYING_OFF']),
        ),
      );

    let total = new Decimal('0.00');
    for (const row of rows) {
      total = total.plus(new Decimal(row.accruedHours));
    }
    return total.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
  }

  async list(filter: ListTechDebtsFilter): Promise<{
    items: TechDebtRecord[];
    totalItems: number;
  }> {
    const conditions = [eq(techDebtEntries.workspaceId, filter.workspaceId)];

    if (filter.assetId) {
      conditions.push(eq(techDebtEntries.assetId, filter.assetId));
    }
    if (filter.status) {
      conditions.push(eq(techDebtEntries.status, filter.status));
    }
    if (filter.search) {
      const pattern = `%${filter.search}%`;
      const searchCond = or(
        ilike(techDebtEntries.title, pattern),
        ilike(techAssets.code, pattern),
        ilike(techAssets.name, pattern),
      );
      if (searchCond) conditions.push(searchCond);
    }

    const whereClause = and(...conditions);

    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(techDebtEntries)
      .innerJoin(techAssets, eq(techDebtEntries.assetId, techAssets.id))
      .where(whereClause);

    const rows = await this.db
      .select({
        id: techDebtEntries.id,
        workspaceId: techDebtEntries.workspaceId,
        assetId: techDebtEntries.assetId,
        assetCode: techAssets.code,
        assetName: techAssets.name,
        assetStatus: techAssets.status,
        assetDebtCeilingHours: techAssets.debtCeilingHours,
        title: techDebtEntries.title,
        description: techDebtEntries.description,
        prUrl: techDebtEntries.prUrl,
        principalHours: techDebtEntries.principalHours,
        weeklyInterestRate: techDebtEntries.weeklyInterestRate,
        accruedHours: techDebtEntries.accruedHours,
        status: techDebtEntries.status,
        createdBy: techDebtEntries.createdBy,
        createdByName: users.fullName,
        approvedPayoffBy: techDebtEntries.approvedPayoffBy,
        refactorPrUrl: techDebtEntries.refactorPrUrl,
        version: techDebtEntries.version,
        createdAt: techDebtEntries.createdAt,
        updatedAt: techDebtEntries.updatedAt,
      })
      .from(techDebtEntries)
      .innerJoin(techAssets, eq(techDebtEntries.assetId, techAssets.id))
      .innerJoin(users, eq(techDebtEntries.createdBy, users.id))
      .where(whereClause)
      .orderBy(desc(techDebtEntries.createdAt))
      .limit(filter.limit)
      .offset((filter.page - 1) * filter.limit);

    return {
      items: rows,
      totalItems: countRow?.count ?? 0,
    };
  }

  async findById(
    workspaceId: string,
    debtId: string,
  ): Promise<TechDebtRecord | null> {
    const [row] = await this.db
      .select({
        id: techDebtEntries.id,
        workspaceId: techDebtEntries.workspaceId,
        assetId: techDebtEntries.assetId,
        assetCode: techAssets.code,
        assetName: techAssets.name,
        assetStatus: techAssets.status,
        assetDebtCeilingHours: techAssets.debtCeilingHours,
        title: techDebtEntries.title,
        description: techDebtEntries.description,
        prUrl: techDebtEntries.prUrl,
        principalHours: techDebtEntries.principalHours,
        weeklyInterestRate: techDebtEntries.weeklyInterestRate,
        accruedHours: techDebtEntries.accruedHours,
        status: techDebtEntries.status,
        createdBy: techDebtEntries.createdBy,
        createdByName: users.fullName,
        approvedPayoffBy: techDebtEntries.approvedPayoffBy,
        refactorPrUrl: techDebtEntries.refactorPrUrl,
        version: techDebtEntries.version,
        createdAt: techDebtEntries.createdAt,
        updatedAt: techDebtEntries.updatedAt,
      })
      .from(techDebtEntries)
      .innerJoin(techAssets, eq(techDebtEntries.assetId, techAssets.id))
      .innerJoin(users, eq(techDebtEntries.createdBy, users.id))
      .where(
        and(
          eq(techDebtEntries.workspaceId, workspaceId),
          eq(techDebtEntries.id, debtId),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  async listInterestLogs(
    workspaceId: string,
    debtId: string,
  ): Promise<DebtInterestLogRecord[]> {
    const rows = await this.db
      .select({
        id: debtInterestLogs.id,
        debtEntryId: debtInterestLogs.debtEntryId,
        weekIndex: debtInterestLogs.weekIndex,
        previousHours: debtInterestLogs.previousHours,
        interestAdded: debtInterestLogs.interestAdded,
        newTotalHours: debtInterestLogs.newTotalHours,
        calculatedAt: debtInterestLogs.calculatedAt,
      })
      .from(debtInterestLogs)
      .innerJoin(
        techDebtEntries,
        eq(debtInterestLogs.debtEntryId, techDebtEntries.id),
      )
      .where(
        and(
          eq(techDebtEntries.workspaceId, workspaceId),
          eq(debtInterestLogs.debtEntryId, debtId),
        ),
      )
      .orderBy(asc(debtInterestLogs.weekIndex));

    return rows;
  }

  async createAndEvaluateCeiling(
    input: CreateTechDebtInput,
  ): Promise<CreateTechDebtResult> {
    return this.db.transaction(async (tx) => {
      const asset = await this.lockAssetRow(tx, input.workspaceId, input.assetId);

      const principalFormatted = new Decimal(input.principalHours)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toFixed(2);
      const rateFormatted = new Decimal(input.weeklyInterestRate)
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
        .toFixed(4);

      const [created] = await tx
        .insert(techDebtEntries)
        .values({
          workspaceId: input.workspaceId,
          assetId: input.assetId,
          title: input.title,
          description: input.description,
          prUrl: input.prUrl,
          principalHours: principalFormatted,
          weeklyInterestRate: rateFormatted,
          accruedHours: principalFormatted,
          status: 'OPEN',
          createdBy: input.actorId,
        })
        .returning();

      if (!created) {
        throw new DomainException({
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
          httpStatus: HttpStatus.INTERNAL_SERVER_ERROR,
        });
      }

      const newDebtSum = await this.recomputeAssetDebtSum(
        tx,
        input.workspaceId,
        input.assetId,
      );

      const shouldFreeze =
        asset.status === 'ACTIVE' &&
        shouldFreezeAsset(newDebtSum, asset.debt_ceiling_hours);
      const nextAssetStatus: AssetStatus = shouldFreeze
        ? 'FROZEN_FOR_REFACTOR'
        : asset.status;

      await tx
        .update(techAssets)
        .set({
          currentDebtHours: newDebtSum,
          status: nextAssetStatus,
          version: asset.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(techAssets.id, asset.id));

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'tech_debt_entries',
        entityId: created.id,
        action: 'TECH_DEBT_CREATED',
        beforeState: null,
        afterState: {
          assetId: created.assetId,
          principalHours: created.principalHours,
          weeklyInterestRate: created.weeklyInterestRate,
          status: created.status,
        },
        requestId: input.requestId,
      });

      let assetFrozenEvent: CreateTechDebtResult['assetFrozenEvent'] = null;
      if (shouldFreeze) {
        await tx.insert(auditLogs).values({
          workspaceId: input.workspaceId,
          actorId: input.actorId,
          entityType: 'tech_assets',
          entityId: asset.id,
          action: 'ASSET_FROZEN',
          beforeState: {
            status: asset.status,
            currentDebtHours: asset.current_debt_hours,
          },
          afterState: {
            status: 'FROZEN_FOR_REFACTOR',
            currentDebtHours: newDebtSum,
            debtCeilingHours: asset.debt_ceiling_hours,
          },
          requestId: input.requestId,
        });

        assetFrozenEvent = {
          workspaceId: input.workspaceId,
          assetId: asset.id,
          assetCode: asset.code,
          currentDebtHours: newDebtSum,
          debtCeilingHours: asset.debt_ceiling_hours,
        };
      }

      const [creator] = await tx
        .select({ fullName: users.fullName })
        .from(users)
        .where(eq(users.id, input.actorId))
        .limit(1);

      return {
        entry: {
          ...created,
          assetCode: asset.code,
          assetName: asset.name,
          assetStatus: nextAssetStatus,
          assetDebtCeilingHours: asset.debt_ceiling_hours,
          createdByName: creator?.fullName ?? 'Unknown',
        },
        assetFrozenEvent,
      };
    });
  }

  async submitPayoffPr(input: SubmitPayoffPrInput): Promise<TechDebtRecord> {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(techDebtEntries)
        .where(
          and(
            eq(techDebtEntries.workspaceId, input.workspaceId),
            eq(techDebtEntries.id, input.debtId),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new DomainException({
          code: ERROR_CODES.NOT_FOUND,
          httpStatus: HttpStatus.NOT_FOUND,
        });
      }

      assertValidDebtTransition(existing.status, 'PAYING_OFF');

      const [updated] = await tx
        .update(techDebtEntries)
        .set({
          status: 'PAYING_OFF',
          refactorPrUrl: input.refactorPrUrl,
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(techDebtEntries.id, input.debtId),
            eq(techDebtEntries.version, input.version),
          ),
        )
        .returning();

      if (!updated) {
        throw new DomainException({
          code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
          httpStatus: HttpStatus.CONFLICT,
        });
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'tech_debt_entries',
        entityId: updated.id,
        action: 'TECH_DEBT_PAYOFF_SUBMITTED',
        beforeState: {
          status: existing.status,
          refactorPrUrl: existing.refactorPrUrl,
        },
        afterState: {
          status: updated.status,
          refactorPrUrl: updated.refactorPrUrl,
        },
        requestId: input.requestId,
      });

      const record = await this.findByIdInTx(tx, input.workspaceId, updated.id);
      return record;
    });
  }

  async approvePayoffAndEvaluateCeiling(
    input: ApprovePayoffInput,
  ): Promise<PayoffOrWaiveResult> {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(techDebtEntries)
        .where(
          and(
            eq(techDebtEntries.workspaceId, input.workspaceId),
            eq(techDebtEntries.id, input.debtId),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new DomainException({
          code: ERROR_CODES.NOT_FOUND,
          httpStatus: HttpStatus.NOT_FOUND,
        });
      }

      assertDebtPayoffSoD(existing.createdBy, input.actorId);
      assertValidDebtTransition(existing.status, 'PAID');

      const finalRefactorPrUrl = input.refactorPrUrl ?? existing.refactorPrUrl;
      if (!finalRefactorPrUrl || finalRefactorPrUrl.trim().length === 0) {
        throw new DomainException({
          code: ERROR_CODES.DEBT_REFACTOR_PR_REQUIRED,
          httpStatus: HttpStatus.BAD_REQUEST,
        });
      }

      const asset = await this.lockAssetRow(
        tx,
        input.workspaceId,
        existing.assetId,
      );

      const [updated] = await tx
        .update(techDebtEntries)
        .set({
          status: 'PAID',
          refactorPrUrl: finalRefactorPrUrl,
          approvedPayoffBy: input.actorId,
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(techDebtEntries.id, input.debtId),
            eq(techDebtEntries.version, input.version),
          ),
        )
        .returning();

      if (!updated) {
        throw new DomainException({
          code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
          httpStatus: HttpStatus.CONFLICT,
        });
      }

      const newDebtSum = await this.recomputeAssetDebtSum(
        tx,
        input.workspaceId,
        existing.assetId,
      );

      const shouldUnfreeze =
        asset.status === 'FROZEN_FOR_REFACTOR' &&
        !shouldFreezeAsset(newDebtSum, asset.debt_ceiling_hours);
      const nextAssetStatus: AssetStatus = shouldUnfreeze
        ? 'ACTIVE'
        : asset.status;

      await tx
        .update(techAssets)
        .set({
          currentDebtHours: newDebtSum,
          status: nextAssetStatus,
          version: asset.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(techAssets.id, asset.id));

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'tech_debt_entries',
        entityId: updated.id,
        action: 'TECH_DEBT_PAYOFF_APPROVED',
        beforeState: {
          status: existing.status,
          approvedPayoffBy: existing.approvedPayoffBy,
        },
        afterState: {
          status: updated.status,
          approvedPayoffBy: updated.approvedPayoffBy,
          refactorPrUrl: updated.refactorPrUrl,
        },
        requestId: input.requestId,
      });

      let assetUnfrozenEvent: PayoffOrWaiveResult['assetUnfrozenEvent'] = null;
      if (shouldUnfreeze) {
        await tx.insert(auditLogs).values({
          workspaceId: input.workspaceId,
          actorId: input.actorId,
          entityType: 'tech_assets',
          entityId: asset.id,
          action: 'ASSET_UNFROZEN',
          beforeState: {
            status: asset.status,
            currentDebtHours: asset.current_debt_hours,
          },
          afterState: {
            status: 'ACTIVE',
            currentDebtHours: newDebtSum,
            debtCeilingHours: asset.debt_ceiling_hours,
          },
          requestId: input.requestId,
        });

        assetUnfrozenEvent = {
          workspaceId: input.workspaceId,
          assetId: asset.id,
          assetCode: asset.code,
          currentDebtHours: newDebtSum,
          debtCeilingHours: asset.debt_ceiling_hours,
        };
      }

      const record = await this.findByIdInTx(tx, input.workspaceId, updated.id);
      return {
        entry: record,
        assetUnfrozenEvent,
      };
    });
  }

  async waiveAndEvaluateCeiling(
    input: WaiveDebtInput,
  ): Promise<PayoffOrWaiveResult> {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(techDebtEntries)
        .where(
          and(
            eq(techDebtEntries.workspaceId, input.workspaceId),
            eq(techDebtEntries.id, input.debtId),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new DomainException({
          code: ERROR_CODES.NOT_FOUND,
          httpStatus: HttpStatus.NOT_FOUND,
        });
      }

      assertValidDebtTransition(existing.status, 'WAIVED');

      const asset = await this.lockAssetRow(
        tx,
        input.workspaceId,
        existing.assetId,
      );

      const [updated] = await tx
        .update(techDebtEntries)
        .set({
          status: 'WAIVED',
          approvedPayoffBy: input.actorId,
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(techDebtEntries.id, input.debtId),
            eq(techDebtEntries.version, input.version),
          ),
        )
        .returning();

      if (!updated) {
        throw new DomainException({
          code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
          httpStatus: HttpStatus.CONFLICT,
        });
      }

      const newDebtSum = await this.recomputeAssetDebtSum(
        tx,
        input.workspaceId,
        existing.assetId,
      );

      const shouldUnfreeze =
        asset.status === 'FROZEN_FOR_REFACTOR' &&
        !shouldFreezeAsset(newDebtSum, asset.debt_ceiling_hours);
      const nextAssetStatus: AssetStatus = shouldUnfreeze
        ? 'ACTIVE'
        : asset.status;

      await tx
        .update(techAssets)
        .set({
          currentDebtHours: newDebtSum,
          status: nextAssetStatus,
          version: asset.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(techAssets.id, asset.id));

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'tech_debt_entries',
        entityId: updated.id,
        action: 'TECH_DEBT_WAIVED',
        beforeState: { status: existing.status },
        afterState: {
          status: updated.status,
          reason: input.reason ?? null,
        },
        requestId: input.requestId,
      });

      let assetUnfrozenEvent: PayoffOrWaiveResult['assetUnfrozenEvent'] = null;
      if (shouldUnfreeze) {
        await tx.insert(auditLogs).values({
          workspaceId: input.workspaceId,
          actorId: input.actorId,
          entityType: 'tech_assets',
          entityId: asset.id,
          action: 'ASSET_UNFROZEN',
          beforeState: {
            status: asset.status,
            currentDebtHours: asset.current_debt_hours,
          },
          afterState: {
            status: 'ACTIVE',
            currentDebtHours: newDebtSum,
            debtCeilingHours: asset.debt_ceiling_hours,
          },
          requestId: input.requestId,
        });

        assetUnfrozenEvent = {
          workspaceId: input.workspaceId,
          assetId: asset.id,
          assetCode: asset.code,
          currentDebtHours: newDebtSum,
          debtCeilingHours: asset.debt_ceiling_hours,
        };
      }

      const record = await this.findByIdInTx(tx, input.workspaceId, updated.id);
      return {
        entry: record,
        assetUnfrozenEvent,
      };
    });
  }

  async compoundWorkspaceInterest(params: {
    workspaceId: string;
    weekIndex?: number;
    requestId?: string;
  }): Promise<CompoundWorkspaceResult> {
    return this.db.transaction(async (tx) => {
      const openEntries = await tx
        .select()
        .from(techDebtEntries)
        .where(
          and(
            eq(techDebtEntries.workspaceId, params.workspaceId),
            inArray(techDebtEntries.status, ['OPEN', 'PAYING_OFF']),
          ),
        );

      if (openEntries.length === 0) {
        return {
          workspaceId: params.workspaceId,
          entriesCompounded: 0,
          frozenAssets: [],
        };
      }

      const entriesByAsset = new Map<string, typeof openEntries>();
      for (const entry of openEntries) {
        const list = entriesByAsset.get(entry.assetId) ?? [];
        list.push(entry);
        entriesByAsset.set(entry.assetId, list);
      }

      let entriesCompounded = 0;
      const frozenAssets: CompoundWorkspaceResult['frozenAssets'] = [];

      for (const [assetId, assetEntries] of entriesByAsset.entries()) {
        const asset = await this.lockAssetRow(tx, params.workspaceId, assetId);

        for (const entry of assetEntries) {
          const [maxWeekRow] = await tx
            .select({ maxWeek: max(debtInterestLogs.weekIndex) })
            .from(debtInterestLogs)
            .where(eq(debtInterestLogs.debtEntryId, entry.id));

          const targetWeekIndex =
            params.weekIndex ?? (maxWeekRow?.maxWeek ?? 0) + 1;

          // Idempotency guard against duplicate weekly calculation (EC-03)
          const [existingLog] = await tx
            .select({ id: debtInterestLogs.id })
            .from(debtInterestLogs)
            .where(
              and(
                eq(debtInterestLogs.debtEntryId, entry.id),
                eq(debtInterestLogs.weekIndex, targetWeekIndex),
              ),
            )
            .limit(1);

          if (existingLog) {
            continue;
          }

          const step = calculateWeeklyCompound(
            entry.accruedHours,
            entry.weeklyInterestRate,
          );

          await tx.insert(debtInterestLogs).values({
            debtEntryId: entry.id,
            weekIndex: targetWeekIndex,
            previousHours: step.previousHours,
            interestAdded: step.interestAdded,
            newTotalHours: step.newTotalHours,
          });

          await tx
            .update(techDebtEntries)
            .set({
              accruedHours: step.newTotalHours,
              version: entry.version + 1,
              updatedAt: new Date(),
            })
            .where(eq(techDebtEntries.id, entry.id));

          entriesCompounded += 1;
        }

        const newDebtSum = await this.recomputeAssetDebtSum(
          tx,
          params.workspaceId,
          assetId,
        );
        const shouldFreeze =
          asset.status === 'ACTIVE' &&
          shouldFreezeAsset(newDebtSum, asset.debt_ceiling_hours);
        const nextStatus: AssetStatus = shouldFreeze
          ? 'FROZEN_FOR_REFACTOR'
          : asset.status;

        await tx
          .update(techAssets)
          .set({
            currentDebtHours: newDebtSum,
            status: nextStatus,
            version: asset.version + 1,
            updatedAt: new Date(),
          })
          .where(eq(techAssets.id, asset.id));

        if (shouldFreeze) {
          await tx.insert(auditLogs).values({
            workspaceId: params.workspaceId,
            actorId: null,
            entityType: 'tech_assets',
            entityId: asset.id,
            action: 'ASSET_FROZEN',
            beforeState: {
              status: asset.status,
              currentDebtHours: asset.current_debt_hours,
            },
            afterState: {
              status: 'FROZEN_FOR_REFACTOR',
              currentDebtHours: newDebtSum,
              debtCeilingHours: asset.debt_ceiling_hours,
            },
            requestId: params.requestId ?? null,
          });

          frozenAssets.push({
            workspaceId: params.workspaceId,
            assetId: asset.id,
            assetCode: asset.code,
            currentDebtHours: newDebtSum,
            debtCeilingHours: asset.debt_ceiling_hours,
          });
        }
      }

      return {
        workspaceId: params.workspaceId,
        entriesCompounded,
        frozenAssets,
      };
    });
  }

  async listActiveWorkspaceIds(): Promise<string[]> {
    const rows = await this.db
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(isNull(workspaces.deletedAt));
    return rows.map((r) => r.id);
  }

  private async findByIdInTx(
    tx: DbTransaction,
    workspaceId: string,
    debtId: string,
  ): Promise<TechDebtRecord> {
    const [row] = await tx
      .select({
        id: techDebtEntries.id,
        workspaceId: techDebtEntries.workspaceId,
        assetId: techDebtEntries.assetId,
        assetCode: techAssets.code,
        assetName: techAssets.name,
        assetStatus: techAssets.status,
        assetDebtCeilingHours: techAssets.debtCeilingHours,
        title: techDebtEntries.title,
        description: techDebtEntries.description,
        prUrl: techDebtEntries.prUrl,
        principalHours: techDebtEntries.principalHours,
        weeklyInterestRate: techDebtEntries.weeklyInterestRate,
        accruedHours: techDebtEntries.accruedHours,
        status: techDebtEntries.status,
        createdBy: techDebtEntries.createdBy,
        createdByName: users.fullName,
        approvedPayoffBy: techDebtEntries.approvedPayoffBy,
        refactorPrUrl: techDebtEntries.refactorPrUrl,
        version: techDebtEntries.version,
        createdAt: techDebtEntries.createdAt,
        updatedAt: techDebtEntries.updatedAt,
      })
      .from(techDebtEntries)
      .innerJoin(techAssets, eq(techDebtEntries.assetId, techAssets.id))
      .innerJoin(users, eq(techDebtEntries.createdBy, users.id))
      .where(
        and(
          eq(techDebtEntries.workspaceId, workspaceId),
          eq(techDebtEntries.id, debtId),
        ),
      )
      .limit(1);

    if (!row) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
      });
    }
    return row;
  }
}

import { EventEmitter2 } from '@nestjs/event-emitter';
import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type {
  AssetStatus,
  TechDebtStatus,
} from '@/infrastructure/database/schema';
import {
  assertDebtPayoffSoD,
  assertValidDebtTransition,
  calculateWeeklyCompound,
  shouldFreezeAsset,
} from '../domain/tech-debt.logic';
import type {
  ApprovePayoffInput,
  CompoundWorkspaceResult,
  CreateTechDebtInput,
  CreateTechDebtResult,
  DebtInterestLogRecord,
  ListTechDebtsFilter,
  PayoffOrWaiveResult,
  SubmitPayoffPrInput,
  TechDebtRecord,
  TechDebtRepositoryPort,
  WaiveDebtInput,
} from './ports/tech-debt.repository.port';
import {
  ApprovePayoffUseCase,
  CompoundWorkspaceInterestUseCase,
  CreateTechDebtUseCase,
  SubmitPayoffPrUseCase,
} from './use-cases/tech-debt.use-cases';

class InMemoryTechDebtHarness implements TechDebtRepositoryPort {
  public asset = {
    id: 'asset-1',
    workspaceId: 'ws-1',
    code: 'PAY-CORE',
    name: 'Payment Core',
    status: 'ACTIVE' as AssetStatus,
    debtCeilingHours: '20.00',
    currentDebtHours: '0.00',
    version: 1,
  };

  public entries: TechDebtRecord[] = [];
  public interestLogs: DebtInterestLogRecord[] = [];
  public auditLogs: Array<{
    entityType: string;
    entityId: string;
    action: string;
  }> = [];
  public lockedAssetIds: string[] = [];

  private recomputeDebt(): string {
    return this.entries
      .filter((e) => e.status === 'OPEN' || e.status === 'PAYING_OFF')
      .reduce((acc, e) => acc.plus(new Decimal(e.accruedHours)), new Decimal(0))
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      .toFixed(2);
  }

  async list(filter: ListTechDebtsFilter) {
    const items = this.entries.filter(
      (e) => e.workspaceId === filter.workspaceId,
    );
    return { items, totalItems: items.length };
  }

  async findById(workspaceId: string, debtId: string) {
    return (
      this.entries.find(
        (e) => e.workspaceId === workspaceId && e.id === debtId,
      ) ?? null
    );
  }

  async listInterestLogs(_workspaceId: string, debtId: string) {
    return this.interestLogs.filter((l) => l.debtEntryId === debtId);
  }

  async createAndEvaluateCeiling(
    input: CreateTechDebtInput,
  ): Promise<CreateTechDebtResult> {
    this.lockedAssetIds.push(input.assetId);
    const entry: TechDebtRecord = {
      id: `debt-${this.entries.length + 1}`,
      workspaceId: input.workspaceId,
      assetId: input.assetId,
      assetCode: this.asset.code,
      assetName: this.asset.name,
      assetStatus: this.asset.status,
      assetDebtCeilingHours: this.asset.debtCeilingHours,
      title: input.title,
      description: input.description,
      prUrl: input.prUrl,
      principalHours: input.principalHours,
      weeklyInterestRate: input.weeklyInterestRate,
      accruedHours: input.principalHours,
      status: 'OPEN',
      createdBy: input.actorId,
      createdByName: 'Developer',
      approvedPayoffBy: null,
      refactorPrUrl: null,
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.entries.push(entry);

    const newSum = this.recomputeDebt();
    this.asset.currentDebtHours = newSum;
    let frozenEvent: CreateTechDebtResult['assetFrozenEvent'] = null;
    if (
      this.asset.status === 'ACTIVE' &&
      shouldFreezeAsset(newSum, this.asset.debtCeilingHours)
    ) {
      this.asset.status = 'FROZEN_FOR_REFACTOR';
      entry.assetStatus = 'FROZEN_FOR_REFACTOR';
      this.auditLogs.push({
        entityType: 'tech_assets',
        entityId: this.asset.id,
        action: 'ASSET_FROZEN',
      });
      frozenEvent = {
        workspaceId: input.workspaceId,
        assetId: this.asset.id,
        assetCode: this.asset.code,
        currentDebtHours: newSum,
        debtCeilingHours: this.asset.debtCeilingHours,
      };
    }

    return { entry, assetFrozenEvent: frozenEvent };
  }

  async submitPayoffPr(input: SubmitPayoffPrInput): Promise<TechDebtRecord> {
    const entry = this.entries.find((e) => e.id === input.debtId);
    if (!entry) throw new Error('Not found');
    assertValidDebtTransition(entry.status, 'PAYING_OFF');
    entry.status = 'PAYING_OFF';
    entry.refactorPrUrl = input.refactorPrUrl;
    entry.version += 1;
    return entry;
  }

  async approvePayoffAndEvaluateCeiling(
    input: ApprovePayoffInput,
  ): Promise<PayoffOrWaiveResult> {
    const entry = this.entries.find((e) => e.id === input.debtId);
    if (!entry) throw new Error('Not found');

    assertDebtPayoffSoD(entry.createdBy, input.actorId);
    assertValidDebtTransition(entry.status, 'PAID');

    const prUrl = input.refactorPrUrl ?? entry.refactorPrUrl;
    if (!prUrl) {
      throw new DomainException({
        code: ERROR_CODES.DEBT_REFACTOR_PR_REQUIRED,
        httpStatus: 400,
      });
    }

    this.lockedAssetIds.push(entry.assetId);
    entry.status = 'PAID' as TechDebtStatus;
    entry.refactorPrUrl = prUrl;
    entry.approvedPayoffBy = input.actorId;
    entry.version += 1;

    const newSum = this.recomputeDebt();
    this.asset.currentDebtHours = newSum;

    let assetUnfrozenEvent: PayoffOrWaiveResult['assetUnfrozenEvent'] = null;
    if (
      this.asset.status === 'FROZEN_FOR_REFACTOR' &&
      !shouldFreezeAsset(newSum, this.asset.debtCeilingHours)
    ) {
      this.asset.status = 'ACTIVE';
      entry.assetStatus = 'ACTIVE';
      this.auditLogs.push({
        entityType: 'tech_assets',
        entityId: this.asset.id,
        action: 'ASSET_UNFROZEN',
      });
      assetUnfrozenEvent = {
        workspaceId: input.workspaceId,
        assetId: this.asset.id,
        assetCode: this.asset.code,
        currentDebtHours: newSum,
        debtCeilingHours: this.asset.debtCeilingHours,
      };
    }

    return { entry, assetUnfrozenEvent };
  }

  async waiveAndEvaluateCeiling(
    _input: WaiveDebtInput,
  ): Promise<PayoffOrWaiveResult> {
    throw new Error('Not needed in this test');
  }

  async compoundWorkspaceInterest(params: {
    workspaceId: string;
    weekIndex?: number;
  }): Promise<CompoundWorkspaceResult> {
    this.lockedAssetIds.push(this.asset.id);
    let count = 0;
    for (const entry of this.entries) {
      if (entry.status !== 'OPEN' && entry.status !== 'PAYING_OFF') continue;
      const week = params.weekIndex ?? this.interestLogs.length + 1;
      const exists = this.interestLogs.some(
        (l) => l.debtEntryId === entry.id && l.weekIndex === week,
      );
      if (exists) continue;

      const step = calculateWeeklyCompound(
        entry.accruedHours,
        entry.weeklyInterestRate,
      );
      this.interestLogs.push({
        id: `log-${this.interestLogs.length + 1}`,
        debtEntryId: entry.id,
        weekIndex: week,
        previousHours: step.previousHours,
        interestAdded: step.interestAdded,
        newTotalHours: step.newTotalHours,
        calculatedAt: new Date(),
      });
      entry.accruedHours = step.newTotalHours;
      count += 1;
    }

    const newSum = this.recomputeDebt();
    this.asset.currentDebtHours = newSum;
    const frozenAssets: CompoundWorkspaceResult['frozenAssets'] = [];
    if (
      this.asset.status === 'ACTIVE' &&
      shouldFreezeAsset(newSum, this.asset.debtCeilingHours)
    ) {
      this.asset.status = 'FROZEN_FOR_REFACTOR';
      this.auditLogs.push({
        entityType: 'tech_assets',
        entityId: this.asset.id,
        action: 'ASSET_FROZEN',
      });
      frozenAssets.push({
        workspaceId: params.workspaceId,
        assetId: this.asset.id,
        assetCode: this.asset.code,
        currentDebtHours: newSum,
        debtCeilingHours: this.asset.debtCeilingHours,
      });
    }

    return {
      workspaceId: params.workspaceId,
      entriesCompounded: count,
      frozenAssets,
    };
  }

  async listActiveWorkspaceIds() {
    return ['ws-1'];
  }
}

describe('Tech Debt Integration (SoD, Compounding & Debt Ceiling Gate)', () => {
  it('blocks self-approval with SOD_SELF_APPROVAL_FORBIDDEN', async () => {
    const harness = new InMemoryTechDebtHarness();
    const events = new EventEmitter2();
    const createUc = new CreateTechDebtUseCase(harness, events);
    const submitPrUc = new SubmitPayoffPrUseCase(harness);
    const approveUc = new ApprovePayoffUseCase(harness, events);

    const created = await createUc.execute({
      workspaceId: 'ws-1',
      assetId: 'asset-1',
      title: 'Skip circuit breaker',
      description: 'Needs circuit breaker refactor',
      prUrl: 'https://github.com/org/repo/pull/1',
      principalHours: '10.00',
      weeklyInterestRate: '0.1000',
      actorId: 'dev-1',
      requestId: 'req-1',
    });

    const payingOff = await submitPrUc.execute({
      workspaceId: 'ws-1',
      debtId: created.id,
      refactorPrUrl: 'https://github.com/org/repo/pull/2',
      version: created.version,
      actorId: 'dev-1',
      requestId: 'req-2',
    });

    await expect(
      approveUc.execute({
        workspaceId: 'ws-1',
        debtId: payingOff.id,
        version: payingOff.version,
        actorId: 'dev-1',
        requestId: 'req-3',
      }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.SOD_SELF_APPROVAL_FORBIDDEN,
    });
  });

  it('freezes asset to FROZEN_FOR_REFACTOR on compounding >= ceiling and reopens to ACTIVE on payoff', async () => {
    const harness = new InMemoryTechDebtHarness();
    const events = new EventEmitter2();
    const emitted: string[] = [];
    events.on('asset.frozen', () => emitted.push('asset.frozen'));
    events.on('asset.unfrozen', () => emitted.push('asset.unfrozen'));

    const createUc = new CreateTechDebtUseCase(harness, events);
    const compoundUc = new CompoundWorkspaceInterestUseCase(harness, events);
    const submitPrUc = new SubmitPayoffPrUseCase(harness);
    const approveUc = new ApprovePayoffUseCase(harness, events);

    // Ceiling is 20.00h; log 18.50h at 10%/week -> ACTIVE
    const created = await createUc.execute({
      workspaceId: 'ws-1',
      assetId: 'asset-1',
      title: 'Unbounded cache',
      description: 'Add LRU eviction',
      prUrl: 'https://github.com/org/repo/pull/10',
      principalHours: '18.50',
      weeklyInterestRate: '0.1000',
      actorId: 'dev-1',
      requestId: 'req-10',
    });
    expect(harness.asset.status).toBe('ACTIVE');

    // Week 1 compounding: 18.50 + 1.85 = 20.35 >= 20.00 -> FROZEN_FOR_REFACTOR
    const compResult = await compoundUc.execute({
      workspaceId: 'ws-1',
      weekIndex: 1,
    });
    expect(compResult.entriesCompounded).toBe(1);
    expect(harness.asset.currentDebtHours).toBe('20.35');
    expect(harness.asset.status).toBe('FROZEN_FOR_REFACTOR');
    expect(emitted).toContain('asset.frozen');

    // Idempotent re-run for same weekIndex 1 does not double compound
    const compDup = await compoundUc.execute({
      workspaceId: 'ws-1',
      weekIndex: 1,
    });
    expect(compDup.entriesCompounded).toBe(0);
    expect(harness.asset.currentDebtHours).toBe('20.35');

    // Developer submits refactor PR, Tech Lead approves -> total drops to 0.00 < 20.00 -> ACTIVE
    const payingOff = await submitPrUc.execute({
      workspaceId: 'ws-1',
      debtId: created.id,
      refactorPrUrl: 'https://github.com/org/repo/pull/11',
      version: created.version,
      actorId: 'dev-1',
      requestId: 'req-11',
    });

    await approveUc.execute({
      workspaceId: 'ws-1',
      debtId: payingOff.id,
      version: payingOff.version,
      actorId: 'lead-1',
      requestId: 'req-12',
    });

    expect(harness.asset.currentDebtHours).toBe('0.00');
    expect(harness.asset.status).toBe('ACTIVE');
    expect(emitted).toContain('asset.unfrozen');
    expect(harness.auditLogs.map((a) => a.action)).toEqual([
      'ASSET_FROZEN',
      'ASSET_UNFROZEN',
    ]);
  });
});

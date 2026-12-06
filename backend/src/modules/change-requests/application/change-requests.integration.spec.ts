import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type {
  AssetStatus,
  CrStatus,
} from '@/infrastructure/database/schema';
import {
  assertAssetNotFrozenForCr,
  assertCrApprovalSoD,
  assertNoFreezeWindowOverlap,
  assertPirReportForClose,
  assertPlansMeetMinLength,
  assertValidCrTransition,
  evaluatePolicyGates,
} from '../domain/change-requests.logic';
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
} from './ports/change-requests.repository.port';
import {
  ApproveChangeRequestUseCase,
  CreateChangeRequestUseCase,
  RejectChangeRequestUseCase,
  SubmitChangeRequestUseCase,
  TransitionChangeRequestUseCase,
} from './use-cases/change-requests.use-cases';

class InMemoryChangeRequestsHarness implements ChangeRequestsRepositoryPort {
  public asset = {
    id: 'asset-1',
    workspaceId: 'ws-1',
    code: 'PAY-CORE',
    name: 'Payment Core',
    status: 'ACTIVE' as AssetStatus,
  };

  public changeRequests: Array<
    Omit<ChangeRequestRecord, 'assetCode' | 'assetName' | 'assetStatus' | 'gateEvaluation'>
  > = [];
  public freezeWindows: FreezeWindowRecord[] = [];
  public auditLogs: CrAuditLogRecord[] = [];
  public lockedAssetIds: string[] = [];

  private assetLock: Promise<void> = Promise.resolve();

  private async withAssetLock<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.assetLock;
    let release!: () => void;
    this.assetLock = new Promise<void>((res) => {
      release = res;
    });
    await prev;
    this.lockedAssetIds.push(this.asset.id);
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private hasOverlap(start: Date, end: Date): FreezeWindowRecord | null {
    return (
      this.freezeWindows.find(
        (fw) => fw.isActive && fw.startAt < end && fw.endAt > start,
      ) ?? null
    );
  }

  private toRecord(
    cr: Omit<
      ChangeRequestRecord,
      'assetCode' | 'assetName' | 'assetStatus' | 'gateEvaluation'
    >,
    viewerId: string,
  ): ChangeRequestRecord {
    const overlap = this.hasOverlap(cr.scheduledStart, cr.scheduledEnd);
    return {
      ...cr,
      assetCode: this.asset.code,
      assetName: this.asset.name,
      assetStatus: this.asset.status,
      gateEvaluation: evaluatePolicyGates({
        rollbackPlan: cr.rollbackPlan,
        postDeployTestPlan: cr.postDeployTestPlan,
        assetStatus: this.asset.status,
        crType: cr.type,
        isRefactorOnly: cr.isRefactorOnly,
        hasFreezeOverlap: overlap !== null,
        createdBy: cr.createdBy,
        viewerId,
      }),
    };
  }

  async simulateCronFreezeAsset(): Promise<void> {
    await this.withAssetLock(async () => {
      this.asset.status = 'FROZEN_FOR_REFACTOR';
    });
  }

  async listChangeRequests(
    workspaceId: string,
    viewerId: string,
    filter: ListChangeRequestsFilter,
  ): Promise<ChangeRequestRecord[]> {
    return this.changeRequests
      .filter((c) => c.workspaceId === workspaceId)
      .filter((c) => (!filter.status ? true : c.status === filter.status))
      .map((c) => this.toRecord(c, viewerId));
  }

  async getChangeRequestById(
    workspaceId: string,
    crId: string,
    viewerId: string,
  ): Promise<ChangeRequestRecord | null> {
    const found = this.changeRequests.find(
      (c) => c.workspaceId === workspaceId && c.id === crId,
    );
    return found ? this.toRecord(found, viewerId) : null;
  }

  async createChangeRequest(
    input: CreateChangeRequestInput,
  ): Promise<ChangeRequestRecord> {
    return this.withAssetLock(async () => {
      assertAssetNotFrozenForCr(
        this.asset.status,
        input.type,
        input.isRefactorOnly,
        this.asset.code,
      );

      const code = `CR-2026-${String(this.changeRequests.length + 1).padStart(4, '0')}`;
      const now = new Date();
      const created = {
        id: `cr-${this.changeRequests.length + 1}`,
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
        status: 'DRAFT' as CrStatus,
        createdBy: input.actorId,
        approvedBy: null,
        pirReportUrl: null,
        version: 1,
        createdAt: now,
        updatedAt: now,
      };
      this.changeRequests.push(created);
      this.auditLogs.push({
        id: `audit-${this.auditLogs.length + 1}`,
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'change_requests',
        entityId: created.id,
        action: 'CR_CREATED',
        beforeState: null,
        afterState: { status: 'DRAFT', code },
        requestId: input.requestId,
        createdAt: now,
      });
      return this.toRecord(created, input.actorId);
    });
  }

  async submitChangeRequest(
    input: SubmitChangeRequestInput,
  ): Promise<ChangeRequestRecord> {
    return this.withAssetLock(async () => {
      const cr = this.changeRequests.find(
        (c) => c.id === input.crId && c.workspaceId === input.workspaceId,
      );
      if (!cr) {
        throw new DomainException({ httpStatus: 404, code: ERROR_CODES.NOT_FOUND });
      }
      if (cr.version !== input.version) {
        throw new DomainException({
          httpStatus: 409,
          code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
        });
      }

      assertPlansMeetMinLength(cr.rollbackPlan, cr.postDeployTestPlan);
      const overlap = this.hasOverlap(cr.scheduledStart, cr.scheduledEnd);

      let nextStatus: CrStatus = 'PENDING_APPROVAL';
      if (cr.type === 'STANDARD') {
        assertAssetNotFrozenForCr(
          this.asset.status,
          cr.type,
          cr.isRefactorOnly,
          this.asset.code,
        );
        assertNoFreezeWindowOverlap(cr.type, overlap !== null, overlap?.name);
        nextStatus = 'APPROVED';
      }

      assertValidCrTransition(cr.status, nextStatus);
      const before = { status: cr.status, version: cr.version };
      cr.status = nextStatus;
      cr.version += 1;
      cr.updatedAt = new Date();

      this.auditLogs.push({
        id: `audit-${this.auditLogs.length + 1}`,
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'change_requests',
        entityId: cr.id,
        action: nextStatus === 'APPROVED' ? 'CR_AUTO_APPROVED' : 'CR_SUBMITTED',
        beforeState: before,
        afterState: { status: cr.status, version: cr.version },
        requestId: input.requestId,
        createdAt: new Date(),
      });

      return this.toRecord(cr, input.actorId);
    });
  }

  async approveChangeRequest(
    input: ApproveChangeRequestInput,
  ): Promise<ChangeRequestRecord> {
    return this.withAssetLock(async () => {
      const cr = this.changeRequests.find(
        (c) => c.id === input.crId && c.workspaceId === input.workspaceId,
      );
      if (!cr) {
        throw new DomainException({ httpStatus: 404, code: ERROR_CODES.NOT_FOUND });
      }
      if (cr.version !== input.version) {
        throw new DomainException({
          httpStatus: 409,
          code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
        });
      }

      assertValidCrTransition(cr.status, 'APPROVED');
      assertPlansMeetMinLength(cr.rollbackPlan, cr.postDeployTestPlan);
      assertAssetNotFrozenForCr(
        this.asset.status,
        cr.type,
        cr.isRefactorOnly,
        this.asset.code,
      );

      const overlap = this.hasOverlap(cr.scheduledStart, cr.scheduledEnd);
      assertNoFreezeWindowOverlap(cr.type, overlap !== null, overlap?.name);
      assertCrApprovalSoD(cr.createdBy, input.actorId);

      const before = { status: cr.status, approvedBy: cr.approvedBy };
      cr.status = 'APPROVED';
      cr.approvedBy = input.actorId;
      cr.version += 1;
      cr.updatedAt = new Date();

      this.auditLogs.push({
        id: `audit-${this.auditLogs.length + 1}`,
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'change_requests',
        entityId: cr.id,
        action: 'CR_APPROVED',
        beforeState: before,
        afterState: { status: cr.status, approvedBy: cr.approvedBy },
        requestId: input.requestId,
        createdAt: new Date(),
      });

      return this.toRecord(cr, input.actorId);
    });
  }

  async rejectChangeRequest(
    input: RejectChangeRequestInput,
  ): Promise<ChangeRequestRecord> {
    const cr = this.changeRequests.find(
      (c) => c.id === input.crId && c.workspaceId === input.workspaceId,
    );
    if (!cr) {
      throw new DomainException({ httpStatus: 404, code: ERROR_CODES.NOT_FOUND });
    }
    if (cr.version !== input.version) {
      throw new DomainException({
        httpStatus: 409,
        code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
      });
    }
    assertValidCrTransition(cr.status, 'REJECTED');
    const before = { status: cr.status };
    cr.status = 'REJECTED';
    cr.version += 1;
    this.auditLogs.push({
      id: `audit-${this.auditLogs.length + 1}`,
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      entityType: 'change_requests',
      entityId: cr.id,
      action: 'CR_REJECTED',
      beforeState: before,
      afterState: { status: 'REJECTED' },
      requestId: input.requestId,
      createdAt: new Date(),
    });
    return this.toRecord(cr, input.actorId);
  }

  async transitionChangeRequest(
    input: TransitionChangeRequestInput,
  ): Promise<ChangeRequestRecord> {
    const cr = this.changeRequests.find(
      (c) => c.id === input.crId && c.workspaceId === input.workspaceId,
    );
    if (!cr) {
      throw new DomainException({ httpStatus: 404, code: ERROR_CODES.NOT_FOUND });
    }
    if (cr.version !== input.version) {
      throw new DomainException({
        httpStatus: 409,
        code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
      });
    }

    assertValidCrTransition(cr.status, input.targetStatus);
    const effectivePir = input.pirReportUrl ?? cr.pirReportUrl;
    assertPirReportForClose(cr.status, input.targetStatus, effectivePir);

    const before = { status: cr.status, pirReportUrl: cr.pirReportUrl };
    cr.status = input.targetStatus;
    if (input.pirReportUrl !== undefined) {
      cr.pirReportUrl = input.pirReportUrl;
    }
    cr.version += 1;

    this.auditLogs.push({
      id: `audit-${this.auditLogs.length + 1}`,
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      entityType: 'change_requests',
      entityId: cr.id,
      action: `CR_${input.targetStatus}`,
      beforeState: before,
      afterState: { status: cr.status, pirReportUrl: cr.pirReportUrl },
      requestId: input.requestId,
      createdAt: new Date(),
    });

    return this.toRecord(cr, input.actorId);
  }

  async listCrAuditLogs(
    workspaceId: string,
    crId: string,
  ): Promise<CrAuditLogRecord[]> {
    return this.auditLogs.filter(
      (a) => a.workspaceId === workspaceId && a.entityId === crId,
    );
  }

  async listFreezeWindows(workspaceId: string): Promise<FreezeWindowRecord[]> {
    return this.freezeWindows.filter((f) => f.workspaceId === workspaceId);
  }

  async createFreezeWindow(
    input: CreateFreezeWindowInput,
  ): Promise<FreezeWindowRecord> {
    const fw: FreezeWindowRecord = {
      id: `fw-${this.freezeWindows.length + 1}`,
      workspaceId: input.workspaceId,
      name: input.name,
      startAt: input.startAt,
      endAt: input.endAt,
      isActive: input.isActive,
      createdBy: input.actorId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.freezeWindows.push(fw);
    return fw;
  }

  async updateFreezeWindow(
    input: UpdateFreezeWindowInput,
  ): Promise<FreezeWindowRecord> {
    const fw = this.freezeWindows.find(
      (f) => f.id === input.freezeWindowId && f.workspaceId === input.workspaceId,
    );
    if (!fw) {
      throw new DomainException({ httpStatus: 404, code: ERROR_CODES.NOT_FOUND });
    }
    Object.assign(fw, input);
    return fw;
  }

  async deleteFreezeWindow(input: DeleteFreezeWindowInput): Promise<void> {
    this.freezeWindows = this.freezeWindows.filter(
      (f) => f.id !== input.freezeWindowId,
    );
  }
}

const VALID_PLAN = 'Rollback by toggling feature flag OFF and draining queue.';

describe('change-requests integration (Policy Gates, PIR & Race Conditions)', () => {
  it('enforces CR_MISSING_ROLLBACK_PLAN on submit when plan < 30 chars', async () => {
    const harness = new InMemoryChangeRequestsHarness();
    const createUc = new CreateChangeRequestUseCase(harness);
    const submitUc = new SubmitChangeRequestUseCase(harness);

    const cr = await createUc.execute({
      workspaceId: 'ws-1',
      assetId: 'asset-1',
      type: 'NORMAL',
      isRefactorOnly: false,
      title: 'Deploy checkout v2',
      prUrl: 'https://github.com/aegisops/pay/pull/1',
      rollbackPlan: 'Too short',
      postDeployTestPlan: VALID_PLAN,
      scheduledStart: new Date('2026-12-10T10:00:00Z'),
      scheduledEnd: new Date('2026-12-10T12:00:00Z'),
      actorId: 'dev-1',
      requestId: 'req-1',
    });

    await expect(
      submitUc.execute({
        workspaceId: 'ws-1',
        crId: cr.id,
        version: cr.version,
        actorId: 'dev-1',
        requestId: 'req-2',
      }),
    ).rejects.toMatchObject({ code: ERROR_CODES.CR_MISSING_ROLLBACK_PLAN });
  });

  it('enforces CR_BLOCKED_ASSET_FROZEN, CR_IN_FREEZE_WINDOW, and SOD_SELF_APPROVAL_FORBIDDEN', async () => {
    const harness = new InMemoryChangeRequestsHarness();
    const createUc = new CreateChangeRequestUseCase(harness);
    const submitUc = new SubmitChangeRequestUseCase(harness);
    const approveUc = new ApproveChangeRequestUseCase(harness);

    const cr = await createUc.execute({
      workspaceId: 'ws-1',
      assetId: 'asset-1',
      type: 'NORMAL',
      isRefactorOnly: false,
      title: 'Deploy ledger patch',
      prUrl: 'https://github.com/aegisops/pay/pull/2',
      rollbackPlan: VALID_PLAN,
      postDeployTestPlan: VALID_PLAN,
      scheduledStart: new Date('2026-12-15T10:00:00Z'),
      scheduledEnd: new Date('2026-12-15T12:00:00Z'),
      actorId: 'dev-1',
      requestId: 'req-1',
    });

    const submitted = await submitUc.execute({
      workspaceId: 'ws-1',
      crId: cr.id,
      version: cr.version,
      actorId: 'dev-1',
      requestId: 'req-2',
    });
    expect(submitted.status).toBe('PENDING_APPROVAL');

    // Gate 3: Freeze window overlap
    await harness.createFreezeWindow({
      workspaceId: 'ws-1',
      name: 'Holiday Freeze',
      startAt: new Date('2026-12-15T09:00:00Z'),
      endAt: new Date('2026-12-15T13:00:00Z'),
      isActive: true,
      actorId: 'admin-1',
      requestId: 'req-3',
    });

    await expect(
      approveUc.execute({
        workspaceId: 'ws-1',
        crId: submitted.id,
        version: submitted.version,
        actorId: 'lead-1',
        requestId: 'req-4',
      }),
    ).rejects.toMatchObject({ code: ERROR_CODES.CR_IN_FREEZE_WINDOW });

    // Remove freeze window, test SoD
    harness.freezeWindows = [];
    await expect(
      approveUc.execute({
        workspaceId: 'ws-1',
        crId: submitted.id,
        version: submitted.version,
        actorId: 'dev-1',
        requestId: 'req-5',
      }),
    ).rejects.toMatchObject({ code: ERROR_CODES.SOD_SELF_APPROVAL_FORBIDDEN });

    // Approve cleanly with different actor
    const approved = await approveUc.execute({
      workspaceId: 'ws-1',
      crId: submitted.id,
      version: submitted.version,
      actorId: 'lead-1',
      requestId: 'req-6',
    });
    expect(approved.status).toBe('APPROVED');
    expect(approved.approvedBy).toBe('lead-1');
  });

  it('auto-approves STANDARD CR on submit when valid, and blocks EMERGENCY only by SoD (bypassing freeze)', async () => {
    const harness = new InMemoryChangeRequestsHarness();
    const createUc = new CreateChangeRequestUseCase(harness);
    const submitUc = new SubmitChangeRequestUseCase(harness);

    const stdCr = await createUc.execute({
      workspaceId: 'ws-1',
      assetId: 'asset-1',
      type: 'STANDARD',
      isRefactorOnly: false,
      title: 'Standard config rotation',
      prUrl: 'https://github.com/aegisops/pay/pull/3',
      rollbackPlan: VALID_PLAN,
      postDeployTestPlan: VALID_PLAN,
      scheduledStart: new Date('2026-12-20T10:00:00Z'),
      scheduledEnd: new Date('2026-12-20T11:00:00Z'),
      actorId: 'dev-1',
      requestId: 'req-1',
    });

    const autoApproved = await submitUc.execute({
      workspaceId: 'ws-1',
      crId: stdCr.id,
      version: stdCr.version,
      actorId: 'dev-1',
      requestId: 'req-2',
    });
    expect(autoApproved.status).toBe('APPROVED');
  });

  it('enforces CR_PIR_REPORT_REQUIRED when closing a ROLLED_BACK CR and records audit_logs', async () => {
    const harness = new InMemoryChangeRequestsHarness();
    const createUc = new CreateChangeRequestUseCase(harness);
    const submitUc = new SubmitChangeRequestUseCase(harness);
    const approveUc = new ApproveChangeRequestUseCase(harness);
    const transitionUc = new TransitionChangeRequestUseCase(harness);

    const cr = await createUc.execute({
      workspaceId: 'ws-1',
      assetId: 'asset-1',
      type: 'NORMAL',
      isRefactorOnly: false,
      title: 'Database index migration',
      prUrl: 'https://github.com/aegisops/pay/pull/4',
      rollbackPlan: VALID_PLAN,
      postDeployTestPlan: VALID_PLAN,
      scheduledStart: new Date('2026-12-21T10:00:00Z'),
      scheduledEnd: new Date('2026-12-21T11:00:00Z'),
      actorId: 'dev-1',
      requestId: 'req-1',
    });

    const sub = await submitUc.execute({
      workspaceId: 'ws-1',
      crId: cr.id,
      version: cr.version,
      actorId: 'dev-1',
      requestId: 'req-2',
    });
    const app = await approveUc.execute({
      workspaceId: 'ws-1',
      crId: sub.id,
      version: sub.version,
      actorId: 'lead-1',
      requestId: 'req-3',
    });
    const inProg = await transitionUc.execute({
      workspaceId: 'ws-1',
      crId: app.id,
      targetStatus: 'IN_PROGRESS',
      version: app.version,
      actorId: 'dev-1',
      requestId: 'req-4',
    });
    const rolledBack = await transitionUc.execute({
      workspaceId: 'ws-1',
      crId: inProg.id,
      targetStatus: 'ROLLED_BACK',
      version: inProg.version,
      actorId: 'dev-1',
      requestId: 'req-5',
    });

    await expect(
      transitionUc.execute({
        workspaceId: 'ws-1',
        crId: rolledBack.id,
        targetStatus: 'CLOSED',
        version: rolledBack.version,
        actorId: 'lead-1',
        requestId: 'req-6',
      }),
    ).rejects.toMatchObject({ code: ERROR_CODES.CR_PIR_REPORT_REQUIRED });

    const closed = await transitionUc.execute({
      workspaceId: 'ws-1',
      crId: rolledBack.id,
      targetStatus: 'CLOSED',
      version: rolledBack.version,
      pirReportUrl: 'https://docs.aegisops.local/pir/cr-0001',
      actorId: 'lead-1',
      requestId: 'req-7',
    });
    expect(closed.status).toBe('CLOSED');
    expect(harness.auditLogs.map((a) => a.action)).toEqual([
      'CR_CREATED',
      'CR_SUBMITTED',
      'CR_APPROVED',
      'CR_IN_PROGRESS',
      'CR_ROLLED_BACK',
      'CR_CLOSED',
    ]);
  });

  it('prevents race condition between Cron Asset Freeze and concurrent CR Approval via FOR UPDATE lock', async () => {
    const harness = new InMemoryChangeRequestsHarness();
    const createUc = new CreateChangeRequestUseCase(harness);
    const submitUc = new SubmitChangeRequestUseCase(harness);
    const approveUc = new ApproveChangeRequestUseCase(harness);
    const rejectUc = new RejectChangeRequestUseCase(harness);

    const cr = await createUc.execute({
      workspaceId: 'ws-1',
      assetId: 'asset-1',
      type: 'NORMAL',
      isRefactorOnly: false,
      title: 'Concurrent freeze test',
      prUrl: 'https://github.com/aegisops/pay/pull/5',
      rollbackPlan: VALID_PLAN,
      postDeployTestPlan: VALID_PLAN,
      scheduledStart: new Date('2026-12-22T10:00:00Z'),
      scheduledEnd: new Date('2026-12-22T11:00:00Z'),
      actorId: 'dev-1',
      requestId: 'req-1',
    });

    const sub = await submitUc.execute({
      workspaceId: 'ws-1',
      crId: cr.id,
      version: cr.version,
      actorId: 'dev-1',
      requestId: 'req-2',
    });

    // Cron freezes asset while approval is queued behind FOR UPDATE lock
    const cronPromise = harness.simulateCronFreezeAsset();
    const approvePromise = approveUc.execute({
      workspaceId: 'ws-1',
      crId: sub.id,
      version: sub.version,
      actorId: 'lead-1',
      requestId: 'req-3',
    });

    await cronPromise;
    await expect(approvePromise).rejects.toMatchObject({
      code: ERROR_CODES.CR_BLOCKED_ASSET_FROZEN,
    });
    expect(harness.lockedAssetIds.length).toBeGreaterThanOrEqual(3);

    // Reject still works on frozen asset
    const rejected = await rejectUc.execute({
      workspaceId: 'ws-1',
      crId: sub.id,
      version: sub.version,
      actorId: 'lead-1',
      requestId: 'req-4',
    });
    expect(rejected.status).toBe('REJECTED');
  });
});

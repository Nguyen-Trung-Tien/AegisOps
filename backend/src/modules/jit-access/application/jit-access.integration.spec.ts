import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Job, Queue } from 'bullmq';
import { generateSecret, generateSync } from 'otplib';
import { describe, expect, it } from 'vitest';
import { encryptSecret } from '@/common/crypto/aes-gcm';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type {
  ChangeRequestRecord,
  ChangeRequestsRepositoryPort,
  CreateChangeRequestInput,
} from '@/modules/change-requests/application/ports/change-requests.repository.port';
import { CreateChangeRequestUseCase } from '@/modules/change-requests/application/use-cases/change-requests.use-cases';
import { DOMAIN_EVENTS } from '@/modules/events/domain/workspace-events.types';
import {
  JIT_JOB_NAMES,
  JitAccessWorker,
} from '../infrastructure/jit-access.worker';
import type {
  CreateBreakGlassGrantInput,
  CreateCrBoundGrantInput,
  JitAccessRepositoryPort,
  JitGrantRecord,
  ListJitGrantsFilter,
  SecurityRecipient,
} from './ports/jit-access.repository.port';
import {
  ActivateBreakGlassUseCase,
  HandleCrApprovedUseCase,
  HandleCrTerminatedUseCase,
  PostHocReviewBreakGlassUseCase,
  RevokeJitGrantUseCase,
} from './use-cases/jit-access.use-cases';

class InMemoryJitHarness implements JitAccessRepositoryPort {
  public grants: JitGrantRecord[] = [];
  public usersTotp = new Map<
    string,
    { totpEnabled: boolean; totpSecretEncrypted: string | null }
  >();
  public recipients: SecurityRecipient[] = [
    {
      userId: 'sec-1',
      email: 'sec@aegisops.local',
      fullName: 'Sec Lead',
      role: 'ADMIN_SECURITY',
    },
  ];
  public now = new Date('2026-12-06T10:00:00.000Z');

  async listGrants(
    workspaceId: string,
    filter: ListJitGrantsFilter,
  ): Promise<JitGrantRecord[]> {
    return this.grants.filter((g) => {
      if (g.workspaceId !== workspaceId) return false;
      if (filter.status && g.status !== filter.status) return false;
      if (filter.grantType && g.grantType !== filter.grantType) return false;
      if (
        filter.pendingReview &&
        (g.grantType !== 'BREAK_GLASS' || g.postHocReviewedBy !== null)
      ) {
        return false;
      }
      return true;
    });
  }

  async getGrantById(
    workspaceId: string,
    grantId: string,
  ): Promise<JitGrantRecord | null> {
    return (
      this.grants.find(
        (g) => g.id === grantId && g.workspaceId === workspaceId,
      ) ?? null
    );
  }

  async createCrBoundGrant(
    input: CreateCrBoundGrantInput,
  ): Promise<JitGrantRecord> {
    const record: JitGrantRecord = {
      id: `grant-${this.grants.length + 1}`,
      workspaceId: input.workspaceId,
      userId: input.userId,
      userEmail: 'dev@aegisops.local',
      userFullName: 'Dev User',
      assetId: input.assetId,
      assetCode: 'PAY-CORE',
      assetName: 'Payment Core',
      crId: input.crId,
      crCode: 'CR-2026-0001',
      grantType: 'CR_BOUND',
      scope: input.scope,
      status: input.status,
      startsAt: input.startsAt,
      expiresAt: input.expiresAt,
      revokedAt: null,
      revokedBy: null,
      breakGlassReason: null,
      postHocReviewDueAt: null,
      postHocReviewedBy: null,
      version: 1,
      createdAt: this.now,
      updatedAt: this.now,
    };
    this.grants.push(record);
    return record;
  }

  async createBreakGlassGrant(
    input: CreateBreakGlassGrantInput,
  ): Promise<JitGrantRecord> {
    const record: JitGrantRecord = {
      id: `grant-${this.grants.length + 1}`,
      workspaceId: input.workspaceId,
      userId: input.userId,
      userEmail: 'dev@aegisops.local',
      userFullName: 'Dev User',
      assetId: input.assetId,
      assetCode: 'PAY-CORE',
      assetName: 'Payment Core',
      crId: null,
      crCode: null,
      grantType: 'BREAK_GLASS',
      scope: 'ADMIN',
      status: 'ACTIVE',
      startsAt: input.startsAt,
      expiresAt: input.expiresAt,
      revokedAt: null,
      revokedBy: null,
      breakGlassReason: input.breakGlassReason,
      postHocReviewDueAt: input.postHocReviewDueAt,
      postHocReviewedBy: null,
      version: 1,
      createdAt: this.now,
      updatedAt: this.now,
    };
    this.grants.push(record);
    return record;
  }

  async getUserTotpSecret(userId: string) {
    return this.usersTotp.get(userId) ?? null;
  }

  async activateScheduledGrant(grantId: string): Promise<JitGrantRecord | null> {
    const g = this.grants.find(
      (item) => item.id === grantId && item.status === 'SCHEDULED',
    );
    if (!g) return null;
    const updated: JitGrantRecord = {
      ...g,
      status: 'ACTIVE',
      version: g.version + 1,
    };
    this.grants = this.grants.map((item) => (item.id === grantId ? updated : item));
    return updated;
  }

  async expireActiveGrant(grantId: string): Promise<JitGrantRecord | null> {
    const g = this.grants.find(
      (item) => item.id === grantId && item.status === 'ACTIVE',
    );
    if (!g) return null;
    const updated: JitGrantRecord = {
      ...g,
      status: 'EXPIRED',
      version: g.version + 1,
    };
    this.grants = this.grants.map((item) => (item.id === grantId ? updated : item));
    return updated;
  }

  async revokeGrant(input: {
    workspaceId: string;
    grantId: string;
    actorId: string;
    requestId: string;
  }): Promise<JitGrantRecord | null> {
    const g = this.grants.find(
      (item) =>
        item.id === input.grantId &&
        item.workspaceId === input.workspaceId &&
        (item.status === 'ACTIVE' || item.status === 'SCHEDULED'),
    );
    if (!g) return null;
    const updated: JitGrantRecord = {
      ...g,
      status: 'REVOKED',
      revokedAt: this.now,
      revokedBy: input.actorId,
      version: g.version + 1,
    };
    this.grants = this.grants.map((item) =>
      item.id === input.grantId ? updated : item,
    );
    return updated;
  }

  async revokeGrantsByCrId(input: {
    workspaceId: string;
    crId: string;
    actorId: string;
    requestId: string;
  }): Promise<JitGrantRecord[]> {
    const targets = this.grants.filter(
      (g) =>
        g.workspaceId === input.workspaceId &&
        g.crId === input.crId &&
        (g.status === 'ACTIVE' || g.status === 'SCHEDULED'),
    );
    const updatedList: JitGrantRecord[] = [];
    for (const g of targets) {
      const updated: JitGrantRecord = {
        ...g,
        status: 'REVOKED',
        revokedAt: this.now,
        revokedBy: input.actorId,
        version: g.version + 1,
      };
      this.grants = this.grants.map((item) => (item.id === g.id ? updated : item));
      updatedList.push(updated);
    }
    return updatedList;
  }

  async postHocReviewBreakGlass(input: {
    workspaceId: string;
    grantId: string;
    reviewerId: string;
    requestId: string;
  }): Promise<JitGrantRecord> {
    const g = this.grants.find(
      (item) =>
        item.id === input.grantId && item.workspaceId === input.workspaceId,
    );
    if (!g) {
      throw new DomainException({ httpStatus: 404, code: ERROR_CODES.NOT_FOUND });
    }
    const updated: JitGrantRecord = {
      ...g,
      postHocReviewedBy: input.reviewerId,
      version: g.version + 1,
    };
    this.grants = this.grants.map((item) => (item.id === g.id ? updated : item));
    return updated;
  }

  async hasOverdueBreakGlassReview(
    workspaceId: string,
    userId: string,
  ): Promise<boolean> {
    return this.grants.some(
      (g) =>
        g.workspaceId === workspaceId &&
        g.userId === userId &&
        g.grantType === 'BREAK_GLASS' &&
        g.postHocReviewedBy === null &&
        g.postHocReviewDueAt !== null &&
        this.now.getTime() > g.postHocReviewDueAt.getTime(),
    );
  }

  async listSecurityRecipients(): Promise<SecurityRecipient[]> {
    return this.recipients;
  }
}

class InMemoryQueue {
  public added: Array<{
    name: string;
    data: Record<string, unknown>;
    opts?: { jobId?: string; delay?: number };
  }> = [];
  public removed: string[] = [];

  async add(
    name: string,
    data: Record<string, unknown>,
    opts?: { jobId?: string; delay?: number },
  ) {
    this.added.push({ name, data, opts });
    return { id: opts?.jobId ?? 'job' };
  }

  async remove(jobId: string) {
    this.removed.push(jobId);
  }
}

describe('JIT Access & Break-Glass Integration', () => {
  const encryptionKey = 'a'.repeat(64);
  const configService = new ConfigService({
    ENCRYPTION_KEY: encryptionKey,
    SMTP_HOST: 'localhost',
    SMTP_PORT: 1025,
    MAIL_FROM: 'noreply@aegisops.local',
  });

  it('auto-provisions CR_BOUND grant on CR_APPROVED and expires via BullMQ worker', async () => {
    const repo = new InMemoryJitHarness();
    const queue = new InMemoryQueue();
    const emitter = new EventEmitter2();

    const handleCrApproved = new HandleCrApprovedUseCase(
      repo,
      queue as unknown as Queue,
      emitter,
    );
    const worker = new JitAccessWorker(repo, emitter, configService);

    const emittedSse: Array<{ type: string }> = [];
    emitter.on(DOMAIN_EVENTS.SSE_WORKSPACE, (ev: { type: string }) => {
      emittedSse.push(ev);
    });

    const start = new Date(Date.now() - 60_000);
    const end = new Date(start.getTime() + 6 * 60 * 60_000); // 6h -> clamped to 4h
    const grant = await handleCrApproved.handle({
      workspaceId: 'ws-1',
      crId: 'cr-1',
      crCode: 'CR-2026-0001',
      assetId: 'asset-1',
      userId: 'dev-1',
      scheduledStart: start,
      scheduledEnd: end,
      actorId: 'lead-1',
      requestId: 'req-1',
    });

    expect(grant.status).toBe('ACTIVE');
    expect(grant.grantType).toBe('CR_BOUND');
    expect(grant.expiresAt.getTime() - grant.startsAt.getTime()).toBe(
      4 * 60 * 60 * 1000,
    );
    expect(queue.added[0]?.name).toBe(JIT_JOB_NAMES.EXPIRE_GRANT);

    await worker.process({
      id: 'job-1',
      name: JIT_JOB_NAMES.EXPIRE_GRANT,
      data: { grantId: grant.id, workspaceId: 'ws-1' },
    } as unknown as Job);

    const updated = await repo.getGrantById('ws-1', grant.id);
    expect(updated?.status).toBe('EXPIRED');
    expect(emittedSse.some((e) => e.type === 'jit.expired')).toBe(true);
  });

  it('revokes CR_BOUND grant immediately and removes delayed jobs on CR_DEPLOYED', async () => {
    const repo = new InMemoryJitHarness();
    const queue = new InMemoryQueue();
    const emitter = new EventEmitter2();

    const handleCrApproved = new HandleCrApprovedUseCase(
      repo,
      queue as unknown as Queue,
      emitter,
    );
    const handleCrTerminated = new HandleCrTerminatedUseCase(
      repo,
      queue as unknown as Queue,
      emitter,
    );

    const start = new Date(Date.now() - 10_000);
    const end = new Date(Date.now() + 2 * 60 * 60_000);
    const grant = await handleCrApproved.handle({
      workspaceId: 'ws-1',
      crId: 'cr-2',
      crCode: 'CR-2026-0002',
      assetId: 'asset-1',
      userId: 'dev-1',
      scheduledStart: start,
      scheduledEnd: end,
      actorId: 'lead-1',
      requestId: 'req-2',
    });

    const revoked = await handleCrTerminated.handle({
      workspaceId: 'ws-1',
      crId: 'cr-2',
      status: 'DEPLOYED',
      actorId: 'dev-1',
      requestId: 'req-3',
    });

    expect(revoked).toHaveLength(1);
    expect(revoked[0]?.status).toBe('REVOKED');
    expect(queue.removed).toContain(`jit-expire-${grant.id}`);
  });

  it('blocks Break-Glass on invalid/missing TOTP 2FA and blocks overdue CR creation', async () => {
    const repo = new InMemoryJitHarness();
    const queue = new InMemoryQueue();
    const emitter = new EventEmitter2();

    const activateBreakGlass = new ActivateBreakGlassUseCase(
      repo,
      queue as unknown as Queue,
      emitter,
      configService,
    );
    const postHocReview = new PostHocReviewBreakGlassUseCase(repo);
    const revokeGrant = new RevokeJitGrantUseCase(
      repo,
      queue as unknown as Queue,
      emitter,
    );

    // 1. User without 2FA enabled -> JIT_TOTP_INVALID
    await expect(
      activateBreakGlass.execute({
        workspaceId: 'ws-1',
        userId: 'dev-1',
        assetId: 'asset-1',
        breakGlassReason: 'Emergency DB hotfix for payment gateway outage',
        totpCode: '123456',
        requestId: 'req-4',
      }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.JIT_TOTP_INVALID,
    });

    // 2. Enable TOTP, test wrong code -> JIT_TOTP_INVALID
    const secret = generateSecret();
    repo.usersTotp.set('dev-1', {
      totpEnabled: true,
      totpSecretEncrypted: encryptSecret(secret, encryptionKey),
    });

    await expect(
      activateBreakGlass.execute({
        workspaceId: 'ws-1',
        userId: 'dev-1',
        assetId: 'asset-1',
        breakGlassReason: 'Emergency DB hotfix for payment gateway outage',
        totpCode: '000000',
        requestId: 'req-5',
      }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.JIT_TOTP_INVALID,
    });

    // 3. Valid TOTP code -> succeeds, enqueues expire + email
    const validCode = generateSync({ secret });
    const bgGrant = await activateBreakGlass.execute({
      workspaceId: 'ws-1',
      userId: 'dev-1',
      assetId: 'asset-1',
      breakGlassReason: 'Emergency DB hotfix for payment gateway outage',
      totpCode: validCode,
      requestId: 'req-6',
    });

    expect(bgGrant.grantType).toBe('BREAK_GLASS');
    expect(bgGrant.scope).toBe('ADMIN');
    expect(
      queue.added.some((j) => j.name === JIT_JOB_NAMES.SEND_BREAK_GLASS_EMAIL),
    ).toBe(true);

    // 4. Advance clock > 24h without post-hoc review -> CreateChangeRequestUseCase blocked!
    repo.now = new Date(bgGrant.postHocReviewDueAt!.getTime() + 60_000);

    const mockCrRepo = {
      createChangeRequest: async (input: CreateChangeRequestInput) =>
        ({ id: 'cr-new', ...input }) as unknown as ChangeRequestRecord,
    } as unknown as ChangeRequestsRepositoryPort;

    const createCrUseCase = new CreateChangeRequestUseCase(mockCrRepo, repo);

    await expect(
      createCrUseCase.execute({
        workspaceId: 'ws-1',
        assetId: 'asset-1',
        type: 'NORMAL',
        isRefactorOnly: false,
        title: 'New CR',
        prUrl: 'https://github.com/org/repo/pull/1',
        rollbackPlan: 'Rollback plan with enough characters to pass.',
        postDeployTestPlan: 'Post deploy test plan with enough characters.',
        scheduledStart: new Date('2026-12-08T10:00:00.000Z'),
        scheduledEnd: new Date('2026-12-08T11:00:00.000Z'),
        actorId: 'dev-1',
        requestId: 'req-7',
      }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.JIT_BREAK_GLASS_REVIEW_OVERDUE,
    });

    // 5. Self-review forbidden (SoD)
    await expect(
      postHocReview.execute({
        workspaceId: 'ws-1',
        grantId: bgGrant.id,
        reviewerId: 'dev-1',
        requestId: 'req-8',
      }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.SOD_SELF_APPROVAL_FORBIDDEN,
    });

    // 6. Security Lead reviews -> unblocks CR creation!
    await postHocReview.execute({
      workspaceId: 'ws-1',
      grantId: bgGrant.id,
      reviewerId: 'sec-1',
      requestId: 'req-9',
    });

    const createdCr = await createCrUseCase.execute({
      workspaceId: 'ws-1',
      assetId: 'asset-1',
      type: 'NORMAL',
      isRefactorOnly: false,
      title: 'New CR',
      prUrl: 'https://github.com/org/repo/pull/1',
      rollbackPlan: 'Rollback plan with enough characters to pass.',
      postDeployTestPlan: 'Post deploy test plan with enough characters.',
      scheduledStart: new Date('2026-12-08T10:00:00.000Z'),
      scheduledEnd: new Date('2026-12-08T11:00:00.000Z'),
      actorId: 'dev-1',
      requestId: 'req-10',
    });
    expect(createdCr.id).toBe('cr-new');

    // 7. Manual revoke works cleanly
    const revoked = await revokeGrant.execute({
      workspaceId: 'ws-1',
      grantId: bgGrant.id,
      actorId: 'sec-1',
      actorRole: 'ADMIN_SECURITY',
      requestId: 'req-11',
    });
    expect(revoked.status).toBe('REVOKED');
  });
});

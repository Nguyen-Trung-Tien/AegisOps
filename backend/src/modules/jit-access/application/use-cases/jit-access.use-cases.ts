import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import type { Queue } from 'bullmq';
import { verifySync } from 'otplib';
import { decryptSecret } from '@/common/crypto/aes-gcm';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type { WorkspaceRole } from '@/infrastructure/database/schema';
import {
  type CrApprovedEvent,
  type CrTerminatedEvent,
  DOMAIN_EVENTS,
} from '@/modules/events/domain/workspace-events.types';
import {
  BREAK_GLASS_REVIEW_DEADLINE_MS,
  BREAK_GLASS_TTL_MS,
  canRevokeGrant,
  computeCrGrantWindow,
  validatePostHocReview,
} from '../../domain/jit-access.logic';
import {
  JIT_ACCESS_QUEUE,
  JIT_JOB_NAMES,
} from '../../infrastructure/jit-access.worker';
import {
  JIT_ACCESS_REPOSITORY,
  type JitAccessRepositoryPort,
  type JitGrantRecord,
  type ListJitGrantsFilter,
} from '../ports/jit-access.repository.port';

export function activateJobId(grantId: string): string {
  return `jit-activate-${grantId}`;
}

export function expireJobId(grantId: string): string {
  return `jit-expire-${grantId}`;
}

@Injectable()
export class ListJitGrantsUseCase {
  constructor(
    @Inject(JIT_ACCESS_REPOSITORY)
    private readonly repo: JitAccessRepositoryPort,
  ) {}

  execute(
    workspaceId: string,
    filter: ListJitGrantsFilter,
  ): Promise<JitGrantRecord[]> {
    return this.repo.listGrants(workspaceId, filter);
  }
}

@Injectable()
export class HandleCrApprovedUseCase {
  private readonly logger = new Logger(HandleCrApprovedUseCase.name);

  constructor(
    @Inject(JIT_ACCESS_REPOSITORY)
    private readonly repo: JitAccessRepositoryPort,
    @InjectQueue(JIT_ACCESS_QUEUE)
    private readonly queue: Queue,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @OnEvent(DOMAIN_EVENTS.CR_APPROVED)
  async handle(event: CrApprovedEvent): Promise<JitGrantRecord> {
    const now = new Date();
    const win = computeCrGrantWindow(
      event.scheduledStart,
      event.scheduledEnd,
      now,
    );

    const grant = await this.repo.createCrBoundGrant({
      workspaceId: event.workspaceId,
      userId: event.userId,
      assetId: event.assetId,
      crId: event.crId,
      scope: win.scope,
      status: win.status,
      startsAt: win.startsAt,
      expiresAt: win.expiresAt,
      actorId: event.actorId,
      requestId: event.requestId,
    });

    if (grant.status === 'SCHEDULED') {
      const activateDelay = Math.max(0, grant.startsAt.getTime() - Date.now());
      await this.queue.add(
        JIT_JOB_NAMES.ACTIVATE_GRANT,
        { grantId: grant.id, workspaceId: grant.workspaceId },
        { jobId: activateJobId(grant.id), delay: activateDelay },
      );
    }

    const expireDelay = Math.max(0, grant.expiresAt.getTime() - Date.now());
    await this.queue.add(
      JIT_JOB_NAMES.EXPIRE_GRANT,
      { grantId: grant.id, workspaceId: grant.workspaceId },
      { jobId: expireJobId(grant.id), delay: expireDelay },
    );

    this.logger.log({
      msg: 'Provisioned CR_BOUND JIT grant',
      grantId: grant.id,
      crId: event.crId,
      status: grant.status,
      expiresAt: grant.expiresAt.toISOString(),
    });

    if (grant.status === 'ACTIVE') {
      this.eventEmitter.emit(DOMAIN_EVENTS.SSE_WORKSPACE, {
        workspaceId: grant.workspaceId,
        type: 'jit.activated',
        payload: {
          grantId: grant.id,
          userId: grant.userId,
          assetCode: grant.assetCode,
        },
      });
    }

    return grant;
  }
}

@Injectable()
export class HandleCrTerminatedUseCase {
  private readonly logger = new Logger(HandleCrTerminatedUseCase.name);

  constructor(
    @Inject(JIT_ACCESS_REPOSITORY)
    private readonly repo: JitAccessRepositoryPort,
    @InjectQueue(JIT_ACCESS_QUEUE)
    private readonly queue: Queue,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @OnEvent(DOMAIN_EVENTS.CR_DEPLOYED)
  @OnEvent(DOMAIN_EVENTS.CR_ROLLED_BACK)
  async handle(event: CrTerminatedEvent): Promise<JitGrantRecord[]> {
    const revoked = await this.repo.revokeGrantsByCrId({
      workspaceId: event.workspaceId,
      crId: event.crId,
      actorId: event.actorId,
      requestId: event.requestId,
    });

    for (const grant of revoked) {
      await Promise.allSettled([
        this.queue.remove(activateJobId(grant.id)),
        this.queue.remove(expireJobId(grant.id)),
      ]);
      this.eventEmitter.emit(DOMAIN_EVENTS.SSE_WORKSPACE, {
        workspaceId: grant.workspaceId,
        type: 'jit.revoked',
        payload: {
          grantId: grant.id,
          userId: grant.userId,
          assetCode: grant.assetCode,
          reason: event.status,
        },
      });
    }

    if (revoked.length > 0) {
      this.logger.log({
        msg: 'Revoked CR_BOUND grants on CR termination',
        crId: event.crId,
        status: event.status,
        count: revoked.length,
      });
    }

    return revoked;
  }
}

@Injectable()
export class ActivateBreakGlassUseCase {
  constructor(
    @Inject(JIT_ACCESS_REPOSITORY)
    private readonly repo: JitAccessRepositoryPort,
    @InjectQueue(JIT_ACCESS_QUEUE)
    private readonly queue: Queue,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  async execute(input: {
    workspaceId: string;
    userId: string;
    assetId: string;
    breakGlassReason: string;
    totpCode: string;
    requestId: string;
  }): Promise<JitGrantRecord> {
    const totpInfo = await this.repo.getUserTotpSecret(input.userId);
    if (!totpInfo || !totpInfo.totpEnabled || !totpInfo.totpSecretEncrypted) {
      throw new DomainException({
        httpStatus: 403,
        code: ERROR_CODES.JIT_TOTP_INVALID,
      });
    }

    const encryptionKey = this.configService.getOrThrow<string>('ENCRYPTION_KEY');
    const secret = decryptSecret(totpInfo.totpSecretEncrypted, encryptionKey);
    const verified = verifySync({ secret, token: input.totpCode });
    if (!verified.valid) {
      throw new DomainException({
        httpStatus: 403,
        code: ERROR_CODES.JIT_TOTP_INVALID,
      });
    }

    const startsAt = new Date();
    const expiresAt = new Date(startsAt.getTime() + BREAK_GLASS_TTL_MS);
    const postHocReviewDueAt = new Date(
      startsAt.getTime() + BREAK_GLASS_REVIEW_DEADLINE_MS,
    );

    const grant = await this.repo.createBreakGlassGrant({
      workspaceId: input.workspaceId,
      userId: input.userId,
      assetId: input.assetId,
      startsAt,
      expiresAt,
      breakGlassReason: input.breakGlassReason,
      postHocReviewDueAt,
      requestId: input.requestId,
    });

    await this.queue.add(
      JIT_JOB_NAMES.EXPIRE_GRANT,
      { grantId: grant.id, workspaceId: grant.workspaceId },
      { jobId: expireJobId(grant.id), delay: BREAK_GLASS_TTL_MS },
    );

    this.eventEmitter.emit(DOMAIN_EVENTS.SSE_WORKSPACE, {
      workspaceId: grant.workspaceId,
      type: 'jit.break_glass',
      payload: {
        grantId: grant.id,
        userId: grant.userId,
        userFullName: grant.userFullName,
        assetId: grant.assetId,
        assetCode: grant.assetCode,
        expiresAt: grant.expiresAt.toISOString(),
      },
    });

    const recipients = await this.repo.listSecurityRecipients(
      input.workspaceId,
    );
    if (recipients.length > 0) {
      await this.queue.add(JIT_JOB_NAMES.SEND_BREAK_GLASS_EMAIL, {
        workspaceId: input.workspaceId,
        recipients: recipients.map((r) => ({
          email: r.email,
          fullName: r.fullName,
        })),
        emailProps: {
          actorName: grant.userFullName,
          actorEmail: grant.userEmail,
          assetCode: grant.assetCode,
          assetName: grant.assetName,
          reason: grant.breakGlassReason ?? input.breakGlassReason,
          expiresAtIso: grant.expiresAt.toISOString(),
          reviewDueAtIso: postHocReviewDueAt.toISOString(),
          grantId: grant.id,
        },
      });
    }

    return grant;
  }
}

@Injectable()
export class RevokeJitGrantUseCase {
  constructor(
    @Inject(JIT_ACCESS_REPOSITORY)
    private readonly repo: JitAccessRepositoryPort,
    @InjectQueue(JIT_ACCESS_QUEUE)
    private readonly queue: Queue,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async execute(input: {
    workspaceId: string;
    grantId: string;
    actorId: string;
    actorRole: WorkspaceRole;
    requestId: string;
  }): Promise<JitGrantRecord> {
    const existing = await this.repo.getGrantById(
      input.workspaceId,
      input.grantId,
    );
    if (!existing) {
      throw new DomainException({
        httpStatus: 404,
        code: ERROR_CODES.NOT_FOUND,
        params: { grantId: input.grantId },
      });
    }

    const check = canRevokeGrant(existing, input.actorId, input.actorRole);
    if (!check.allowed) {
      if (check.reason === 'FORBIDDEN') {
        throw new DomainException({
          httpStatus: 403,
          code: ERROR_CODES.AUTH_FORBIDDEN_ROLE,
        });
      }
      // Idempotent if already REVOKED/EXPIRED
      return existing;
    }

    const updated = await this.repo.revokeGrant({
      workspaceId: input.workspaceId,
      grantId: input.grantId,
      actorId: input.actorId,
      requestId: input.requestId,
    });

    const result = updated ?? existing;
    await Promise.allSettled([
      this.queue.remove(activateJobId(result.id)),
      this.queue.remove(expireJobId(result.id)),
    ]);

    if (updated) {
      this.eventEmitter.emit(DOMAIN_EVENTS.SSE_WORKSPACE, {
        workspaceId: updated.workspaceId,
        type: 'jit.revoked',
        payload: {
          grantId: updated.id,
          userId: updated.userId,
          assetCode: updated.assetCode,
        },
      });
    }

    return result;
  }
}

@Injectable()
export class PostHocReviewBreakGlassUseCase {
  constructor(
    @Inject(JIT_ACCESS_REPOSITORY)
    private readonly repo: JitAccessRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    grantId: string;
    reviewerId: string;
    requestId: string;
  }): Promise<JitGrantRecord> {
    const existing = await this.repo.getGrantById(
      input.workspaceId,
      input.grantId,
    );
    if (!existing) {
      throw new DomainException({
        httpStatus: 404,
        code: ERROR_CODES.NOT_FOUND,
        params: { grantId: input.grantId },
      });
    }

    const check = validatePostHocReview(existing, input.reviewerId);
    if (!check.ok) {
      if (check.reason === 'SOD_VIOLATION') {
        throw new DomainException({
          httpStatus: 403,
          code: ERROR_CODES.SOD_SELF_APPROVAL_FORBIDDEN,
        });
      }
      throw new DomainException({
        httpStatus: 409,
        code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
      });
    }

    return this.repo.postHocReviewBreakGlass(input);
  }
}

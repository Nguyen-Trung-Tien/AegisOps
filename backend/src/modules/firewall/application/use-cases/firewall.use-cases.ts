import { InjectQueue } from '@nestjs/bullmq';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Queue } from 'bullmq';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type { InterruptPriority } from '@/infrastructure/database/schema';
import { DOMAIN_EVENTS } from '@/modules/events/domain/workspace-events.types';
import {
  canSendOverride,
  DEFAULT_DAILY_INTERRUPT_QUOTA,
  evaluateInterruptRouting,
  type FocusDurationMinutes,
} from '../../domain/firewall.logic';
import {
  FIREWALL_JOB_NAMES,
  FIREWALL_QUEUE,
} from '../../infrastructure/firewall.worker';
import {
  FIREWALL_REPOSITORY,
  type FirewallRepositoryPort,
  type FlagAbuseResult,
  type FocusSessionRecord,
  type InterruptRequestRecord,
  type MemberFocusStatusRecord,
} from '../ports/firewall.repository.port';

export function focusExpireJobId(sessionId: string): string {
  return `focus-expire-${sessionId}`;
}

export interface MyFocusStatusResponse {
  readonly status: 'IN_FLOW' | 'AVAILABLE';
  readonly session: FocusSessionRecord | null;
  readonly queuedDigestCount: number;
  readonly trustScore: number;
  readonly overrideBlockedUntil: Date | null;
}

@Injectable()
export class EndFocusSessionUseCase {
  private readonly logger = new Logger(EndFocusSessionUseCase.name);

  constructor(
    @Inject(FIREWALL_REPOSITORY)
    private readonly repo: FirewallRepositoryPort,
    @InjectQueue(FIREWALL_QUEUE)
    private readonly firewallQueue: Queue,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async execute(input: {
    workspaceId: string;
    userId: string;
    sessionId?: string;
    actorId: string | null;
    requestId: string;
  }): Promise<{
    ended: boolean;
    flushedCount: number;
    flushedInterrupts: InterruptRequestRecord[];
  }> {
    const result = await this.repo.endFocusSession(input);
    if (!result.session) {
      return { ended: false, flushedCount: 0, flushedInterrupts: [] };
    }

    try {
      const existing = await this.firewallQueue.getJob(
        focusExpireJobId(result.session.id),
      );
      if (existing) {
        await existing.remove();
      }
    } catch (error) {
      this.logger.warn({
        msg: 'Failed to remove focus-expire BullMQ job',
        sessionId: result.session.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }

    this.eventEmitter.emit(DOMAIN_EVENTS.SSE_WORKSPACE, {
      workspaceId: input.workspaceId,
      type: 'digest.delivered',
      payload: {
        userId: input.userId,
        sessionId: result.session.id,
        count: result.flushedInterrupts.length,
      },
    });

    if (result.flushedInterrupts.length > 0 && result.userEmail) {
      await this.firewallQueue.add(
        FIREWALL_JOB_NAMES.SEND_DIGEST_EMAIL,
        {
          workspaceId: input.workspaceId,
          recipientEmail: result.userEmail,
          emailProps: {
            recipientName: result.userFullName,
            endedAtIso: new Date().toISOString(),
            items: result.flushedInterrupts.map((item) => ({
              id: item.id,
              senderName: item.senderName,
              priority: item.priority,
              title: item.title,
              contextUrl: item.contextUrl,
              createdAtIso: item.createdAt.toISOString(),
            })),
          },
        },
        {
          jobId: `focus-digest-email-${result.session.id}`,
          removeOnComplete: true,
        },
      );
    }

    return {
      ended: true,
      flushedCount: result.flushedInterrupts.length,
      flushedInterrupts: result.flushedInterrupts,
    };
  }
}

@Injectable()
export class GetMyFocusStatusUseCase {
  constructor(
    @Inject(FIREWALL_REPOSITORY)
    private readonly repo: FirewallRepositoryPort,
    private readonly endFocusSession: EndFocusSessionUseCase,
  ) {}

  async execute(
    workspaceId: string,
    userId: string,
    requestId: string,
  ): Promise<MyFocusStatusResponse> {
    let session = await this.repo.getActiveFocusSession(workspaceId, userId);
    const now = new Date();

    if (session && session.endsAt.getTime() <= now.getTime()) {
      await this.endFocusSession.execute({
        workspaceId,
        userId,
        sessionId: session.id,
        actorId: null,
        requestId,
      });
      session = null;
    }

    const [queuedDigestCount, trustInfo] = await Promise.all([
      this.repo.countQueuedDigest(workspaceId, userId),
      this.repo.getMemberTrustInfo(workspaceId, userId),
    ]);

    return {
      status: session ? 'IN_FLOW' : 'AVAILABLE',
      session,
      queuedDigestCount,
      trustScore: trustInfo?.trustScore ?? 100,
      overrideBlockedUntil: trustInfo?.overrideBlockedUntil ?? null,
    };
  }
}

@Injectable()
export class ListMemberFocusStatusesUseCase {
  constructor(
    @Inject(FIREWALL_REPOSITORY)
    private readonly repo: FirewallRepositoryPort,
  ) {}

  async execute(workspaceId: string): Promise<MemberFocusStatusRecord[]> {
    return this.repo.listMemberFocusStatuses(workspaceId);
  }
}

@Injectable()
export class StartFocusSessionUseCase {
  private readonly logger = new Logger(StartFocusSessionUseCase.name);

  constructor(
    @Inject(FIREWALL_REPOSITORY)
    private readonly repo: FirewallRepositoryPort,
    @InjectQueue(FIREWALL_QUEUE)
    private readonly firewallQueue: Queue,
  ) {}

  async execute(input: {
    workspaceId: string;
    userId: string;
    durationMinutes: FocusDurationMinutes;
    dailyInterruptQuota?: number;
    requestId: string;
  }): Promise<FocusSessionRecord> {
    const startsAt = new Date();
    const endsAt = new Date(
      startsAt.getTime() + input.durationMinutes * 60 * 1000,
    );

    const { session, closedSessionId } = await this.repo.startFocusSession({
      workspaceId: input.workspaceId,
      userId: input.userId,
      startsAt,
      endsAt,
      dailyInterruptQuota:
        input.dailyInterruptQuota ?? DEFAULT_DAILY_INTERRUPT_QUOTA,
      requestId: input.requestId,
    });

    if (closedSessionId) {
      try {
        const oldJob = await this.firewallQueue.getJob(
          focusExpireJobId(closedSessionId),
        );
        if (oldJob) {
          await oldJob.remove();
        }
      } catch (error) {
        this.logger.warn({
          msg: 'Failed to remove superseded focus-expire job',
          closedSessionId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    const delay = Math.max(0, endsAt.getTime() - Date.now());
    await this.firewallQueue.add(
      FIREWALL_JOB_NAMES.EXPIRE_FOCUS,
      {
        sessionId: session.id,
        workspaceId: input.workspaceId,
        userId: input.userId,
      },
      {
        jobId: focusExpireJobId(session.id),
        delay,
        removeOnComplete: true,
      },
    );

    return session;
  }
}

@Injectable()
export class ListInterruptsUseCase {
  constructor(
    @Inject(FIREWALL_REPOSITORY)
    private readonly repo: FirewallRepositoryPort,
    private readonly getMyFocusStatus: GetMyFocusStatusUseCase,
  ) {}

  async execute(
    workspaceId: string,
    userId: string,
    direction: 'incoming' | 'outgoing' | 'all',
    requestId: string,
  ): Promise<{
    items: InterruptRequestRecord[];
    queuedDigestCount: number;
  }> {
    const [focusStatus, items] = await Promise.all([
      this.getMyFocusStatus.execute(workspaceId, userId, requestId),
      this.repo.listInterrupts(workspaceId, userId, direction),
    ]);

    const visibleItems =
      focusStatus.status === 'IN_FLOW'
        ? items.filter(
            (item) =>
              !(
                item.targetUserId === userId &&
                item.status === 'QUEUED_FOR_DIGEST'
              ),
          )
        : items;

    return {
      items: visibleItems,
      queuedDigestCount: focusStatus.queuedDigestCount,
    };
  }
}

@Injectable()
export class CreateInterruptUseCase {
  constructor(
    @Inject(FIREWALL_REPOSITORY)
    private readonly repo: FirewallRepositoryPort,
    private readonly endFocusSession: EndFocusSessionUseCase,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async execute(input: {
    workspaceId: string;
    senderId: string;
    targetUserId: string;
    priority: InterruptPriority;
    title: string;
    contextUrl: string | null;
    isOverride: boolean;
    requestId: string;
  }): Promise<InterruptRequestRecord> {
    if (input.senderId === input.targetUserId) {
      throw new DomainException({
        code: ERROR_CODES.FIREWALL_SELF_INTERRUPT_FORBIDDEN,
        httpStatus: HttpStatus.BAD_REQUEST,
      });
    }

    const [senderTrust, targetTrust] = await Promise.all([
      this.repo.getMemberTrustInfo(input.workspaceId, input.senderId),
      this.repo.getMemberTrustInfo(input.workspaceId, input.targetUserId),
    ]);

    if (!senderTrust || !targetTrust) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
      });
    }

    const now = new Date();
    if (input.isOverride) {
      const eligibility = canSendOverride(
        senderTrust.trustScore,
        senderTrust.overrideBlockedUntil,
        now,
      );
      if (!eligibility.allowed) {
        throw new DomainException({
          code: ERROR_CODES.FIREWALL_TRUST_SCORE_LOW,
          httpStatus: HttpStatus.FORBIDDEN,
          details: {
            trustScore: senderTrust.trustScore,
            overrideBlockedUntil: senderTrust.overrideBlockedUntil,
          },
        });
      }
    }

    let targetSession = await this.repo.getActiveFocusSession(
      input.workspaceId,
      input.targetUserId,
    );

    if (targetSession && targetSession.endsAt.getTime() <= now.getTime()) {
      await this.endFocusSession.execute({
        workspaceId: input.workspaceId,
        userId: input.targetUserId,
        sessionId: targetSession.id,
        actorId: null,
        requestId: input.requestId,
      });
      targetSession = null;
    }

    const routing = evaluateInterruptRouting({
      targetInFlow: targetSession !== null,
      priority: input.priority,
      isOverride: input.isOverride,
      usedInterrupts: targetSession?.usedInterrupts ?? 0,
      dailyInterruptQuota:
        targetSession?.dailyInterruptQuota ?? DEFAULT_DAILY_INTERRUPT_QUOTA,
    });

    if (routing.quotaExceeded) {
      throw new DomainException({
        code: ERROR_CODES.FIREWALL_QUOTA_EXCEEDED,
        httpStatus: HttpStatus.TOO_MANY_REQUESTS,
      });
    }

    const created = await this.repo.createInterrupt({
      workspaceId: input.workspaceId,
      senderId: input.senderId,
      targetUserId: input.targetUserId,
      priority: input.priority,
      title: input.title,
      contextUrl: input.contextUrl,
      isOverride: input.isOverride,
      status: routing.status,
      deliveredAt: routing.status === 'DELIVERED' ? now : null,
      activeSessionIdToIncrement:
        routing.incrementQuota && targetSession ? targetSession.id : null,
      requestId: input.requestId,
    });

    if (created.status === 'DELIVERED') {
      this.eventEmitter.emit(DOMAIN_EVENTS.SSE_WORKSPACE, {
        workspaceId: input.workspaceId,
        type: created.isOverride ? 'firewall.override' : 'firewall.interrupt',
        payload: {
          interruptId: created.id,
          senderId: created.senderId,
          senderName: created.senderName,
          targetUserId: created.targetUserId,
          priority: created.priority,
          title: created.title,
          isOverride: created.isOverride,
        },
      });
    }

    return created;
  }
}

@Injectable()
export class UpdateInterruptStatusUseCase {
  constructor(
    @Inject(FIREWALL_REPOSITORY)
    private readonly repo: FirewallRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    interruptId: string;
    targetUserId: string;
    toStatus: 'ACKNOWLEDGED' | 'RESOLVED';
    requestId: string;
  }): Promise<InterruptRequestRecord> {
    return this.repo.updateInterruptStatus(input);
  }
}

@Injectable()
export class FlagAbuseUseCase {
  constructor(
    @Inject(FIREWALL_REPOSITORY)
    private readonly repo: FirewallRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    interruptId: string;
    targetUserId: string;
    requestId: string;
  }): Promise<FlagAbuseResult> {
    return this.repo.flagAbuse(input);
  }
}

import { HttpStatus } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Queue } from 'bullmq';
import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import { DOMAIN_EVENTS } from '@/modules/events/domain/workspace-events.types';
import { computeTrustScorePenalty } from '../domain/firewall.logic';
import { FIREWALL_JOB_NAMES } from '../infrastructure/firewall.worker';
import type {
  EndFocusResult,
  FirewallRepositoryPort,
  FlagAbuseResult,
  FocusSessionRecord,
  InterruptRequestRecord,
  MemberFocusStatusRecord,
  MemberTrustInfo,
} from './ports/firewall.repository.port';
import {
  CreateInterruptUseCase,
  EndFocusSessionUseCase,
  FlagAbuseUseCase,
  GetMyFocusStatusUseCase,
  ListInterruptsUseCase,
  StartFocusSessionUseCase,
} from './use-cases/firewall.use-cases';

class InMemoryFirewallHarness implements FirewallRepositoryPort {
  public sessions: FocusSessionRecord[] = [];
  public interrupts: InterruptRequestRecord[] = [];
  public members = new Map<string, MemberTrustInfo>();
  private seq = 0;

  constructor() {
    this.members.set('user-target', {
      userId: 'user-target',
      email: 'target@aegisops.local',
      fullName: 'Target Dev',
      trustScore: 100,
      overrideBlockedUntil: null,
    });
    this.members.set('user-sender', {
      userId: 'user-sender',
      email: 'sender@aegisops.local',
      fullName: 'Sender Dev',
      trustScore: 100,
      overrideBlockedUntil: null,
    });
  }

  async getActiveFocusSession(
    workspaceId: string,
    userId: string,
  ): Promise<FocusSessionRecord | null> {
    return (
      this.sessions.find(
        (s) =>
          s.workspaceId === workspaceId &&
          s.userId === userId &&
          s.status === 'IN_FLOW',
      ) ?? null
    );
  }

  async getMemberTrustInfo(
    _workspaceId: string,
    userId: string,
  ): Promise<MemberTrustInfo | null> {
    return this.members.get(userId) ?? null;
  }

  async countQueuedDigest(
    workspaceId: string,
    userId: string,
  ): Promise<number> {
    return this.interrupts.filter(
      (i) =>
        i.workspaceId === workspaceId &&
        i.targetUserId === userId &&
        i.status === 'QUEUED_FOR_DIGEST',
    ).length;
  }

  async listMemberFocusStatuses(
    workspaceId: string,
  ): Promise<MemberFocusStatusRecord[]> {
    const now = Date.now();
    return Array.from(this.members.values()).map((m) => {
      const active = this.sessions.find(
        (s) =>
          s.workspaceId === workspaceId &&
          s.userId === m.userId &&
          s.status === 'IN_FLOW' &&
          s.endsAt.getTime() > now,
      );
      return {
        userId: m.userId,
        email: m.email,
        fullName: m.fullName,
        role: 'DEVELOPER',
        status: active ? 'IN_FLOW' : 'AVAILABLE',
        endsAt: active ? active.endsAt : null,
        trustScore: m.trustScore,
        overrideBlockedUntil: m.overrideBlockedUntil,
      };
    });
  }

  async startFocusSession(input: {
    workspaceId: string;
    userId: string;
    startsAt: Date;
    endsAt: Date;
    dailyInterruptQuota: number;
    requestId: string;
  }): Promise<{ session: FocusSessionRecord; closedSessionId: string | null }> {
    let closedSessionId: string | null = null;
    for (let i = 0; i < this.sessions.length; i++) {
      const s = this.sessions[i];
      if (
        s &&
        s.workspaceId === input.workspaceId &&
        s.userId === input.userId &&
        s.status === 'IN_FLOW'
      ) {
        closedSessionId = s.id;
        this.sessions[i] = { ...s, status: 'AVAILABLE' };
      }
    }

    this.seq += 1;
    const session: FocusSessionRecord = {
      id: `session-${this.seq}`,
      workspaceId: input.workspaceId,
      userId: input.userId,
      status: 'IN_FLOW',
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      dailyInterruptQuota: input.dailyInterruptQuota,
      usedInterrupts: 0,
      createdAt: input.startsAt,
      updatedAt: input.startsAt,
    };
    this.sessions.push(session);
    return { session, closedSessionId };
  }

  async endFocusSession(input: {
    workspaceId: string;
    userId: string;
    sessionId?: string;
    actorId: string | null;
    requestId: string;
  }): Promise<EndFocusResult> {
    const idx = this.sessions.findIndex(
      (s) =>
        s.workspaceId === input.workspaceId &&
        s.userId === input.userId &&
        s.status === 'IN_FLOW' &&
        (!input.sessionId || s.id === input.sessionId),
    );
    if (idx === -1) {
      return {
        session: null,
        flushedInterrupts: [],
        userEmail: '',
        userFullName: '',
      };
    }

    const now = new Date();
    const updatedSession: FocusSessionRecord = {
      ...this.sessions[idx]!,
      status: 'AVAILABLE',
      updatedAt: now,
    };
    this.sessions[idx] = updatedSession;

    const flushedInterrupts: InterruptRequestRecord[] = [];
    for (let i = 0; i < this.interrupts.length; i++) {
      const item = this.interrupts[i]!;
      if (
        item.workspaceId === input.workspaceId &&
        item.targetUserId === input.userId &&
        item.status === 'QUEUED_FOR_DIGEST'
      ) {
        const delivered: InterruptRequestRecord = {
          ...item,
          status: 'DELIVERED',
          deliveredAt: now,
          updatedAt: now,
        };
        this.interrupts[i] = delivered;
        flushedInterrupts.push(delivered);
      }
    }

    const member = this.members.get(input.userId);
    return {
      session: updatedSession,
      flushedInterrupts,
      userEmail: member?.email ?? '',
      userFullName: member?.fullName ?? '',
    };
  }

  async listInterrupts(
    workspaceId: string,
    userId: string,
    direction: 'incoming' | 'outgoing' | 'all',
  ): Promise<InterruptRequestRecord[]> {
    return this.interrupts.filter((i) => {
      if (i.workspaceId !== workspaceId) return false;
      if (direction === 'incoming') return i.targetUserId === userId;
      if (direction === 'outgoing') return i.senderId === userId;
      return i.targetUserId === userId || i.senderId === userId;
    });
  }

  async createInterrupt(input: {
    workspaceId: string;
    senderId: string;
    targetUserId: string;
    priority: InterruptRequestRecord['priority'];
    title: string;
    contextUrl: string | null;
    isOverride: boolean;
    status: 'QUEUED_FOR_DIGEST' | 'DELIVERED';
    deliveredAt: Date | null;
    activeSessionIdToIncrement: string | null;
    requestId: string;
  }): Promise<InterruptRequestRecord> {
    this.seq += 1;
    const now = new Date();
    const sender = this.members.get(input.senderId);
    const target = this.members.get(input.targetUserId);
    const record: InterruptRequestRecord = {
      id: `int-${this.seq}`,
      workspaceId: input.workspaceId,
      senderId: input.senderId,
      senderName: sender?.fullName ?? 'Sender',
      senderEmail: sender?.email ?? '',
      targetUserId: input.targetUserId,
      targetName: target?.fullName ?? 'Target',
      targetEmail: target?.email ?? '',
      priority: input.priority,
      title: input.title,
      contextUrl: input.contextUrl,
      isOverride: input.isOverride,
      status: input.status,
      abuseFlagged: false,
      deliveredAt: input.deliveredAt,
      createdAt: now,
      updatedAt: now,
    };
    this.interrupts.push(record);

    if (input.activeSessionIdToIncrement) {
      const sIdx = this.sessions.findIndex(
        (s) => s.id === input.activeSessionIdToIncrement,
      );
      if (sIdx !== -1) {
        const s = this.sessions[sIdx]!;
        this.sessions[sIdx] = {
          ...s,
          usedInterrupts: s.usedInterrupts + 1,
        };
      }
    }

    return record;
  }

  async updateInterruptStatus(input: {
    workspaceId: string;
    interruptId: string;
    targetUserId: string;
    toStatus: 'ACKNOWLEDGED' | 'RESOLVED';
    requestId: string;
  }): Promise<InterruptRequestRecord> {
    const idx = this.interrupts.findIndex(
      (i) => i.id === input.interruptId && i.workspaceId === input.workspaceId,
    );
    if (idx === -1) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
      });
    }
    const updated: InterruptRequestRecord = {
      ...this.interrupts[idx]!,
      status: input.toStatus,
      updatedAt: new Date(),
    };
    this.interrupts[idx] = updated;
    return updated;
  }

  async flagAbuse(input: {
    workspaceId: string;
    interruptId: string;
    targetUserId: string;
    requestId: string;
  }): Promise<FlagAbuseResult> {
    const idx = this.interrupts.findIndex(
      (i) => i.id === input.interruptId && i.workspaceId === input.workspaceId,
    );
    if (idx === -1) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
      });
    }
    const existing = this.interrupts[idx]!;
    if (existing.targetUserId !== input.targetUserId) {
      throw new DomainException({
        code: ERROR_CODES.AUTH_FORBIDDEN_ROLE,
        httpStatus: HttpStatus.FORBIDDEN,
      });
    }
    if (existing.abuseFlagged) {
      throw new DomainException({
        code: ERROR_CODES.FIREWALL_ALREADY_FLAGGED,
        httpStatus: HttpStatus.CONFLICT,
      });
    }

    const now = new Date();
    const updatedInterrupt: InterruptRequestRecord = {
      ...existing,
      abuseFlagged: true,
      status: 'RESOLVED',
      updatedAt: now,
    };
    this.interrupts[idx] = updatedInterrupt;

    const sender = this.members.get(existing.senderId)!;
    const penalty = computeTrustScorePenalty(sender.trustScore, now);
    this.members.set(existing.senderId, {
      ...sender,
      trustScore: penalty.nextTrustScore,
      overrideBlockedUntil:
        penalty.overrideBlockedUntil ?? sender.overrideBlockedUntil,
    });

    return {
      interrupt: updatedInterrupt,
      nextTrustScore: penalty.nextTrustScore,
      overrideBlockedUntil:
        penalty.overrideBlockedUntil ?? sender.overrideBlockedUntil,
    };
  }
}

function createMockQueue() {
  const addedJobs: Array<{ name: string; data: unknown; opts: unknown }> = [];
  const queue = {
    addedJobs,
    add: async (name: string, data: unknown, opts: unknown) => {
      addedJobs.push({ name, data, opts });
      return { id: name, remove: async () => {} };
    },
    getJob: async () => null,
  } as unknown as Queue & {
    addedJobs: Array<{ name: string; data: unknown; opts: unknown }>;
  };
  return queue;
}

describe('Firewall Integration', () => {
  const workspaceId = 'ws-1';

  it('queues LOW request during IN_FLOW and flushes to DELIVERED on focus/end', async () => {
    const repo = new InMemoryFirewallHarness();
    const queue = createMockQueue();
    const emitter = new EventEmitter2();
    const sseEvents: Array<{ type: string; payload: Record<string, unknown> }> =
      [];
    emitter.on(DOMAIN_EVENTS.SSE_WORKSPACE, (evt) => sseEvents.push(evt));

    const startUseCase = new StartFocusSessionUseCase(repo, queue);
    const endUseCase = new EndFocusSessionUseCase(repo, queue, emitter);
    const getStatusUseCase = new GetMyFocusStatusUseCase(repo, endUseCase);
    const listUseCase = new ListInterruptsUseCase(repo, getStatusUseCase);
    const createUseCase = new CreateInterruptUseCase(repo, endUseCase, emitter);

    await startUseCase.execute({
      workspaceId,
      userId: 'user-target',
      durationMinutes: 60,
      requestId: 'req-1',
    });

    expect(queue.addedJobs[0]?.name).toBe(FIREWALL_JOB_NAMES.EXPIRE_FOCUS);

    const queued = await createUseCase.execute({
      workspaceId,
      senderId: 'user-sender',
      targetUserId: 'user-target',
      priority: 'LOW',
      title: 'Check non-urgent PR #101',
      contextUrl: null,
      isOverride: false,
      requestId: 'req-2',
    });
    expect(queued.status).toBe('QUEUED_FOR_DIGEST');

    // While IN_FLOW, details are hidden from target's visible list, only count is exposed
    const duringFlow = await listUseCase.execute(
      workspaceId,
      'user-target',
      'incoming',
      'req-3',
    );
    expect(duringFlow.queuedDigestCount).toBe(1);
    expect(duringFlow.items).toHaveLength(0);

    // End focus session -> flushes Digest Queue to DELIVERED + SSE + Digest Email
    const ended = await endUseCase.execute({
      workspaceId,
      userId: 'user-target',
      actorId: 'user-target',
      requestId: 'req-4',
    });
    expect(ended.ended).toBe(true);
    expect(ended.flushedCount).toBe(1);
    expect(ended.flushedInterrupts[0]?.status).toBe('DELIVERED');
    expect(sseEvents.some((e) => e.type === 'digest.delivered')).toBe(true);
    expect(
      queue.addedJobs.some(
        (j) => j.name === FIREWALL_JOB_NAMES.SEND_DIGEST_EMAIL,
      ),
    ).toBe(true);

    const afterFlow = await listUseCase.execute(
      workspaceId,
      'user-target',
      'incoming',
      'req-5',
    );
    expect(afterFlow.queuedDigestCount).toBe(0);
    expect(afterFlow.items).toHaveLength(1);
    expect(afterFlow.items[0]?.status).toBe('DELIVERED');
  });

  it('pierces IN_FLOW on Override and blocks after 3 Flag Abuse penalties (< 50)', async () => {
    const repo = new InMemoryFirewallHarness();
    const queue = createMockQueue();
    const emitter = new EventEmitter2();
    const sseEvents: Array<{ type: string }> = [];
    emitter.on(DOMAIN_EVENTS.SSE_WORKSPACE, (evt) => sseEvents.push(evt));

    const startUseCase = new StartFocusSessionUseCase(repo, queue);
    const endUseCase = new EndFocusSessionUseCase(repo, queue, emitter);
    const createUseCase = new CreateInterruptUseCase(repo, endUseCase, emitter);
    const flagUseCase = new FlagAbuseUseCase(repo);

    await startUseCase.execute({
      workspaceId,
      userId: 'user-target',
      durationMinutes: 120,
      dailyInterruptQuota: 5,
      requestId: 'req-10',
    });

    // Send 3 override interrupts and flag each one (-25 each: 100 -> 75 -> 50 -> 25)
    for (let i = 1; i <= 3; i++) {
      const overrideReq = await createUseCase.execute({
        workspaceId,
        senderId: 'user-sender',
        targetUserId: 'user-target',
        priority: 'LOW',
        title: `Override #${i}`,
        contextUrl: null,
        isOverride: true,
        requestId: `req-ov-${i}`,
      });
      expect(overrideReq.status).toBe('DELIVERED');

      const flagResult = await flagUseCase.execute({
        workspaceId,
        interruptId: overrideReq.id,
        targetUserId: 'user-target',
        requestId: `req-flag-${i}`,
      });
      expect(flagResult.nextTrustScore).toBe(100 - i * 25);

      if (i === 3) {
        expect(flagResult.overrideBlockedUntil).not.toBeNull();
      }
    }

    expect(sseEvents.filter((e) => e.type === 'firewall.override')).toHaveLength(
      3,
    );

    // 4th override attempt must fail with FIREWALL_TRUST_SCORE_LOW (403)
    await expect(
      createUseCase.execute({
        workspaceId,
        senderId: 'user-sender',
        targetUserId: 'user-target',
        priority: 'LOW',
        title: 'Override #4 should be blocked',
        contextUrl: null,
        isOverride: true,
        requestId: 'req-ov-4',
      }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.FIREWALL_TRUST_SCORE_LOW,
      httpStatus: HttpStatus.FORBIDDEN,
    });
  });
});

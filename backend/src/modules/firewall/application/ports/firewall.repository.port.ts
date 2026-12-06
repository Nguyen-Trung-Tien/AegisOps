import type {
  FocusSessionStatus,
  InterruptPriority,
  InterruptStatus,
} from '@/infrastructure/database/schema';

export const FIREWALL_REPOSITORY = Symbol('FIREWALL_REPOSITORY');

export interface FocusSessionRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly userId: string;
  readonly status: FocusSessionStatus;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly dailyInterruptQuota: number;
  readonly usedInterrupts: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface MemberTrustInfo {
  readonly userId: string;
  readonly email: string;
  readonly fullName: string;
  readonly trustScore: number;
  readonly overrideBlockedUntil: Date | null;
}

export interface MemberFocusStatusRecord {
  readonly userId: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: string;
  readonly status: FocusSessionStatus;
  readonly endsAt: Date | null;
  readonly trustScore: number;
  readonly overrideBlockedUntil: Date | null;
}

export interface InterruptRequestRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly senderId: string;
  readonly senderName: string;
  readonly senderEmail: string;
  readonly targetUserId: string;
  readonly targetName: string;
  readonly targetEmail: string;
  readonly priority: InterruptPriority;
  readonly title: string;
  readonly contextUrl: string | null;
  readonly isOverride: boolean;
  readonly status: InterruptStatus;
  readonly abuseFlagged: boolean;
  readonly deliveredAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface EndFocusResult {
  readonly session: FocusSessionRecord | null;
  readonly flushedInterrupts: InterruptRequestRecord[];
  readonly userEmail: string;
  readonly userFullName: string;
}

export interface FlagAbuseResult {
  readonly interrupt: InterruptRequestRecord;
  readonly nextTrustScore: number;
  readonly overrideBlockedUntil: Date | null;
}

export interface FirewallRepositoryPort {
  getActiveFocusSession(
    workspaceId: string,
    userId: string,
  ): Promise<FocusSessionRecord | null>;

  getMemberTrustInfo(
    workspaceId: string,
    userId: string,
  ): Promise<MemberTrustInfo | null>;

  countQueuedDigest(workspaceId: string, userId: string): Promise<number>;

  listMemberFocusStatuses(
    workspaceId: string,
  ): Promise<MemberFocusStatusRecord[]>;

  startFocusSession(input: {
    workspaceId: string;
    userId: string;
    startsAt: Date;
    endsAt: Date;
    dailyInterruptQuota: number;
    requestId: string;
  }): Promise<{ session: FocusSessionRecord; closedSessionId: string | null }>;

  endFocusSession(input: {
    workspaceId: string;
    userId: string;
    sessionId?: string;
    actorId: string | null;
    requestId: string;
  }): Promise<EndFocusResult>;

  listInterrupts(
    workspaceId: string,
    userId: string,
    direction: 'incoming' | 'outgoing' | 'all',
  ): Promise<InterruptRequestRecord[]>;

  createInterrupt(input: {
    workspaceId: string;
    senderId: string;
    targetUserId: string;
    priority: InterruptPriority;
    title: string;
    contextUrl: string | null;
    isOverride: boolean;
    status: 'QUEUED_FOR_DIGEST' | 'DELIVERED';
    deliveredAt: Date | null;
    activeSessionIdToIncrement: string | null;
    requestId: string;
  }): Promise<InterruptRequestRecord>;

  updateInterruptStatus(input: {
    workspaceId: string;
    interruptId: string;
    targetUserId: string;
    toStatus: 'ACKNOWLEDGED' | 'RESOLVED';
    requestId: string;
  }): Promise<InterruptRequestRecord>;

  flagAbuse(input: {
    workspaceId: string;
    interruptId: string;
    targetUserId: string;
    requestId: string;
  }): Promise<FlagAbuseResult>;
}

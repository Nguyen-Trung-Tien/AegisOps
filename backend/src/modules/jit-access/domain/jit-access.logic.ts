import type {
  GrantScope,
  GrantStatus,
  GrantType,
  WorkspaceRole,
} from '@/infrastructure/database/schema';

export const MAX_CR_GRANT_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
export const BREAK_GLASS_TTL_MS = 60 * 60 * 1000; // 60 minutes
export const BREAK_GLASS_REVIEW_DEADLINE_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface CrGrantWindow {
  readonly startsAt: Date;
  readonly expiresAt: Date;
  readonly status: 'SCHEDULED' | 'ACTIVE';
  readonly scope: GrantScope;
}

export function computeCrGrantWindow(
  scheduledStart: Date,
  scheduledEnd: Date,
  now: Date = new Date(),
): CrGrantWindow {
  const startsAt = new Date(scheduledStart.getTime());
  const maxEndMs = startsAt.getTime() + MAX_CR_GRANT_TTL_MS;
  const expiresAt = new Date(Math.min(scheduledEnd.getTime(), maxEndMs));
  const status: 'SCHEDULED' | 'ACTIVE' =
    startsAt.getTime() > now.getTime() ? 'SCHEDULED' : 'ACTIVE';

  return {
    startsAt,
    expiresAt,
    status,
    scope: 'DEPLOY',
  };
}

export function canRevokeGrant(
  grant: {
    readonly userId: string;
    readonly status: GrantStatus;
  },
  actorId: string,
  actorRole: WorkspaceRole,
): { allowed: boolean; reason?: 'NOT_ACTIVE' | 'FORBIDDEN' } {
  if (grant.status !== 'SCHEDULED' && grant.status !== 'ACTIVE') {
    return { allowed: false, reason: 'NOT_ACTIVE' };
  }

  const isPrivileged =
    actorRole === 'ADMIN_SECURITY' || actorRole === 'TECH_LEAD';
  if (grant.userId !== actorId && !isPrivileged) {
    return { allowed: false, reason: 'FORBIDDEN' };
  }

  return { allowed: true };
}

export function validatePostHocReview(
  grant: {
    readonly grantType: GrantType;
    readonly userId: string;
    readonly postHocReviewedBy: string | null;
  },
  actorId: string,
): { ok: true } | { ok: false; reason: 'NOT_BREAK_GLASS' | 'ALREADY_REVIEWED' | 'SOD_VIOLATION' } {
  if (grant.grantType !== 'BREAK_GLASS') {
    return { ok: false, reason: 'NOT_BREAK_GLASS' };
  }
  if (grant.postHocReviewedBy !== null) {
    return { ok: false, reason: 'ALREADY_REVIEWED' };
  }
  if (grant.userId === actorId) {
    return { ok: false, reason: 'SOD_VIOLATION' };
  }
  return { ok: true };
}

export function isBreakGlassReviewOverdue(
  grant: {
    readonly grantType: GrantType;
    readonly postHocReviewDueAt: Date | null;
    readonly postHocReviewedBy: string | null;
  },
  now: Date = new Date(),
): boolean {
  if (grant.grantType !== 'BREAK_GLASS') {
    return false;
  }
  if (grant.postHocReviewedBy !== null) {
    return false;
  }
  if (!grant.postHocReviewDueAt) {
    return false;
  }
  return now.getTime() > grant.postHocReviewDueAt.getTime();
}

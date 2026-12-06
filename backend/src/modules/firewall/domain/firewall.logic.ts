import type {
  InterruptPriority,
  InterruptStatus,
} from '@/infrastructure/database/schema';

export const TRUST_SCORE_MIN = 0;
export const TRUST_SCORE_MAX = 100;
export const TRUST_SCORE_OVERRIDE_THRESHOLD = 50;
export const TRUST_SCORE_ABUSE_PENALTY = 25;
export const OVERRIDE_BLOCK_DAYS = 7;
export const DEFAULT_DAILY_INTERRUPT_QUOTA = 2;

export const ALLOWED_FOCUS_DURATIONS_MINUTES = [30, 60, 120, 180] as const;
export type FocusDurationMinutes =
  (typeof ALLOWED_FOCUS_DURATIONS_MINUTES)[number];

export interface OverrideEligibilityResult {
  readonly allowed: boolean;
  readonly reason?: 'TRUST_SCORE_LOW';
}

export function canSendOverride(
  trustScore: number,
  overrideBlockedUntil: Date | null,
  now: Date = new Date(),
): OverrideEligibilityResult {
  if (trustScore < TRUST_SCORE_OVERRIDE_THRESHOLD) {
    return { allowed: false, reason: 'TRUST_SCORE_LOW' };
  }
  if (overrideBlockedUntil && overrideBlockedUntil.getTime() > now.getTime()) {
    return { allowed: false, reason: 'TRUST_SCORE_LOW' };
  }
  return { allowed: true };
}

export interface InterruptRoutingInput {
  readonly targetInFlow: boolean;
  readonly priority: InterruptPriority;
  readonly isOverride: boolean;
  readonly usedInterrupts: number;
  readonly dailyInterruptQuota: number;
}

export interface InterruptRoutingResult {
  readonly status: 'QUEUED_FOR_DIGEST' | 'DELIVERED';
  readonly incrementQuota: boolean;
  readonly quotaExceeded: boolean;
}

export function evaluateInterruptRouting(
  input: InterruptRoutingInput,
): InterruptRoutingResult {
  if (!input.targetInFlow) {
    return {
      status: 'DELIVERED',
      incrementQuota: false,
      quotaExceeded: false,
    };
  }

  const isLowOrMedium =
    input.priority === 'LOW' || input.priority === 'MEDIUM';

  if (isLowOrMedium && !input.isOverride) {
    return {
      status: 'QUEUED_FOR_DIGEST',
      incrementQuota: false,
      quotaExceeded: false,
    };
  }

  if (
    input.priority !== 'CRITICAL' &&
    input.usedInterrupts >= input.dailyInterruptQuota
  ) {
    return {
      status: 'QUEUED_FOR_DIGEST',
      incrementQuota: false,
      quotaExceeded: true,
    };
  }

  return {
    status: 'DELIVERED',
    incrementQuota: true,
    quotaExceeded: false,
  };
}

export interface TrustScorePenaltyResult {
  readonly nextTrustScore: number;
  readonly overrideBlockedUntil: Date | null;
}

export function computeTrustScorePenalty(
  currentScore: number,
  now: Date = new Date(),
): TrustScorePenaltyResult {
  const nextTrustScore = Math.max(
    TRUST_SCORE_MIN,
    currentScore - TRUST_SCORE_ABUSE_PENALTY,
  );
  const overrideBlockedUntil =
    nextTrustScore < TRUST_SCORE_OVERRIDE_THRESHOLD
      ? new Date(now.getTime() + OVERRIDE_BLOCK_DAYS * 24 * 60 * 60 * 1000)
      : null;

  return {
    nextTrustScore,
    overrideBlockedUntil,
  };
}

export function canTransitionInterruptStatus(
  from: InterruptStatus,
  to: 'ACKNOWLEDGED' | 'RESOLVED',
): boolean {
  if (to === 'ACKNOWLEDGED') {
    return from === 'DELIVERED';
  }
  return from === 'DELIVERED' || from === 'ACKNOWLEDGED';
}

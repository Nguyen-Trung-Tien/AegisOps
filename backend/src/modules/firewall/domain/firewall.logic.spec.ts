import { describe, expect, it } from 'vitest';
import {
  canSendOverride,
  canTransitionInterruptStatus,
  computeTrustScorePenalty,
  evaluateInterruptRouting,
} from './firewall.logic';

describe('firewall.logic', () => {
  it('allows override when trust_score >= 50 and not blocked', () => {
    const now = new Date('2026-12-06T10:00:00Z');
    expect(canSendOverride(50, null, now)).toEqual({ allowed: true });
    expect(
      canSendOverride(75, new Date('2026-12-05T10:00:00Z'), now),
    ).toEqual({ allowed: true });
  });

  it('blocks override when trust_score < 50 or override_blocked_until is in future', () => {
    const now = new Date('2026-12-06T10:00:00Z');
    expect(canSendOverride(49, null, now)).toEqual({
      allowed: false,
      reason: 'TRUST_SCORE_LOW',
    });
    expect(
      canSendOverride(80, new Date('2026-12-10T10:00:00Z'), now),
    ).toEqual({
      allowed: false,
      reason: 'TRUST_SCORE_LOW',
    });
  });

  it('queues LOW/MEDIUM non-override interrupts when target is IN_FLOW', () => {
    expect(
      evaluateInterruptRouting({
        targetInFlow: true,
        priority: 'LOW',
        isOverride: false,
        usedInterrupts: 0,
        dailyInterruptQuota: 2,
      }),
    ).toEqual({
      status: 'QUEUED_FOR_DIGEST',
      incrementQuota: false,
      quotaExceeded: false,
    });
  });

  it('delivers override immediately when within quota and increments quota', () => {
    expect(
      evaluateInterruptRouting({
        targetInFlow: true,
        priority: 'LOW',
        isOverride: true,
        usedInterrupts: 1,
        dailyInterruptQuota: 2,
      }),
    ).toEqual({
      status: 'DELIVERED',
      incrementQuota: true,
      quotaExceeded: false,
    });
  });

  it('flags quotaExceeded for non-CRITICAL when used >= quota while IN_FLOW', () => {
    expect(
      evaluateInterruptRouting({
        targetInFlow: true,
        priority: 'HIGH',
        isOverride: false,
        usedInterrupts: 2,
        dailyInterruptQuota: 2,
      }),
    ).toEqual({
      status: 'QUEUED_FOR_DIGEST',
      incrementQuota: false,
      quotaExceeded: true,
    });
  });

  it('allows CRITICAL to bypass quota', () => {
    expect(
      evaluateInterruptRouting({
        targetInFlow: true,
        priority: 'CRITICAL',
        isOverride: false,
        usedInterrupts: 2,
        dailyInterruptQuota: 2,
      }),
    ).toEqual({
      status: 'DELIVERED',
      incrementQuota: true,
      quotaExceeded: false,
    });
  });

  it('computes -25 trust score penalty and 7-day block when < 50', () => {
    const now = new Date('2026-12-06T10:00:00Z');
    const step1 = computeTrustScorePenalty(100, now);
    expect(step1.nextTrustScore).toBe(75);
    expect(step1.overrideBlockedUntil).toBeNull();

    const step2 = computeTrustScorePenalty(75, now);
    expect(step2.nextTrustScore).toBe(50);
    expect(step2.overrideBlockedUntil).toBeNull();

    const step3 = computeTrustScorePenalty(50, now);
    expect(step3.nextTrustScore).toBe(25);
    expect(step3.overrideBlockedUntil?.toISOString()).toBe(
      '2026-12-13T10:00:00.000Z',
    );
  });

  it('validates interrupt status transitions', () => {
    expect(canTransitionInterruptStatus('DELIVERED', 'ACKNOWLEDGED')).toBe(
      true,
    );
    expect(canTransitionInterruptStatus('ACKNOWLEDGED', 'RESOLVED')).toBe(true);
    expect(canTransitionInterruptStatus('QUEUED_FOR_DIGEST', 'RESOLVED')).toBe(
      false,
    );
  });
});

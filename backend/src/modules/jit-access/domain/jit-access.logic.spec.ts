import { describe, expect, it } from 'vitest';
import {
  canRevokeGrant,
  computeCrGrantWindow,
  isBreakGlassReviewOverdue,
  MAX_CR_GRANT_TTL_MS,
  validatePostHocReview,
} from './jit-access.logic';

describe('jit-access.logic', () => {
  it('clamps CR grant TTL to 4 hours max and sets ACTIVE when startsAt <= now', () => {
    const now = new Date('2026-12-06T10:00:00.000Z');
    const start = new Date('2026-12-06T09:50:00.000Z');
    const end = new Date('2026-12-06T18:00:00.000Z'); // 8h+ window

    const win = computeCrGrantWindow(start, end, now);
    expect(win.status).toBe('ACTIVE');
    expect(win.scope).toBe('DEPLOY');
    expect(win.expiresAt.getTime() - win.startsAt.getTime()).toBe(
      MAX_CR_GRANT_TTL_MS,
    );
  });

  it('sets SCHEDULED when startsAt > now and keeps shorter TTL', () => {
    const now = new Date('2026-12-06T10:00:00.000Z');
    const start = new Date('2026-12-06T12:00:00.000Z');
    const end = new Date('2026-12-06T13:30:00.000Z');

    const win = computeCrGrantWindow(start, end, now);
    expect(win.status).toBe('SCHEDULED');
    expect(win.expiresAt.toISOString()).toBe('2026-12-06T13:30:00.000Z');
  });

  it('allows owner or ADMIN_SECURITY/TECH_LEAD to revoke active grant, forbids other developers', () => {
    expect(
      canRevokeGrant({ userId: 'u1', status: 'ACTIVE' }, 'u1', 'DEVELOPER'),
    ).toEqual({ allowed: true });
    expect(
      canRevokeGrant({ userId: 'u1', status: 'ACTIVE' }, 'u2', 'TECH_LEAD'),
    ).toEqual({ allowed: true });
    expect(
      canRevokeGrant({ userId: 'u1', status: 'ACTIVE' }, 'u2', 'DEVELOPER'),
    ).toEqual({ allowed: false, reason: 'FORBIDDEN' });
    expect(
      canRevokeGrant({ userId: 'u1', status: 'EXPIRED' }, 'u1', 'ADMIN_SECURITY'),
    ).toEqual({ allowed: false, reason: 'NOT_ACTIVE' });
  });

  it('enforces SoD on post-hoc review', () => {
    expect(
      validatePostHocReview(
        { grantType: 'BREAK_GLASS', userId: 'u1', postHocReviewedBy: null },
        'u1',
      ),
    ).toEqual({ ok: false, reason: 'SOD_VIOLATION' });

    expect(
      validatePostHocReview(
        { grantType: 'BREAK_GLASS', userId: 'u1', postHocReviewedBy: null },
        'u2',
      ),
    ).toEqual({ ok: true });
  });

  it('detects overdue break-glass review past 24h', () => {
    const due = new Date('2026-12-06T10:00:00.000Z');
    expect(
      isBreakGlassReviewOverdue(
        {
          grantType: 'BREAK_GLASS',
          postHocReviewDueAt: due,
          postHocReviewedBy: null,
        },
        new Date('2026-12-06T10:00:01.000Z'),
      ),
    ).toBe(true);

    expect(
      isBreakGlassReviewOverdue(
        {
          grantType: 'BREAK_GLASS',
          postHocReviewDueAt: due,
          postHocReviewedBy: 'u2',
        },
        new Date('2026-12-06T10:00:01.000Z'),
      ),
    ).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import {
  computeDebtRatioPercent,
  computeIsSpof,
  wouldCreateCycle,
} from './asset.logic';

describe('Asset Domain Logic', () => {
  describe('computeIsSpof', () => {
    const now = new Date('2026-12-06T00:00:00.000Z');
    const within90Days = new Date(
      now.getTime() - 45 * 24 * 60 * 60 * 1000,
    );
    const over90Days = new Date(
      now.getTime() - 91 * 24 * 60 * 60 * 1000,
    );

    it('returns true for CRITICAL asset with no backup owner', () => {
      expect(computeIsSpof('CRITICAL', null, within90Days, now)).toBe(true);
    });

    it('returns true for HIGH asset when lastBackupVerifiedAt is null', () => {
      expect(computeIsSpof('HIGH', 'user-2', null, now)).toBe(true);
    });

    it('returns true for CRITICAL asset when backup verification is older than 90 days', () => {
      expect(computeIsSpof('CRITICAL', 'user-2', over90Days, now)).toBe(true);
    });

    it('returns false for CRITICAL/HIGH asset with backup owner verified within 90 days', () => {
      expect(computeIsSpof('CRITICAL', 'user-2', within90Days, now)).toBe(
        false,
      );
      expect(computeIsSpof('HIGH', 'user-2', within90Days, now)).toBe(false);
    });

    it('returns false for MEDIUM or LOW assets even without backup owner', () => {
      expect(computeIsSpof('MEDIUM', null, null, now)).toBe(false);
      expect(computeIsSpof('LOW', null, null, now)).toBe(false);
    });
  });

  describe('wouldCreateCycle', () => {
    it('detects direct self-dependency', () => {
      expect(wouldCreateCycle([], 'A', 'A')).toBe(true);
    });

    it('detects 2-node cycle A -> B and adding B -> A', () => {
      const edges = [{ sourceAssetId: 'A', targetAssetId: 'B' }];
      expect(wouldCreateCycle(edges, 'B', 'A')).toBe(true);
    });

    it('detects transitive 3-node cycle A -> B -> C and adding C -> A', () => {
      const edges = [
        { sourceAssetId: 'A', targetAssetId: 'B' },
        { sourceAssetId: 'B', targetAssetId: 'C' },
      ];
      expect(wouldCreateCycle(edges, 'C', 'A')).toBe(true);
    });

    it('allows valid DAG edge (diamond dependency)', () => {
      const edges = [
        { sourceAssetId: 'A', targetAssetId: 'B' },
        { sourceAssetId: 'A', targetAssetId: 'C' },
        { sourceAssetId: 'B', targetAssetId: 'D' },
      ];
      expect(wouldCreateCycle(edges, 'C', 'D')).toBe(false);
    });
  });

  describe('computeDebtRatioPercent', () => {
    it('computes percentage with ROUND_HALF_UP to 2 decimal places', () => {
      expect(computeDebtRatioPercent('28.50', '40.00')).toBe('71.25');
      expect(computeDebtRatioPercent('1.00', '3.00')).toBe('33.33');
    });
  });
});

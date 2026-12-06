import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import {
  assertDebtPayoffSoD,
  assertValidDebtTransition,
  calculateWeeklyCompound,
  projectDebtOverWeeks,
  shouldFreezeAsset,
} from './tech-debt.logic';

describe('tech-debt.logic (decimal.js ROUND_HALF_UP)', () => {
  it('computes 12 weeks of compounding interest accurately to 0.01', () => {
    // Principal: 10.00h, Rate: 10%/week (0.1000)
    // Week-by-week ROUND_HALF_UP(2):
    // W1: 10.00 + 1.00 = 11.00
    // W2: 11.00 + 1.10 = 12.10
    // W3: 12.10 + 1.21 = 13.31
    // W4: 13.31 + 1.33 = 14.64
    // W5: 14.64 + 1.46 = 16.10
    // W6: 16.10 + 1.61 = 17.71
    // W7: 17.71 + 1.77 = 19.48
    // W8: 19.48 + 1.95 = 21.43
    // W9: 21.43 + 2.14 = 23.57
    // W10: 23.57 + 2.36 = 25.93
    // W11: 25.93 + 2.59 = 28.52
    // W12: 28.52 + 2.85 = 31.37
    const steps = projectDebtOverWeeks('10.00', '0.1000', 12);

    expect(steps).toHaveLength(12);
    expect(steps[0]?.newTotalHours).toBe('11.00');
    expect(steps[3]?.newTotalHours).toBe('14.64');
    expect(steps[7]?.newTotalHours).toBe('21.43');
    expect(steps[11]?.previousHours).toBe('28.52');
    expect(steps[11]?.interestAdded).toBe('2.85');
    expect(steps[11]?.newTotalHours).toBe('31.37');

    // Verify exactness within 0.01 against manual Decimal check
    const last = new Decimal(steps[11]?.newTotalHours ?? '0');
    expect(last.minus(new Decimal('31.37')).abs().lte('0.01')).toBe(true);
  });

  it('rounds half up correctly on 0.005 boundary', () => {
    // 10.05 * 0.05 = 0.5025 -> 0.50; 10.10 * 0.05 = 0.505 -> 0.51
    const step = calculateWeeklyCompound('10.10', '0.0500');
    expect(step.interestAdded).toBe('0.51');
    expect(step.newTotalHours).toBe('10.61');
  });

  it('evaluates asset freeze ceiling inclusively (>= debt_ceiling_hours)', () => {
    expect(shouldFreezeAsset('39.99', '40.00')).toBe(false);
    expect(shouldFreezeAsset('40.00', '40.00')).toBe(true);
    expect(shouldFreezeAsset('42.50', '40.00')).toBe(true);
  });

  it('throws SOD_SELF_APPROVAL_FORBIDDEN when creator tries to approve payoff', () => {
    expect(() => assertDebtPayoffSoD('user-1', 'user-1')).toThrowError(
      DomainException,
    );
    try {
      assertDebtPayoffSoD('user-1', 'user-1');
    } catch (err) {
      expect((err as DomainException).code).toBe(
        ERROR_CODES.SOD_SELF_APPROVAL_FORBIDDEN,
      );
    }
  });

  it('rejects transitions from terminal PAID or WAIVED states', () => {
    expect(() => assertValidDebtTransition('PAID', 'PAYING_OFF')).toThrowError(
      DomainException,
    );
    expect(() => assertValidDebtTransition('WAIVED', 'PAID')).toThrowError(
      DomainException,
    );
  });
});

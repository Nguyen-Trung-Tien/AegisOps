import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import {
  assertAssetNotFrozenForCr,
  assertCrApprovalSoD,
  assertNoFreezeWindowOverlap,
  assertPirReportForClose,
  assertPlansMeetMinLength,
  assertValidCrTransition,
  evaluatePolicyGates,
} from './change-requests.logic';

describe('change-requests domain logic', () => {
  it('validates allowed state transitions and rejects invalid transitions', () => {
    expect(() =>
      assertValidCrTransition('DRAFT', 'PENDING_APPROVAL'),
    ).not.toThrow();
    expect(() =>
      assertValidCrTransition('PENDING_APPROVAL', 'APPROVED'),
    ).not.toThrow();
    expect(() =>
      assertValidCrTransition('IN_PROGRESS', 'ROLLED_BACK'),
    ).not.toThrow();
    expect(() =>
      assertValidCrTransition('ROLLED_BACK', 'CLOSED'),
    ).not.toThrow();

    expect(() => assertValidCrTransition('DRAFT', 'DEPLOYED')).toThrow(
      DomainException,
    );
    expect(() => assertValidCrTransition('CLOSED', 'IN_PROGRESS')).toThrow(
      DomainException,
    );
  });

  it('enforces 30-char minimum for rollback and post-deploy test plans', () => {
    const valid = '123456789012345678901234567890';
    expect(() => assertPlansMeetMinLength(valid, valid)).not.toThrow();

    try {
      assertPlansMeetMinLength('too short', valid);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(DomainException);
      expect((err as DomainException).code).toBe(
        ERROR_CODES.CR_MISSING_ROLLBACK_PLAN,
      );
    }
  });

  it('blocks NORMAL/STANDARD non-refactor CR on FROZEN_FOR_REFACTOR asset, allows refactor-only and EMERGENCY', () => {
    expect(() =>
      assertAssetNotFrozenForCr('FROZEN_FOR_REFACTOR', 'NORMAL', false),
    ).toThrow(DomainException);
    expect(() =>
      assertAssetNotFrozenForCr('FROZEN_FOR_REFACTOR', 'STANDARD', false),
    ).toThrow(DomainException);
    expect(() =>
      assertAssetNotFrozenForCr('FROZEN_FOR_REFACTOR', 'NORMAL', true),
    ).not.toThrow();
    expect(() =>
      assertAssetNotFrozenForCr('FROZEN_FOR_REFACTOR', 'EMERGENCY', false),
    ).not.toThrow();
  });

  it('blocks NORMAL and STANDARD on freeze window overlap, allows EMERGENCY', () => {
    expect(() => assertNoFreezeWindowOverlap('NORMAL', true)).toThrow(
      DomainException,
    );
    expect(() => assertNoFreezeWindowOverlap('STANDARD', true)).toThrow(
      DomainException,
    );
    expect(() => assertNoFreezeWindowOverlap('EMERGENCY', true)).not.toThrow();
  });

  it('enforces SoD on CR approval', () => {
    expect(() => assertCrApprovalSoD('user-1', 'user-2')).not.toThrow();
    try {
      assertCrApprovalSoD('user-1', 'user-1');
      expect.unreachable();
    } catch (err) {
      expect((err as DomainException).code).toBe(
        ERROR_CODES.SOD_SELF_APPROVAL_FORBIDDEN,
      );
    }
  });

  it('requires pir_report_url when closing a ROLLED_BACK CR', () => {
    expect(() =>
      assertPirReportForClose('ROLLED_BACK', 'CLOSED', 'https://pir.local/1'),
    ).not.toThrow();
    expect(() =>
      assertPirReportForClose('DEPLOYED', 'CLOSED', null),
    ).not.toThrow();

    try {
      assertPirReportForClose('ROLLED_BACK', 'CLOSED', '');
      expect.unreachable();
    } catch (err) {
      expect((err as DomainException).code).toBe(
        ERROR_CODES.CR_PIR_REPORT_REQUIRED,
      );
    }
  });

  it('evaluates all 4 policy gates accurately', () => {
    const valid = '123456789012345678901234567890';
    const result = evaluatePolicyGates({
      rollbackPlan: valid,
      postDeployTestPlan: valid,
      assetStatus: 'FROZEN_FOR_REFACTOR',
      crType: 'NORMAL',
      isRefactorOnly: false,
      hasFreezeOverlap: true,
      createdBy: 'u1',
      viewerId: 'u1',
    });

    expect(result.allPassed).toBe(false);
    expect(result.passedCount).toBe(1);
    expect(result.gates.find((g) => g.key === 'ROLLBACK_PLAN')?.passed).toBe(
      true,
    );
    expect(result.gates.find((g) => g.key === 'ASSET_FROZEN')?.passed).toBe(
      false,
    );
    expect(result.gates.find((g) => g.key === 'FREEZE_WINDOW')?.passed).toBe(
      false,
    );
    expect(result.gates.find((g) => g.key === 'SOD')?.passed).toBe(false);
  });
});

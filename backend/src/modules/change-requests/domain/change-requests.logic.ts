import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type {
  AssetStatus,
  CrStatus,
  CrType,
} from '@/infrastructure/database/schema';

export const MIN_PLAN_LENGTH = 30;

export const ALLOWED_CR_TRANSITIONS: Record<CrStatus, readonly CrStatus[]> = {
  DRAFT: ['PENDING_APPROVAL', 'APPROVED'], // STANDARD may auto-approve on submit
  PENDING_APPROVAL: ['APPROVED', 'REJECTED'],
  APPROVED: ['IN_PROGRESS'],
  IN_PROGRESS: ['DEPLOYED', 'ROLLED_BACK'],
  DEPLOYED: ['CLOSED'],
  ROLLED_BACK: ['CLOSED'],
  CLOSED: [],
  REJECTED: [],
};

export interface PolicyGateItem {
  key: 'ROLLBACK_PLAN' | 'ASSET_FROZEN' | 'FREEZE_WINDOW' | 'SOD';
  passed: boolean;
  errorCode: string | null;
}

export interface PolicyGateEvaluation {
  allPassed: boolean;
  passedCount: number;
  totalCount: 4;
  gates: PolicyGateItem[];
}

export function assertValidCrTransition(from: CrStatus, to: CrStatus): void {
  const allowed = ALLOWED_CR_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    throw new DomainException({
      httpStatus: 409,
      code: ERROR_CODES.CR_INVALID_TRANSITION,
      params: { from, to },
    });
  }
}

export function hasValidPlans(
  rollbackPlan: string,
  postDeployTestPlan: string,
): boolean {
  return (
    rollbackPlan.trim().length >= MIN_PLAN_LENGTH &&
    postDeployTestPlan.trim().length >= MIN_PLAN_LENGTH
  );
}

export function assertPlansMeetMinLength(
  rollbackPlan: string,
  postDeployTestPlan: string,
): void {
  if (!hasValidPlans(rollbackPlan, postDeployTestPlan)) {
    throw new DomainException({
      httpStatus: 403,
      code: ERROR_CODES.CR_MISSING_ROLLBACK_PLAN,
      params: {
        minLength: MIN_PLAN_LENGTH,
        rollbackLength: rollbackPlan.trim().length,
        postDeployTestLength: postDeployTestPlan.trim().length,
      },
    });
  }
}

export function isBlockedByAssetFrozen(
  assetStatus: AssetStatus,
  crType: CrType,
  isRefactorOnly: boolean,
): boolean {
  if (assetStatus !== 'FROZEN_FOR_REFACTOR') {
    return false;
  }
  if (crType === 'EMERGENCY' || isRefactorOnly) {
    return false;
  }
  return true;
}

export function assertAssetNotFrozenForCr(
  assetStatus: AssetStatus,
  crType: CrType,
  isRefactorOnly: boolean,
  assetCode?: string,
): void {
  if (isBlockedByAssetFrozen(assetStatus, crType, isRefactorOnly)) {
    throw new DomainException({
      httpStatus: 409,
      code: ERROR_CODES.CR_BLOCKED_ASSET_FROZEN,
      params: {
        ...(assetCode ? { assetCode } : {}),
        assetStatus,
      },
    });
  }
}

export function isBlockedByFreezeWindow(
  crType: CrType,
  hasOverlap: boolean,
): boolean {
  if (crType === 'EMERGENCY') {
    return false;
  }
  return hasOverlap;
}

export function assertNoFreezeWindowOverlap(
  crType: CrType,
  hasOverlap: boolean,
  freezeWindowName?: string,
): void {
  if (isBlockedByFreezeWindow(crType, hasOverlap)) {
    throw new DomainException({
      httpStatus: 409,
      code: ERROR_CODES.CR_IN_FREEZE_WINDOW,
      params: {
        ...(freezeWindowName ? { freezeWindowName } : {}),
      },
    });
  }
}

export function assertCrApprovalSoD(createdBy: string, actorId: string): void {
  if (createdBy === actorId) {
    throw new DomainException({
      httpStatus: 403,
      code: ERROR_CODES.SOD_SELF_APPROVAL_FORBIDDEN,
      params: {
        createdBy,
        actorId,
      },
    });
  }
}

export function assertPirReportForClose(
  currentStatus: CrStatus,
  targetStatus: CrStatus,
  pirReportUrl: string | null | undefined,
): void {
  if (
    currentStatus === 'ROLLED_BACK' &&
    targetStatus === 'CLOSED' &&
    (!pirReportUrl || pirReportUrl.trim().length === 0)
  ) {
    throw new DomainException({
      httpStatus: 409,
      code: ERROR_CODES.CR_PIR_REPORT_REQUIRED,
    });
  }
}

export function evaluatePolicyGates(input: {
  rollbackPlan: string;
  postDeployTestPlan: string;
  assetStatus: AssetStatus;
  crType: CrType;
  isRefactorOnly: boolean;
  hasFreezeOverlap: boolean;
  createdBy: string;
  viewerId: string;
}): PolicyGateEvaluation {
  const plansPassed = hasValidPlans(
    input.rollbackPlan,
    input.postDeployTestPlan,
  );
  const assetPassed = !isBlockedByAssetFrozen(
    input.assetStatus,
    input.crType,
    input.isRefactorOnly,
  );
  const freezePassed = !isBlockedByFreezeWindow(
    input.crType,
    input.hasFreezeOverlap,
  );
  const sodPassed = input.createdBy !== input.viewerId;

  const gates: PolicyGateItem[] = [
    {
      key: 'ROLLBACK_PLAN',
      passed: plansPassed,
      errorCode: plansPassed ? null : ERROR_CODES.CR_MISSING_ROLLBACK_PLAN,
    },
    {
      key: 'ASSET_FROZEN',
      passed: assetPassed,
      errorCode: assetPassed ? null : ERROR_CODES.CR_BLOCKED_ASSET_FROZEN,
    },
    {
      key: 'FREEZE_WINDOW',
      passed: freezePassed,
      errorCode: freezePassed ? null : ERROR_CODES.CR_IN_FREEZE_WINDOW,
    },
    {
      key: 'SOD',
      passed: sodPassed,
      errorCode: sodPassed ? null : ERROR_CODES.SOD_SELF_APPROVAL_FORBIDDEN,
    },
  ];

  const passedCount = gates.filter((g) => g.passed).length;

  return {
    allPassed: passedCount === 4,
    passedCount,
    totalCount: 4,
    gates,
  };
}

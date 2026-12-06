import { HttpStatus } from '@nestjs/common';
import Decimal from 'decimal.js';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type { TechDebtStatus } from '@/infrastructure/database/schema';

export interface CompoundStepResult {
  previousHours: string;
  interestAdded: string;
  newTotalHours: string;
}

/**
 * Computes one week of compounding interest using decimal.js (ROUND_HALF_UP, 2 decimal places).
 */
export function calculateWeeklyCompound(
  currentHours: string,
  weeklyRate: string,
): CompoundStepResult {
  const prev = new Decimal(currentHours).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const rate = new Decimal(weeklyRate);
  const interest = prev.mul(rate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const next = prev.plus(interest).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  return {
    previousHours: prev.toFixed(2),
    interestAdded: interest.toFixed(2),
    newTotalHours: next.toFixed(2),
  };
}

/**
 * Projects compounding debt over N weeks using decimal.js (ROUND_HALF_UP, 2 decimal places).
 */
export function projectDebtOverWeeks(
  startHours: string,
  weeklyRate: string,
  weeks: number,
): Array<CompoundStepResult & { weekIndex: number }> {
  const steps: Array<CompoundStepResult & { weekIndex: number }> = [];
  let running = new Decimal(startHours)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    .toFixed(2);

  for (let week = 1; week <= weeks; week += 1) {
    const step = calculateWeeklyCompound(running, weeklyRate);
    steps.push({ weekIndex: week, ...step });
    running = step.newTotalHours;
  }

  return steps;
}

/**
 * Evaluates whether an asset has reached or exceeded its debt ceiling.
 */
export function shouldFreezeAsset(
  totalDebtHours: string,
  debtCeilingHours: string,
): boolean {
  return new Decimal(totalDebtHours).gte(new Decimal(debtCeilingHours));
}

const ALLOWED_DEBT_TRANSITIONS: Record<
  TechDebtStatus,
  readonly TechDebtStatus[]
> = {
  OPEN: ['PAYING_OFF', 'PAID', 'WAIVED'],
  PAYING_OFF: ['PAYING_OFF', 'PAID', 'WAIVED'],
  PAID: [],
  WAIVED: [],
};

export function assertValidDebtTransition(
  currentStatus: TechDebtStatus,
  targetStatus: TechDebtStatus,
): void {
  const allowed = ALLOWED_DEBT_TRANSITIONS[currentStatus];
  if (!allowed.includes(targetStatus)) {
    throw new DomainException({
      code: ERROR_CODES.DEBT_INVALID_TRANSITION,
      httpStatus: HttpStatus.CONFLICT,
      params: { currentStatus, targetStatus },
    });
  }
}

/**
 * Enforces Separation of Duties (SoD): the creator of a tech debt entry cannot approve its payoff.
 */
export function assertDebtPayoffSoD(createdBy: string, actorId: string): void {
  if (createdBy === actorId) {
    throw new DomainException({
      code: ERROR_CODES.SOD_SELF_APPROVAL_FORBIDDEN,
      httpStatus: HttpStatus.FORBIDDEN,
    });
  }
}

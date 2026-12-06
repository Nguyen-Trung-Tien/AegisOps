// Example: Pure Compounding Interest Calculation with decimal.js
import Decimal from 'decimal.js';

export function computeWeeklyInterest(
  accruedHoursStr: string,
  weeklyRateStr: string,
): { interestAdded: string; newTotalHours: string } {
  const accrued = new Decimal(accruedHoursStr);
  const rate = new Decimal(weeklyRateStr);

  const interest = accrued.mul(rate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const nextTotal = accrued.plus(interest).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  return {
    interestAdded: interest.toFixed(2),
    newTotalHours: nextTotal.toFixed(2),
  };
}

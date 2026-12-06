import { HttpStatus } from '@nestjs/common';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type { AssetCriticalityValue } from '../../assets/domain/asset.logic';

export type HandoverStatusValue =
  | 'INITIATED'
  | 'DRY_RUN_PENDING'
  | 'DRY_RUN_SUBMITTED'
  | 'SIGNED_OFF'
  | 'COMPLETED'
  | 'CANCELLED';

const ALLOWED_TRANSITIONS: Record<
  HandoverStatusValue,
  ReadonlyArray<HandoverStatusValue>
> = {
  INITIATED: ['DRY_RUN_PENDING', 'CANCELLED'],
  DRY_RUN_PENDING: ['DRY_RUN_SUBMITTED', 'CANCELLED'],
  DRY_RUN_SUBMITTED: ['SIGNED_OFF', 'CANCELLED'],
  SIGNED_OFF: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransitionHandover(
  from: HandoverStatusValue,
  to: HandoverStatusValue,
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertHandoverTransition(
  from: HandoverStatusValue,
  to: HandoverStatusValue,
): void {
  if (!canTransitionHandover(from, to)) {
    throw new DomainException({
      code: ERROR_CODES.HANDOVER_INVALID_TRANSITION,
      httpStatus: HttpStatus.CONFLICT,
      params: { from, to },
    });
  }
}

export interface SignOffGateInput {
  actorId: string;
  fromUserId: string;
  toUserId: string;
  receiverConfirmed: boolean;
  assetCriticality: AssetCriticalityValue;
  items: ReadonlyArray<{
    id: string;
    title: string;
    dryRunEvidenceUrl: string | null;
  }>;
}

export function assertSignOffGates(input: SignOffGateInput): void {
  if (input.actorId === input.fromUserId || input.actorId === input.toUserId) {
    throw new DomainException({
      code: ERROR_CODES.SOD_SELF_APPROVAL_FORBIDDEN,
      httpStatus: HttpStatus.FORBIDDEN,
    });
  }

  if (!input.receiverConfirmed) {
    throw new DomainException({
      code: ERROR_CODES.HANDOVER_RECEIVER_NOT_CONFIRMED,
      httpStatus: HttpStatus.CONFLICT,
    });
  }

  if (input.assetCriticality === 'CRITICAL') {
    const missingItems = input.items.filter(
      (item) => !item.dryRunEvidenceUrl || item.dryRunEvidenceUrl.trim() === '',
    );
    if (input.items.length === 0 || missingItems.length > 0) {
      throw new DomainException({
        code: ERROR_CODES.HANDOVER_DRY_RUN_EVIDENCE_REQUIRED,
        httpStatus: HttpStatus.CONFLICT,
        params: {
          missingCount: missingItems.length,
        },
      });
    }
  }
}

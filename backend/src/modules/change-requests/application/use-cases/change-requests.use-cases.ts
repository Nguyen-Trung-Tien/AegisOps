import { Inject, Injectable, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import { DOMAIN_EVENTS } from '@/modules/events/domain/workspace-events.types';
import {
  CHANGE_REQUESTS_REPOSITORY,
  type ApproveChangeRequestInput,
  type ChangeRequestRecord,
  type ChangeRequestsRepositoryPort,
  type CrAuditLogRecord,
  type CreateChangeRequestInput,
  type CreateFreezeWindowInput,
  type DeleteFreezeWindowInput,
  type FreezeWindowRecord,
  JIT_REVIEW_CHECK_PORT,
  type JitReviewCheckPort,
  type ListChangeRequestsFilter,
  type RejectChangeRequestInput,
  type SubmitChangeRequestInput,
  type TransitionChangeRequestInput,
  type UpdateFreezeWindowInput,
} from '../ports/change-requests.repository.port';

@Injectable()
export class ListChangeRequestsUseCase {
  constructor(
    @Inject(CHANGE_REQUESTS_REPOSITORY)
    private readonly repo: ChangeRequestsRepositoryPort,
  ) {}

  execute(
    workspaceId: string,
    viewerId: string,
    filter: ListChangeRequestsFilter,
  ): Promise<ChangeRequestRecord[]> {
    return this.repo.listChangeRequests(workspaceId, viewerId, filter);
  }
}

@Injectable()
export class GetChangeRequestUseCase {
  constructor(
    @Inject(CHANGE_REQUESTS_REPOSITORY)
    private readonly repo: ChangeRequestsRepositoryPort,
  ) {}

  async execute(
    workspaceId: string,
    crId: string,
    viewerId: string,
  ): Promise<ChangeRequestRecord> {
    const cr = await this.repo.getChangeRequestById(
      workspaceId,
      crId,
      viewerId,
    );
    if (!cr) {
      throw new DomainException({
        httpStatus: 404,
        code: ERROR_CODES.NOT_FOUND,
        params: { crId },
      });
    }
    return cr;
  }
}

@Injectable()
export class CreateChangeRequestUseCase {
  constructor(
    @Inject(CHANGE_REQUESTS_REPOSITORY)
    private readonly repo: ChangeRequestsRepositoryPort,
    @Optional()
    @Inject(JIT_REVIEW_CHECK_PORT)
    private readonly jitReviewCheck?: JitReviewCheckPort,
  ) {}

  async execute(input: CreateChangeRequestInput): Promise<ChangeRequestRecord> {
    if (input.scheduledEnd <= input.scheduledStart) {
      throw new DomainException({
        httpStatus: 400,
        code: ERROR_CODES.VALIDATION_ERROR,
        params: { field: 'scheduledEnd' },
      });
    }

    if (this.jitReviewCheck) {
      const overdue = await this.jitReviewCheck.hasOverdueBreakGlassReview(
        input.workspaceId,
        input.actorId,
      );
      if (overdue) {
        throw new DomainException({
          httpStatus: 403,
          code: ERROR_CODES.JIT_BREAK_GLASS_REVIEW_OVERDUE,
        });
      }
    }

    return this.repo.createChangeRequest(input);
  }
}

@Injectable()
export class SubmitChangeRequestUseCase {
  constructor(
    @Inject(CHANGE_REQUESTS_REPOSITORY)
    private readonly repo: ChangeRequestsRepositoryPort,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  async execute(input: SubmitChangeRequestInput): Promise<ChangeRequestRecord> {
    const cr = await this.repo.submitChangeRequest(input);
    if (this.eventEmitter && cr.status === 'APPROVED') {
      this.eventEmitter.emit(DOMAIN_EVENTS.CR_APPROVED, {
        workspaceId: cr.workspaceId,
        crId: cr.id,
        crCode: cr.code,
        assetId: cr.assetId,
        userId: cr.createdBy,
        scheduledStart: cr.scheduledStart,
        scheduledEnd: cr.scheduledEnd,
        actorId: input.actorId,
        requestId: input.requestId,
      });
    }
    return cr;
  }
}

@Injectable()
export class ApproveChangeRequestUseCase {
  constructor(
    @Inject(CHANGE_REQUESTS_REPOSITORY)
    private readonly repo: ChangeRequestsRepositoryPort,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  async execute(input: ApproveChangeRequestInput): Promise<ChangeRequestRecord> {
    const cr = await this.repo.approveChangeRequest(input);
    if (this.eventEmitter && cr.status === 'APPROVED') {
      this.eventEmitter.emit(DOMAIN_EVENTS.CR_APPROVED, {
        workspaceId: cr.workspaceId,
        crId: cr.id,
        crCode: cr.code,
        assetId: cr.assetId,
        userId: cr.createdBy,
        scheduledStart: cr.scheduledStart,
        scheduledEnd: cr.scheduledEnd,
        actorId: input.actorId,
        requestId: input.requestId,
      });
    }
    return cr;
  }
}

@Injectable()
export class RejectChangeRequestUseCase {
  constructor(
    @Inject(CHANGE_REQUESTS_REPOSITORY)
    private readonly repo: ChangeRequestsRepositoryPort,
  ) {}

  execute(input: RejectChangeRequestInput): Promise<ChangeRequestRecord> {
    return this.repo.rejectChangeRequest(input);
  }
}

@Injectable()
export class TransitionChangeRequestUseCase {
  constructor(
    @Inject(CHANGE_REQUESTS_REPOSITORY)
    private readonly repo: ChangeRequestsRepositoryPort,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  async execute(
    input: TransitionChangeRequestInput,
  ): Promise<ChangeRequestRecord> {
    const cr = await this.repo.transitionChangeRequest(input);
    if (
      this.eventEmitter &&
      (cr.status === 'DEPLOYED' || cr.status === 'ROLLED_BACK')
    ) {
      this.eventEmitter.emit(
        cr.status === 'DEPLOYED'
          ? DOMAIN_EVENTS.CR_DEPLOYED
          : DOMAIN_EVENTS.CR_ROLLED_BACK,
        {
          workspaceId: cr.workspaceId,
          crId: cr.id,
          status: cr.status,
          actorId: input.actorId,
          requestId: input.requestId,
        },
      );
    }
    return cr;
  }
}

@Injectable()
export class ListCrAuditLogsUseCase {
  constructor(
    @Inject(CHANGE_REQUESTS_REPOSITORY)
    private readonly repo: ChangeRequestsRepositoryPort,
  ) {}

  execute(workspaceId: string, crId: string): Promise<CrAuditLogRecord[]> {
    return this.repo.listCrAuditLogs(workspaceId, crId);
  }
}

@Injectable()
export class ListFreezeWindowsUseCase {
  constructor(
    @Inject(CHANGE_REQUESTS_REPOSITORY)
    private readonly repo: ChangeRequestsRepositoryPort,
  ) {}

  execute(workspaceId: string): Promise<FreezeWindowRecord[]> {
    return this.repo.listFreezeWindows(workspaceId);
  }
}

@Injectable()
export class CreateFreezeWindowUseCase {
  constructor(
    @Inject(CHANGE_REQUESTS_REPOSITORY)
    private readonly repo: ChangeRequestsRepositoryPort,
  ) {}

  execute(input: CreateFreezeWindowInput): Promise<FreezeWindowRecord> {
    if (input.endAt <= input.startAt) {
      throw new DomainException({
        httpStatus: 400,
        code: ERROR_CODES.FREEZE_WINDOW_INVALID_RANGE,
      });
    }
    return this.repo.createFreezeWindow(input);
  }
}

@Injectable()
export class UpdateFreezeWindowUseCase {
  constructor(
    @Inject(CHANGE_REQUESTS_REPOSITORY)
    private readonly repo: ChangeRequestsRepositoryPort,
  ) {}

  execute(input: UpdateFreezeWindowInput): Promise<FreezeWindowRecord> {
    if (input.startAt && input.endAt && input.endAt <= input.startAt) {
      throw new DomainException({
        httpStatus: 400,
        code: ERROR_CODES.FREEZE_WINDOW_INVALID_RANGE,
      });
    }
    return this.repo.updateFreezeWindow(input);
  }
}

@Injectable()
export class DeleteFreezeWindowUseCase {
  constructor(
    @Inject(CHANGE_REQUESTS_REPOSITORY)
    private readonly repo: ChangeRequestsRepositoryPort,
  ) {}

  execute(input: DeleteFreezeWindowInput): Promise<void> {
    return this.repo.deleteFreezeWindow(input);
  }
}

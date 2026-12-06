import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import {
  type ApprovePayoffInput,
  type CompoundWorkspaceResult,
  type CreateTechDebtInput,
  type DebtInterestLogRecord,
  type ListTechDebtsFilter,
  type SubmitPayoffPrInput,
  TECH_DEBT_REPOSITORY,
  type TechDebtRecord,
  type TechDebtRepositoryPort,
  type WaiveDebtInput,
} from '../ports/tech-debt.repository.port';

@Injectable()
export class ListTechDebtsUseCase {
  constructor(
    @Inject(TECH_DEBT_REPOSITORY)
    private readonly repo: TechDebtRepositoryPort,
  ) {}

  async execute(filter: ListTechDebtsFilter): Promise<{
    items: TechDebtRecord[];
    totalItems: number;
  }> {
    return this.repo.list(filter);
  }
}

@Injectable()
export class GetTechDebtInterestLogsUseCase {
  constructor(
    @Inject(TECH_DEBT_REPOSITORY)
    private readonly repo: TechDebtRepositoryPort,
  ) {}

  async execute(
    workspaceId: string,
    debtId: string,
  ): Promise<DebtInterestLogRecord[]> {
    const entry = await this.repo.findById(workspaceId, debtId);
    if (!entry) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
      });
    }
    return this.repo.listInterestLogs(workspaceId, debtId);
  }
}

@Injectable()
export class CreateTechDebtUseCase {
  constructor(
    @Inject(TECH_DEBT_REPOSITORY)
    private readonly repo: TechDebtRepositoryPort,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async execute(input: CreateTechDebtInput): Promise<TechDebtRecord> {
    const result = await this.repo.createAndEvaluateCeiling(input);

    if (result.assetFrozenEvent) {
      this.eventEmitter.emit('asset.frozen', result.assetFrozenEvent);
    }

    return result.entry;
  }
}

@Injectable()
export class SubmitPayoffPrUseCase {
  constructor(
    @Inject(TECH_DEBT_REPOSITORY)
    private readonly repo: TechDebtRepositoryPort,
  ) {}

  async execute(input: SubmitPayoffPrInput): Promise<TechDebtRecord> {
    return this.repo.submitPayoffPr(input);
  }
}

@Injectable()
export class ApprovePayoffUseCase {
  constructor(
    @Inject(TECH_DEBT_REPOSITORY)
    private readonly repo: TechDebtRepositoryPort,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async execute(input: ApprovePayoffInput): Promise<TechDebtRecord> {
    const result = await this.repo.approvePayoffAndEvaluateCeiling(input);

    if (result.assetUnfrozenEvent) {
      this.eventEmitter.emit('asset.unfrozen', result.assetUnfrozenEvent);
    }

    return result.entry;
  }
}

@Injectable()
export class WaiveTechDebtUseCase {
  constructor(
    @Inject(TECH_DEBT_REPOSITORY)
    private readonly repo: TechDebtRepositoryPort,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async execute(input: WaiveDebtInput): Promise<TechDebtRecord> {
    const result = await this.repo.waiveAndEvaluateCeiling(input);

    if (result.assetUnfrozenEvent) {
      this.eventEmitter.emit('asset.unfrozen', result.assetUnfrozenEvent);
    }

    return result.entry;
  }
}

@Injectable()
export class CompoundWorkspaceInterestUseCase {
  constructor(
    @Inject(TECH_DEBT_REPOSITORY)
    private readonly repo: TechDebtRepositoryPort,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async execute(params: {
    workspaceId: string;
    weekIndex?: number;
    requestId?: string;
  }): Promise<CompoundWorkspaceResult> {
    const result = await this.repo.compoundWorkspaceInterest(params);

    for (const frozen of result.frozenAssets) {
      this.eventEmitter.emit('asset.frozen', frozen);
    }

    return result;
  }
}

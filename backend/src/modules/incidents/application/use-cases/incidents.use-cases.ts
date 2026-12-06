import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type {
  PirSourceType,
  PirStatus,
} from '@/infrastructure/database/schema';
import {
  INCIDENTS_REPOSITORY_PORT,
  type IncidentsRepositoryPort,
} from '../ports/incidents.repository.port';

@Injectable()
export class IncidentsUseCases {
  constructor(
    @Inject(INCIDENTS_REPOSITORY_PORT)
    private readonly repo: IncidentsRepositoryPort,
  ) {}

  list(workspaceId: string, status?: PirStatus) {
    return this.repo.list(workspaceId, status);
  }

  async getById(workspaceId: string, pirId: string) {
    const pir = await this.repo.findById(workspaceId, pirId);
    if (!pir) {
      throw new DomainException({
        httpStatus: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        params: { pirId },
      });
    }
    return pir;
  }

  create(input: {
    workspaceId: string;
    title: string;
    sourceType: PirSourceType;
    sourceId: string;
    assetId: string | null;
    rootCause: string;
    impactSummary: string;
    actionItems: Array<{ title: string; ownerId?: string | null }>;
    actorId: string;
    requestId: string;
  }) {
    return this.repo.create(input);
  }

  async update(input: {
    workspaceId: string;
    pirId: string;
    status?: PirStatus;
    rootCause?: string;
    impactSummary?: string;
    newActionItems?: Array<{ title: string; ownerId?: string | null }>;
    actorId: string;
    requestId: string;
  }) {
    const updated = await this.repo.update(input);
    if (!updated) {
      throw new DomainException({
        httpStatus: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        params: { pirId: input.pirId },
      });
    }
    return updated;
  }

  async convertToDebt(input: {
    workspaceId: string;
    pirId: string;
    itemId: string;
    assetId: string;
    title: string;
    description: string;
    prUrl: string;
    principalHours: string;
    interestRateWeekly: string;
    actorId: string;
    requestId: string;
  }) {
    const result = await this.repo.convertActionItemToDebt(input);
    if (!result) {
      throw new DomainException({
        httpStatus: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        params: { pirId: input.pirId, itemId: input.itemId },
      });
    }
    return result;
  }
}

import { Inject, Injectable } from '@nestjs/common';
import type { DashboardSummary } from '../../domain/dashboard.types';
import {
  DASHBOARD_REPOSITORY,
  type DashboardRepositoryPort,
} from '../ports/dashboard.repository.port';

@Injectable()
export class GetDashboardSummaryUseCase {
  constructor(
    @Inject(DASHBOARD_REPOSITORY)
    private readonly repo: DashboardRepositoryPort,
  ) {}

  execute(workspaceId: string): Promise<DashboardSummary> {
    return this.repo.getSummary(workspaceId);
  }
}

import type { DashboardSummary } from '../../domain/dashboard.types';

export const DASHBOARD_REPOSITORY = Symbol('DASHBOARD_REPOSITORY');

export interface DashboardRepositoryPort {
  getSummary(workspaceId: string): Promise<DashboardSummary>;
}

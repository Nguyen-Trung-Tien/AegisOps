import { describe, expect, it, vi } from 'vitest';
import type { DashboardRepositoryPort } from '../ports/dashboard.repository.port';
import { GetDashboardSummaryUseCase } from './get-dashboard-summary.use-case';

describe('GetDashboardSummaryUseCase', () => {
  it('delegates summary aggregation to repository scoped by workspaceId', async () => {
    const mockSummary = {
      totalDebtHours: '42.50',
      frozenAssetsCount: 1,
      spofAssetsCount: 2,
      pendingCrsCount: 3,
      activeJitGrantsCount: 4,
      activeBreakGlassCount: 1,
      pendingCrs: [],
      spofAlerts: [],
    };
    const repo: DashboardRepositoryPort = {
      getSummary: vi.fn().mockResolvedValue(mockSummary),
    };

    const useCase = new GetDashboardSummaryUseCase(repo);
    const result = await useCase.execute('ws-123');

    expect(repo.getSummary).toHaveBeenCalledWith('ws-123');
    expect(result).toEqual(mockSummary);
  });
});

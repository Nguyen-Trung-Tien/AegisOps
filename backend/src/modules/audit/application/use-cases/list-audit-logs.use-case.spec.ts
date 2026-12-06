import { describe, expect, it, vi } from 'vitest';
import type { AuditRepositoryPort } from '../ports/audit.repository.port';
import { ListAuditLogsUseCase } from './list-audit-logs.use-case';

describe('ListAuditLogsUseCase', () => {
  it('forwards filters and pagination to repository', async () => {
    const mockPage = {
      items: [],
      pagination: { page: 2, limit: 10, totalItems: 0, totalPages: 1 },
    };
    const repo: AuditRepositoryPort = {
      list: vi.fn().mockResolvedValue(mockPage),
    };

    const useCase = new ListAuditLogsUseCase(repo);
    const filter = {
      workspaceId: 'ws-123',
      actorId: 'actor-1',
      action: 'CR_APPROVED',
      entityType: 'CHANGE_REQUEST',
      from: new Date('2026-12-01T00:00:00Z'),
      to: new Date('2026-12-06T23:59:59Z'),
      page: 2,
      limit: 10,
    };
    const result = await useCase.execute(filter);

    expect(repo.list).toHaveBeenCalledWith(filter);
    expect(result).toEqual(mockPage);
  });
});

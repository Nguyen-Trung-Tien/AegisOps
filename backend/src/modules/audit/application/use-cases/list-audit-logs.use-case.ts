import { Inject, Injectable } from '@nestjs/common';
import type {
  AuditLogFilter,
  PaginatedAuditLogs,
} from '../../domain/audit.types';
import {
  AUDIT_REPOSITORY,
  type AuditRepositoryPort,
} from '../ports/audit.repository.port';

@Injectable()
export class ListAuditLogsUseCase {
  constructor(
    @Inject(AUDIT_REPOSITORY)
    private readonly repo: AuditRepositoryPort,
  ) {}

  execute(filter: AuditLogFilter): Promise<PaginatedAuditLogs> {
    return this.repo.list(filter);
  }
}

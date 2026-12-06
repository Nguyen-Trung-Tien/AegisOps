import type {
  AuditLogFilter,
  PaginatedAuditLogs,
} from '../../domain/audit.types';

export const AUDIT_REPOSITORY = Symbol('AUDIT_REPOSITORY');

export interface AuditRepositoryPort {
  list(filter: AuditLogFilter): Promise<PaginatedAuditLogs>;
}

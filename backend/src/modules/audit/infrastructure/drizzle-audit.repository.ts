import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, lte, type SQL } from 'drizzle-orm';
import { DRIZZLE_DB, type DrizzleDb } from '@/infrastructure/database/database.module';
import { auditLogs, users } from '@/infrastructure/database/schema';
import type { AuditRepositoryPort } from '../application/ports/audit.repository.port';
import type {
  AuditLogFilter,
  AuditLogRecord,
  PaginatedAuditLogs,
} from '../domain/audit.types';

@Injectable()
export class DrizzleAuditRepository implements AuditRepositoryPort {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async list(filter: AuditLogFilter): Promise<PaginatedAuditLogs> {
    const conditions: SQL[] = [eq(auditLogs.workspaceId, filter.workspaceId)];

    if (filter.actorId) {
      conditions.push(eq(auditLogs.actorId, filter.actorId));
    }
    if (filter.action) {
      conditions.push(eq(auditLogs.action, filter.action));
    }
    if (filter.entityType) {
      conditions.push(eq(auditLogs.entityType, filter.entityType));
    }
    if (filter.from) {
      conditions.push(gte(auditLogs.createdAt, filter.from));
    }
    if (filter.to) {
      conditions.push(lte(auditLogs.createdAt, filter.to));
    }

    const whereClause = and(...conditions);
    const offset = (filter.page - 1) * filter.limit;

    const [totalRows, rows] = await Promise.all([
      this.db
        .select({ total: count() })
        .from(auditLogs)
        .where(whereClause),
      this.db
        .select({
          id: auditLogs.id,
          workspaceId: auditLogs.workspaceId,
          actorId: auditLogs.actorId,
          actorName: users.fullName,
          actorEmail: users.email,
          entityType: auditLogs.entityType,
          entityId: auditLogs.entityId,
          action: auditLogs.action,
          beforeState: auditLogs.beforeState,
          afterState: auditLogs.afterState,
          requestId: auditLogs.requestId,
          ipAddress: auditLogs.ipAddress,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .leftJoin(users, eq(auditLogs.actorId, users.id))
        .where(whereClause)
        .orderBy(desc(auditLogs.createdAt))
        .limit(filter.limit)
        .offset(offset),
    ]);

    const totalItems = Number(totalRows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(totalItems / filter.limit));

    const items: AuditLogRecord[] = rows.map((row) => ({
      ...row,
    }));

    return {
      items,
      pagination: {
        page: filter.page,
        limit: filter.limit,
        totalItems,
        totalPages,
      },
    };
  }
}

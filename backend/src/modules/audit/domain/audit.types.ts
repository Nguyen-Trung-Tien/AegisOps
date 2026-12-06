export interface AuditLogFilter {
  workspaceId: string;
  actorId?: string;
  action?: string;
  entityType?: string;
  from?: Date;
  to?: Date;
  page: number;
  limit: number;
}

export interface AuditLogRecord {
  id: string;
  workspaceId: string;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  entityType: string;
  entityId: string;
  action: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  requestId: string | null;
  ipAddress: string | null;
  createdAt: Date;
}

export interface PaginatedAuditLogs {
  items: AuditLogRecord[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

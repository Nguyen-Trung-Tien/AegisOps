import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const listAuditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  actorId: z.string().uuid().optional(),
  action: z.string().trim().min(1).max(64).optional(),
  entityType: z.string().trim().min(1).max(48).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

export class ListAuditLogsQueryDto extends createZodDto(
  listAuditLogsQuerySchema,
) {}

export const auditLogItemSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  actorId: z.string().uuid().nullable(),
  actorName: z.string().nullable(),
  actorEmail: z.string().nullable(),
  entityType: z.string(),
  entityId: z.string().uuid(),
  action: z.string(),
  beforeState: z.record(z.unknown()).nullable(),
  afterState: z.record(z.unknown()).nullable(),
  requestId: z.string().nullable(),
  ipAddress: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export const auditLogsPaginationSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  totalItems: z.number().int(),
  totalPages: z.number().int(),
});

export const auditLogsListResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    items: z.array(auditLogItemSchema),
    pagination: auditLogsPaginationSchema,
  }),
});

export class AuditLogsListResponseDto extends createZodDto(
  auditLogsListResponseSchema,
) {}

import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  ASSET_STATUSES,
  CR_STATUSES,
  CR_TYPES,
} from '@/infrastructure/database/schema';

export const listChangeRequestsQuerySchema = z.object({
  status: z.enum(CR_STATUSES).optional(),
  type: z.enum(CR_TYPES).optional(),
  assetId: z.string().uuid().optional(),
  search: z.string().trim().max(100).optional(),
});

export class ListChangeRequestsQueryDto extends createZodDto(
  listChangeRequestsQuerySchema,
) {}

export const createChangeRequestSchema = z.object({
  assetId: z.string().uuid(),
  type: z.enum(CR_TYPES),
  isRefactorOnly: z.boolean().default(false),
  title: z.string().trim().min(3).max(200),
  prUrl: z.string().trim().url().max(1000),
  rollbackPlan: z.string().trim().max(4000),
  postDeployTestPlan: z.string().trim().max(4000),
  scheduledStart: z.coerce.date(),
  scheduledEnd: z.coerce.date(),
});

export class CreateChangeRequestDto extends createZodDto(
  createChangeRequestSchema,
) {}

export const crVersionBodySchema = z.object({
  version: z.number().int().min(1),
});

export class CrVersionBodyDto extends createZodDto(crVersionBodySchema) {}

export const transitionChangeRequestSchema = z.object({
  targetStatus: z.enum(['IN_PROGRESS', 'DEPLOYED', 'ROLLED_BACK', 'CLOSED']),
  version: z.number().int().min(1),
  pirReportUrl: z.string().trim().url().max(1000).optional(),
});

export class TransitionChangeRequestDto extends createZodDto(
  transitionChangeRequestSchema,
) {}

export const createFreezeWindowSchema = z.object({
  name: z.string().trim().min(2).max(120),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  isActive: z.boolean().default(true),
});

export class CreateFreezeWindowDto extends createZodDto(
  createFreezeWindowSchema,
) {}

export const updateFreezeWindowSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  startAt: z.coerce.date().optional(),
  endAt: z.coerce.date().optional(),
  isActive: z.boolean().optional(),
});

export class UpdateFreezeWindowDto extends createZodDto(
  updateFreezeWindowSchema,
) {}

export const policyGateItemSchema = z.object({
  key: z.enum(['ROLLBACK_PLAN', 'ASSET_FROZEN', 'FREEZE_WINDOW', 'SOD']),
  passed: z.boolean(),
  errorCode: z.string().nullable(),
});

export const policyGateEvaluationSchema = z.object({
  allPassed: z.boolean(),
  passedCount: z.number().int(),
  totalCount: z.literal(4),
  gates: z.array(policyGateItemSchema),
});

export const changeRequestItemSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  assetId: z.string().uuid(),
  assetCode: z.string(),
  assetName: z.string(),
  assetStatus: z.enum(ASSET_STATUSES),
  code: z.string(),
  type: z.enum(CR_TYPES),
  isRefactorOnly: z.boolean(),
  title: z.string(),
  prUrl: z.string(),
  rollbackPlan: z.string(),
  postDeployTestPlan: z.string(),
  scheduledStart: z.string().datetime(),
  scheduledEnd: z.string().datetime(),
  status: z.enum(CR_STATUSES),
  createdBy: z.string().uuid(),
  approvedBy: z.string().uuid().nullable(),
  pirReportUrl: z.string().nullable(),
  version: z.number().int(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  gateEvaluation: policyGateEvaluationSchema,
});

export class ChangeRequestItemDto extends createZodDto(
  changeRequestItemSchema,
) {}

export class ChangeRequestListResponseDto extends createZodDto(
  z.object({
    success: z.literal(true),
    data: z.array(changeRequestItemSchema),
  }),
) {}

export class ChangeRequestSingleResponseDto extends createZodDto(
  z.object({
    success: z.literal(true),
    data: changeRequestItemSchema,
  }),
) {}

export const crAuditLogItemSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  actorId: z.string().uuid().nullable(),
  entityType: z.string(),
  entityId: z.string().uuid(),
  action: z.string(),
  beforeState: z.record(z.unknown()).nullable(),
  afterState: z.record(z.unknown()).nullable(),
  requestId: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export class CrAuditLogListResponseDto extends createZodDto(
  z.object({
    success: z.literal(true),
    data: z.array(crAuditLogItemSchema),
  }),
) {}

export const freezeWindowItemSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  name: z.string(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  isActive: z.boolean(),
  createdBy: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export class FreezeWindowListResponseDto extends createZodDto(
  z.object({
    success: z.literal(true),
    data: z.array(freezeWindowItemSchema),
  }),
) {}

export class FreezeWindowSingleResponseDto extends createZodDto(
  z.object({
    success: z.literal(true),
    data: freezeWindowItemSchema,
  }),
) {}

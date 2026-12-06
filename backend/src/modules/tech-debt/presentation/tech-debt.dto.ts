import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  ASSET_STATUSES,
  TECH_DEBT_STATUSES,
} from '@/infrastructure/database/schema';

export const listTechDebtsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  assetId: z.string().uuid().optional(),
  status: z.enum(TECH_DEBT_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
});

export class ListTechDebtsQueryDto extends createZodDto(
  listTechDebtsQuerySchema,
) {}

export const createTechDebtSchema = z.object({
  assetId: z.string().uuid(),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(3).max(4000),
  prUrl: z.string().trim().url().max(1000),
  principalHours: z.coerce
    .number()
    .positive()
    .max(100000)
    .transform((v) => v.toFixed(2)),
  weeklyInterestRate: z.coerce
    .number()
    .min(0)
    .max(1)
    .transform((v) => v.toFixed(4)),
});

export class CreateTechDebtDto extends createZodDto(createTechDebtSchema) {}

export const submitPayoffPrSchema = z.object({
  refactorPrUrl: z.string().trim().url().max(1000),
  version: z.number().int().min(1),
});

export class SubmitPayoffPrDto extends createZodDto(submitPayoffPrSchema) {}

export const approvePayoffSchema = z.object({
  refactorPrUrl: z.string().trim().url().max(1000).optional(),
  version: z.number().int().min(1),
});

export class ApprovePayoffDto extends createZodDto(approvePayoffSchema) {}

export const waiveTechDebtSchema = z.object({
  reason: z.string().trim().min(3).max(1000).optional(),
  version: z.number().int().min(1),
});

export class WaiveTechDebtDto extends createZodDto(waiveTechDebtSchema) {}

export const runCompoundingSchema = z.object({
  weekIndex: z.number().int().min(1).optional(),
});

export class RunCompoundingDto extends createZodDto(runCompoundingSchema) {}

export const techDebtItemSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  assetId: z.string().uuid(),
  assetCode: z.string(),
  assetName: z.string(),
  assetStatus: z.enum(ASSET_STATUSES),
  assetDebtCeilingHours: z.string(),
  title: z.string(),
  description: z.string(),
  prUrl: z.string(),
  principalHours: z.string(),
  weeklyInterestRate: z.string(),
  accruedHours: z.string(),
  status: z.enum(TECH_DEBT_STATUSES),
  createdBy: z.string().uuid(),
  createdByName: z.string(),
  approvedPayoffBy: z.string().uuid().nullable(),
  refactorPrUrl: z.string().nullable(),
  version: z.number().int(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const techDebtItemResponseSchema = z.object({
  success: z.boolean(),
  data: techDebtItemSchema,
});

export class TechDebtItemResponseDto extends createZodDto(
  techDebtItemResponseSchema,
) {}

export const techDebtListResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    items: z.array(techDebtItemSchema),
    page: z.number().int(),
    limit: z.number().int(),
    totalItems: z.number().int(),
    totalPages: z.number().int(),
  }),
});

export class TechDebtListResponseDto extends createZodDto(
  techDebtListResponseSchema,
) {}

export const debtInterestLogSchema = z.object({
  id: z.string().uuid(),
  debtEntryId: z.string().uuid(),
  weekIndex: z.number().int(),
  previousHours: z.string(),
  interestAdded: z.string(),
  newTotalHours: z.string(),
  calculatedAt: z.string().datetime(),
});

export const debtInterestLogsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(debtInterestLogSchema),
});

export class DebtInterestLogsResponseDto extends createZodDto(
  debtInterestLogsResponseSchema,
) {}

export const runCompoundingResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    workspaceId: z.string().uuid(),
    entriesCompounded: z.number().int(),
    frozenAssets: z.array(
      z.object({
        workspaceId: z.string().uuid(),
        assetId: z.string().uuid(),
        assetCode: z.string(),
        currentDebtHours: z.string(),
        debtCeilingHours: z.string(),
      }),
    ),
  }),
});

export class RunCompoundingResponseDto extends createZodDto(
  runCompoundingResponseSchema,
) {}

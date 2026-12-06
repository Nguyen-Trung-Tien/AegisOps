import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  PIR_ACTION_ITEM_STATUSES,
  PIR_SOURCE_TYPES,
  PIR_STATUSES,
} from '@/infrastructure/database/schema';

export class ListIncidentsQueryDto extends createZodDto(
  z.object({
    status: z.enum(PIR_STATUSES).optional(),
  }),
) {}

export const PirActionItemSchema = z.object({
  id: z.string().uuid(),
  pirId: z.string().uuid(),
  workspaceId: z.string().uuid(),
  title: z.string(),
  ownerId: z.string().uuid().nullable(),
  ownerName: z.string().nullable(),
  status: z.enum(PIR_ACTION_ITEM_STATUSES),
  linkedDebtId: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
});

export const PirItemSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  sourceType: z.enum(PIR_SOURCE_TYPES),
  sourceId: z.string().uuid(),
  assetId: z.string().uuid().nullable(),
  assetCode: z.string().nullable(),
  status: z.enum(PIR_STATUSES),
  rootCause: z.string(),
  impactSummary: z.string(),
  createdBy: z.string().uuid(),
  resolvedBy: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
  resolvedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
  actionItems: z.array(PirActionItemSchema),
});

export class PirItemResponseDto extends createZodDto(PirItemSchema) {}
export class PirListResponseDto extends createZodDto(z.array(PirItemSchema)) {}

export class CreatePirDto extends createZodDto(
  z.object({
    title: z.string().min(5).max(200),
    sourceType: z.enum(PIR_SOURCE_TYPES),
    sourceId: z.string().uuid(),
    assetId: z.string().uuid().nullable().optional(),
    rootCause: z.string().default(''),
    impactSummary: z.string().default(''),
    actionItems: z
      .array(
        z.object({
          title: z.string().min(3).max(200),
          ownerId: z.string().uuid().nullable().optional(),
        }),
      )
      .default([]),
  }),
) {}

export class UpdatePirDto extends createZodDto(
  z.object({
    status: z.enum(PIR_STATUSES).optional(),
    rootCause: z.string().optional(),
    impactSummary: z.string().optional(),
    newActionItems: z
      .array(
        z.object({
          title: z.string().min(3).max(200),
          ownerId: z.string().uuid().nullable().optional(),
        }),
      )
      .optional(),
  }),
) {}

export class ConvertPirActionToDebtDto extends createZodDto(
  z.object({
    assetId: z.string().uuid(),
    title: z.string().min(3).max(200),
    description: z.string().min(3),
    prUrl: z.string().url(),
    principalHours: z.string().regex(/^\d+(\.\d{1,2})?$/),
    interestRateWeekly: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.1000'),
  }),
) {}

export class ConvertPirActionToDebtResponseDto extends createZodDto(
  z.object({
    pir: PirItemSchema,
    debtId: z.string().uuid(),
  }),
) {}

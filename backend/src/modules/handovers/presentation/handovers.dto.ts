import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  ASSET_CRITICALITIES,
  HANDOVER_STATUSES,
} from '@/infrastructure/database/schema';

export const HandoverItemSchema = z.object({
  id: z.string().uuid(),
  checklistId: z.string().uuid(),
  title: z.string(),
  dryRunEvidenceUrl: z.string().nullable(),
  verifiedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});

export const HandoverSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  assetId: z.string().uuid(),
  assetCode: z.string(),
  assetName: z.string(),
  assetCriticality: z.enum(ASSET_CRITICALITIES),
  fromUserId: z.string().uuid(),
  fromUserName: z.string().nullable(),
  toUserId: z.string().uuid(),
  toUserName: z.string().nullable(),
  status: z.enum(HANDOVER_STATUSES),
  receiverConfirmed: z.boolean(),
  signedOffBy: z.string().uuid().nullable(),
  completedAt: z.string().datetime().nullable(),
  version: z.number().int(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  items: z.array(HandoverItemSchema),
});

export class HandoverResponseDto extends createZodDto(HandoverSchema) {}
export class HandoverListResponseDto extends createZodDto(
  z.array(HandoverSchema),
) {}

export const CreateHandoverSchema = z.object({
  assetId: z.string().uuid(),
  toUserId: z.string().uuid(),
  items: z.array(z.string().min(2).max(200)).max(20).optional(),
});

export class CreateHandoverDto extends createZodDto(CreateHandoverSchema) {}

export const AttachHandoverEvidenceSchema = z.object({
  objectKey: z.string().min(1).max(500),
  publicUrl: z.string().url(),
});

export class AttachHandoverEvidenceDto extends createZodDto(
  AttachHandoverEvidenceSchema,
) {}

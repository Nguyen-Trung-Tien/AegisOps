import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  GRANT_SCOPES,
  GRANT_STATUSES,
  GRANT_TYPES,
} from '@/infrastructure/database/schema';

export const ListJitGrantsQuerySchema = z.object({
  status: z.enum(GRANT_STATUSES).optional(),
  grantType: z.enum(GRANT_TYPES).optional(),
  pendingReview: z
    .string()
    .transform((v) => v === 'true')
    .or(z.boolean())
    .optional(),
});

export class ListJitGrantsQueryDto extends createZodDto(
  ListJitGrantsQuerySchema,
) {}

export const BreakGlassRequestSchema = z.object({
  assetId: z.string().uuid(),
  breakGlassReason: z.string().trim().min(20).max(2000),
  totpCode: z.string().regex(/^\d{6}$/, 'TOTP code must be 6 digits'),
});

export class BreakGlassRequestDto extends createZodDto(
  BreakGlassRequestSchema,
) {}

export const JitGrantItemSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  userId: z.string().uuid(),
  userEmail: z.string().email(),
  userFullName: z.string(),
  assetId: z.string().uuid(),
  assetCode: z.string(),
  assetName: z.string(),
  crId: z.string().uuid().nullable(),
  crCode: z.string().nullable(),
  grantType: z.enum(GRANT_TYPES),
  scope: z.enum(GRANT_SCOPES),
  status: z.enum(GRANT_STATUSES),
  startsAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  revokedAt: z.string().datetime().nullable(),
  revokedBy: z.string().uuid().nullable(),
  breakGlassReason: z.string().nullable(),
  postHocReviewDueAt: z.string().datetime().nullable(),
  postHocReviewedBy: z.string().uuid().nullable(),
  version: z.number().int(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export class JitGrantSingleResponseDto extends createZodDto(
  JitGrantItemSchema,
) {}

export const JitGrantListResponseSchema = z.array(JitGrantItemSchema);

export class JitGrantListResponseDto extends createZodDto(
  JitGrantListResponseSchema,
) {}

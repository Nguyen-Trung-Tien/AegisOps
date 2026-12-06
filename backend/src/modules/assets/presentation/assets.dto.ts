import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  ASSET_CRITICALITIES,
  ASSET_STATUSES,
  ASSET_TYPES,
  DEPENDENCY_TYPES,
} from '@/infrastructure/database/schema';

export const ListAssetsQuerySchema = z.object({
  search: z.string().max(120).optional(),
  status: z.enum(ASSET_STATUSES).optional(),
  criticality: z.enum(ASSET_CRITICALITIES).optional(),
  spofOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export class ListAssetsQueryDto extends createZodDto(ListAssetsQuerySchema) {}

export const AssetItemSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  type: z.enum(ASSET_TYPES),
  criticality: z.enum(ASSET_CRITICALITIES),
  status: z.enum(ASSET_STATUSES),
  debtCeilingHours: z.string(),
  currentDebtHours: z.string(),
  debtRatioPercent: z.string(),
  primaryOwnerId: z.string().uuid(),
  primaryOwnerName: z.string().nullable(),
  backupOwnerId: z.string().uuid().nullable(),
  backupOwnerName: z.string().nullable(),
  lastBackupVerifiedAt: z.string().datetime().nullable(),
  isSpof: z.boolean(),
  version: z.number().int(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export class AssetItemResponseDto extends createZodDto(AssetItemSchema) {}

export const AssetListResponseSchema = z.object({
  items: z.array(AssetItemSchema),
  totalItems: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
});

export class AssetListResponseDto extends createZodDto(
  AssetListResponseSchema,
) {}

export const CreateAssetSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().min(2).max(160),
  type: z.enum(ASSET_TYPES),
  criticality: z.enum(ASSET_CRITICALITIES),
  debtCeilingHours: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .refine((v) => Number.parseFloat(v) > 0, 'Must be > 0'),
  primaryOwnerId: z.string().uuid(),
  backupOwnerId: z.string().uuid().nullable().optional(),
  lastBackupVerifiedAt: z.string().datetime().nullable().optional(),
});

export class CreateAssetDto extends createZodDto(CreateAssetSchema) {}

export const UpdateAssetSchema = z.object({
  version: z.number().int().min(1),
  name: z.string().min(2).max(160).optional(),
  type: z.enum(ASSET_TYPES).optional(),
  criticality: z.enum(ASSET_CRITICALITIES).optional(),
  debtCeilingHours: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .refine((v) => Number.parseFloat(v) > 0, 'Must be > 0')
    .optional(),
  primaryOwnerId: z.string().uuid().optional(),
  backupOwnerId: z.string().uuid().nullable().optional(),
  lastBackupVerifiedAt: z.string().datetime().nullable().optional(),
});

export class UpdateAssetDto extends createZodDto(UpdateAssetSchema) {}

export const AssetDependencySchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  sourceAssetId: z.string().uuid(),
  targetAssetId: z.string().uuid(),
  dependencyType: z.enum(DEPENDENCY_TYPES),
  createdAt: z.string().datetime(),
});

export class AssetDependencyResponseDto extends createZodDto(
  AssetDependencySchema,
) {}

export const AssetGraphResponseSchema = z.object({
  nodes: z.array(AssetItemSchema),
  edges: z.array(AssetDependencySchema),
});

export class AssetGraphResponseDto extends createZodDto(
  AssetGraphResponseSchema,
) {}

export const CreateDependencySchema = z.object({
  sourceAssetId: z.string().uuid(),
  targetAssetId: z.string().uuid(),
  dependencyType: z.enum(DEPENDENCY_TYPES),
});

export class CreateDependencyDto extends createZodDto(CreateDependencySchema) {}

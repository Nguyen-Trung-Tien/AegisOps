import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const pendingCrSummarySchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  type: z.string(),
  isRefactorOnly: z.boolean(),
  status: z.string(),
  assetId: z.string().uuid(),
  assetCode: z.string(),
  assetStatus: z.string(),
  scheduledStart: z.string().datetime(),
  scheduledEnd: z.string().datetime(),
  createdBy: z.string().uuid(),
  createdByName: z.string(),
  createdAt: z.string().datetime(),
});

export const spofAlertSummarySchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  criticality: z.string(),
  status: z.string(),
  currentDebtHours: z.string(),
  debtCeilingHours: z.string(),
  primaryOwnerId: z.string().uuid(),
  primaryOwnerName: z.string(),
  backupOwnerId: z.string().uuid().nullable(),
  lastBackupVerifiedAt: z.string().datetime().nullable(),
});

export const dashboardSummarySchema = z.object({
  totalDebtHours: z.string(),
  frozenAssetsCount: z.number().int(),
  spofAssetsCount: z.number().int(),
  pendingCrsCount: z.number().int(),
  activeJitGrantsCount: z.number().int(),
  activeBreakGlassCount: z.number().int(),
  pendingCrs: z.array(pendingCrSummarySchema),
  spofAlerts: z.array(spofAlertSummarySchema),
});

export const dashboardSummaryResponseSchema = z.object({
  success: z.boolean(),
  data: dashboardSummarySchema,
});

export class DashboardSummaryResponseDto extends createZodDto(
  dashboardSummaryResponseSchema,
) {}

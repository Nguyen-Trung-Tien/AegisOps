import { Body, Controller, Inject, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  CurrentWorkspace,
  RequireRoles,
  type WorkspaceContext,
} from '@/common/decorators/auth.decorators';
import { RolesGuard } from '@/common/guards/roles.guard';
import { WorkspaceScopeGuard } from '@/common/guards/workspace-scope.guard';
import {
  STORAGE_PORT,
  type StoragePort,
} from '../application/ports/storage.port';

export const PresignUploadRequestSchema = z.object({
  handoverId: z.string().uuid(),
  fileName: z.string().min(1).max(200),
  contentType: z
    .string()
    .min(1)
    .max(120)
    .default('application/octet-stream'),
});

export class PresignUploadRequestDto extends createZodDto(
  PresignUploadRequestSchema,
) {}

export const PresignUploadResponseSchema = z.object({
  uploadUrl: z.string().url(),
  objectKey: z.string(),
  publicUrl: z.string().url(),
  expiresInSeconds: z.number().int(),
});

export class PresignUploadResponseDto extends createZodDto(
  PresignUploadResponseSchema,
) {}

@ApiTags('Storage')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/storage')
@UseGuards(WorkspaceScopeGuard, RolesGuard)
export class StorageController {
  constructor(
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  @Post('presign-upload')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({
    summary: 'Generate a workspace-scoped S3/MinIO presigned PUT URL for dry-run evidence',
  })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 201, type: PresignUploadResponseDto })
  async presignUpload(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: PresignUploadRequestDto,
  ) {
    return this.storage.createPresignedUpload({
      workspaceId: workspace.workspaceId,
      handoverId: dto.handoverId,
      fileName: dto.fileName,
      contentType: dto.contentType,
    });
  }
}

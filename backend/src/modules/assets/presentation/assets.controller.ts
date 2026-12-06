import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import {
  type AuthenticatedUser,
  CurrentUser,
  CurrentWorkspace,
  RequireRoles,
  type WorkspaceContext,
} from '@/common/decorators/auth.decorators';
import { RolesGuard } from '@/common/guards/roles.guard';
import { WorkspaceScopeGuard } from '@/common/guards/workspace-scope.guard';
import {
  type AssetView,
  CreateAssetUseCase,
  CreateDependencyUseCase,
  DeleteAssetUseCase,
  DeleteDependencyUseCase,
  GetAssetByIdUseCase,
  GetAssetGraphUseCase,
  ListAssetsUseCase,
  UpdateAssetUseCase,
  VerifyBackupAccessUseCase,
} from '../application/use-cases/assets.use-cases';
import {
  AssetDependencyResponseDto,
  AssetGraphResponseDto,
  AssetItemResponseDto,
  AssetListResponseDto,
  CreateAssetDto,
  CreateDependencyDto,
  ListAssetsQueryDto,
  UpdateAssetDto,
} from './assets.dto';

function serializeAsset(view: AssetView) {
  return {
    id: view.id,
    workspaceId: view.workspaceId,
    code: view.code,
    name: view.name,
    type: view.type,
    criticality: view.criticality,
    status: view.status,
    debtCeilingHours: view.debtCeilingHours,
    currentDebtHours: view.currentDebtHours,
    debtRatioPercent: view.debtRatioPercent,
    primaryOwnerId: view.primaryOwnerId,
    primaryOwnerName: view.primaryOwnerName,
    backupOwnerId: view.backupOwnerId,
    backupOwnerName: view.backupOwnerName,
    lastBackupVerifiedAt: view.lastBackupVerifiedAt
      ? view.lastBackupVerifiedAt.toISOString()
      : null,
    isSpof: view.isSpof,
    version: view.version,
    createdAt: view.createdAt.toISOString(),
    updatedAt: view.updatedAt.toISOString(),
  };
}

function extractRequestId(req: Request & { id?: string }): string {
  return typeof req.id === 'string' ? req.id : 'unknown';
}

@ApiTags('Assets')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/assets')
@UseGuards(WorkspaceScopeGuard, RolesGuard)
export class AssetsController {
  constructor(
    private readonly listAssets: ListAssetsUseCase,
    private readonly createAsset: CreateAssetUseCase,
    private readonly updateAsset: UpdateAssetUseCase,
    private readonly deleteAsset: DeleteAssetUseCase,
    private readonly getAssetById: GetAssetByIdUseCase,
    private readonly getAssetGraph: GetAssetGraphUseCase,
    private readonly createDependency: CreateDependencyUseCase,
    private readonly deleteDependency: DeleteDependencyUseCase,
    private readonly verifyBackupAccess: VerifyBackupAccessUseCase,
  ) {}

  @Get()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'List tech assets with dynamic is_spof flag' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: AssetListResponseDto })
  async list(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Query() query: ListAssetsQueryDto,
  ) {
    const result = await this.listAssets.execute({
      workspaceId: workspace.workspaceId,
      search: query.search,
      status: query.status,
      criticality: query.criticality,
      spofOnly: query.spofOnly,
      page: query.page,
      limit: query.limit,
    });
    return {
      ...result,
      items: result.items.map(serializeAsset),
    };
  }

  @Post()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER')
  @ApiOperation({ summary: 'Create a new tech asset' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 201, type: AssetItemResponseDto })
  @ApiResponse({ status: 409, description: 'ASSET_CODE_DUPLICATE' })
  async create(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Body() dto: CreateAssetDto,
  ) {
    const created = await this.createAsset.execute({
      workspaceId: workspace.workspaceId,
      actorId: user.userId,
      requestId: extractRequestId(req),
      code: dto.code,
      name: dto.name,
      type: dto.type,
      criticality: dto.criticality,
      debtCeilingHours: dto.debtCeilingHours,
      primaryOwnerId: dto.primaryOwnerId,
      backupOwnerId: dto.backupOwnerId ?? null,
      lastBackupVerifiedAt: dto.lastBackupVerifiedAt
        ? new Date(dto.lastBackupVerifiedAt)
        : null,
    });
    return serializeAsset(created);
  }

  @Patch(':assetId')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD')
  @ApiOperation({ summary: 'Update a tech asset with optimistic locking' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'assetId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: AssetItemResponseDto })
  @ApiResponse({ status: 409, description: 'CONFLICT_OPTIMISTIC_LOCK' })
  async update(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Body() dto: UpdateAssetDto,
  ) {
    const updated = await this.updateAsset.execute({
      workspaceId: workspace.workspaceId,
      assetId,
      actorId: user.userId,
      requestId: extractRequestId(req),
      version: dto.version,
      name: dto.name,
      type: dto.type,
      criticality: dto.criticality,
      debtCeilingHours: dto.debtCeilingHours,
      primaryOwnerId: dto.primaryOwnerId,
      backupOwnerId: dto.backupOwnerId,
      lastBackupVerifiedAt:
        dto.lastBackupVerifiedAt === undefined
          ? undefined
          : dto.lastBackupVerifiedAt === null
            ? null
            : new Date(dto.lastBackupVerifiedAt),
    });
    return serializeAsset(updated);
  }

  @Delete(':assetId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD')
  @ApiOperation({ summary: 'Soft-delete / decommission a tech asset' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'assetId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 204 })
  async remove(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    await this.deleteAsset.execute({
      workspaceId: workspace.workspaceId,
      assetId,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });
  }

  @Get('graph')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'Get nodes and edges for Blast Radius Graph' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: AssetGraphResponseDto })
  async graph(@CurrentWorkspace() workspace: WorkspaceContext) {
    const result = await this.getAssetGraph.execute(workspace.workspaceId);
    return {
      nodes: result.nodes.map(serializeAsset),
      edges: result.edges.map((e) => ({
        ...e,
        createdAt: e.createdAt.toISOString(),
      })),
    };
  }

  @Post('dependencies')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER')
  @ApiOperation({
    summary: 'Create a dependency edge between two tech assets (blocks cycles)',
  })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 201, type: AssetDependencyResponseDto })
  @ApiResponse({ status: 400, description: 'ASSET_SELF_DEPENDENCY_FORBIDDEN' })
  @ApiResponse({ status: 409, description: 'ASSET_CIRCULAR_DEPENDENCY' })
  async addDependency(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Body() dto: CreateDependencyDto,
  ) {
    const created = await this.createDependency.execute({
      workspaceId: workspace.workspaceId,
      actorId: user.userId,
      requestId: extractRequestId(req),
      sourceAssetId: dto.sourceAssetId,
      targetAssetId: dto.targetAssetId,
      dependencyType: dto.dependencyType,
    });
    return {
      ...created,
      createdAt: created.createdAt.toISOString(),
    };
  }

  @Delete('dependencies/:dependencyId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD')
  @ApiOperation({ summary: 'Remove a dependency edge' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'dependencyId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 204 })
  async removeDependency(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Param('dependencyId', ParseUUIDPipe) dependencyId: string,
  ) {
    await this.deleteDependency.execute({
      workspaceId: workspace.workspaceId,
      dependencyId,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });
  }

  @Get(':assetId')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'Get single tech asset 360° detail' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'assetId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: AssetItemResponseDto })
  async getOne(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    const asset = await this.getAssetById.execute(
      workspace.workspaceId,
      assetId,
    );
    return serializeAsset(asset);
  }

  @Post(':assetId/verify-backup-access')
  @HttpCode(HttpStatus.OK)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({
    summary: 'Verify backup owner access and reset 90-day SPOF timer',
  })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'assetId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: AssetItemResponseDto })
  @ApiResponse({ status: 403, description: 'ASSET_BACKUP_VERIFY_FORBIDDEN' })
  async verifyBackup(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    const updated = await this.verifyBackupAccess.execute({
      workspaceId: workspace.workspaceId,
      assetId,
      actorId: user.userId,
      actorRole: workspace.role,
      requestId: extractRequestId(req),
    });
    return serializeAsset(updated);
  }
}

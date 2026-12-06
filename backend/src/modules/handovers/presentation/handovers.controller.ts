import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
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
import type { HandoverRecord } from '../application/ports/handovers.repository.port';
import {
  AttachHandoverEvidenceUseCase,
  ConfirmHandoverReceiverUseCase,
  CreateHandoverUseCase,
  GetHandoverByIdUseCase,
  ListHandoversUseCase,
  SignOffHandoverUseCase,
} from '../application/use-cases/handovers.use-cases';
import {
  AttachHandoverEvidenceDto,
  CreateHandoverDto,
  HandoverListResponseDto,
  HandoverResponseDto,
} from './handovers.dto';

function serializeHandover(record: HandoverRecord) {
  return {
    id: record.id,
    workspaceId: record.workspaceId,
    assetId: record.assetId,
    assetCode: record.assetCode,
    assetName: record.assetName,
    assetCriticality: record.assetCriticality,
    fromUserId: record.fromUserId,
    fromUserName: record.fromUserName,
    toUserId: record.toUserId,
    toUserName: record.toUserName,
    status: record.status,
    receiverConfirmed: record.receiverConfirmed,
    signedOffBy: record.signedOffBy,
    completedAt: record.completedAt ? record.completedAt.toISOString() : null,
    version: record.version,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    items: record.items.map((item) => ({
      id: item.id,
      checklistId: item.checklistId,
      title: item.title,
      dryRunEvidenceUrl: item.dryRunEvidenceUrl,
      verifiedAt: item.verifiedAt ? item.verifiedAt.toISOString() : null,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

function extractRequestId(req: Request & { id?: string }): string {
  return typeof req.id === 'string' ? req.id : 'unknown';
}

@ApiTags('Handovers')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/handovers')
@UseGuards(WorkspaceScopeGuard, RolesGuard)
export class HandoversController {
  constructor(
    private readonly listHandovers: ListHandoversUseCase,
    private readonly getHandoverById: GetHandoverByIdUseCase,
    private readonly createHandover: CreateHandoverUseCase,
    private readonly attachEvidence: AttachHandoverEvidenceUseCase,
    private readonly confirmReceiver: ConfirmHandoverReceiverUseCase,
    private readonly signOff: SignOffHandoverUseCase,
  ) {}

  @Get()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'List handover checklists in workspace' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: HandoverListResponseDto })
  async list(@CurrentWorkspace() workspace: WorkspaceContext) {
    const records = await this.listHandovers.execute(workspace.workspaceId);
    return records.map(serializeHandover);
  }

  @Get(':handoverId')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'Get handover execution workspace detail' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'handoverId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: HandoverResponseDto })
  async getOne(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('handoverId', ParseUUIDPipe) handoverId: string,
  ) {
    const record = await this.getHandoverById.execute(
      workspace.workspaceId,
      handoverId,
    );
    return serializeHandover(record);
  }

  @Post()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER')
  @ApiOperation({ summary: 'Initiate a new asset handover checklist' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 201, type: HandoverResponseDto })
  @ApiResponse({ status: 400, description: 'HANDOVER_SAME_USER_FORBIDDEN' })
  async create(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Body() dto: CreateHandoverDto,
  ) {
    const record = await this.createHandover.execute({
      workspaceId: workspace.workspaceId,
      assetId: dto.assetId,
      toUserId: dto.toUserId,
      actorId: user.userId,
      requestId: extractRequestId(req),
      items: dto.items,
    });
    return serializeHandover(record);
  }

  @Post(':handoverId/items/:itemId/evidence')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({
    summary: 'Verify S3 object existence via HeadObject and attach dry-run evidence',
  })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'handoverId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'itemId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: HandoverResponseDto })
  async attachItemEvidence(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Param('handoverId', ParseUUIDPipe) handoverId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: AttachHandoverEvidenceDto,
  ) {
    const record = await this.attachEvidence.execute({
      workspaceId: workspace.workspaceId,
      handoverId,
      itemId,
      objectKey: dto.objectKey,
      publicUrl: dto.publicUrl,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });
    return serializeHandover(record);
  }

  @Post(':handoverId/confirm')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({
    summary: 'Receiver (to_user_id) confirms handover readiness',
  })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'handoverId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: HandoverResponseDto })
  async confirm(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Param('handoverId', ParseUUIDPipe) handoverId: string,
  ) {
    const record = await this.confirmReceiver.execute({
      workspaceId: workspace.workspaceId,
      handoverId,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });
    return serializeHandover(record);
  }

  @Post(':handoverId/sign-off')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD')
  @ApiOperation({
    summary:
      'Sign off and atomically complete handover (swap primary_owner_id + audit_logs)',
  })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'handoverId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: HandoverResponseDto })
  @ApiResponse({
    status: 409,
    description:
      'HANDOVER_DRY_RUN_EVIDENCE_REQUIRED | HANDOVER_RECEIVER_NOT_CONFIRMED',
  })
  async signOffAndComplete(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Param('handoverId', ParseUUIDPipe) handoverId: string,
  ) {
    const record = await this.signOff.execute({
      workspaceId: workspace.workspaceId,
      handoverId,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });
    return serializeHandover(record);
  }
}

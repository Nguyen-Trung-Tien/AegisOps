import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import type {
  ChangeRequestRecord,
  CrAuditLogRecord,
} from '../application/ports/change-requests.repository.port';
import {
  ApproveChangeRequestUseCase,
  CreateChangeRequestUseCase,
  GetChangeRequestUseCase,
  ListChangeRequestsUseCase,
  ListCrAuditLogsUseCase,
  RejectChangeRequestUseCase,
  SubmitChangeRequestUseCase,
  TransitionChangeRequestUseCase,
} from '../application/use-cases/change-requests.use-cases';
import {
  ChangeRequestListResponseDto,
  ChangeRequestSingleResponseDto,
  CrAuditLogListResponseDto,
  CrVersionBodyDto,
  CreateChangeRequestDto,
  ListChangeRequestsQueryDto,
  TransitionChangeRequestDto,
} from './change-requests.dto';

function serializeCr(item: ChangeRequestRecord) {
  return {
    ...item,
    scheduledStart: item.scheduledStart.toISOString(),
    scheduledEnd: item.scheduledEnd.toISOString(),
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

function serializeAuditLog(log: CrAuditLogRecord) {
  return {
    ...log,
    createdAt: log.createdAt.toISOString(),
  };
}

@ApiTags('Change Requests')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/change-requests')
@UseGuards(WorkspaceScopeGuard, RolesGuard)
export class ChangeRequestsController {
  constructor(
    private readonly listChangeRequests: ListChangeRequestsUseCase,
    private readonly getChangeRequest: GetChangeRequestUseCase,
    private readonly createChangeRequest: CreateChangeRequestUseCase,
    private readonly submitChangeRequest: SubmitChangeRequestUseCase,
    private readonly approveChangeRequest: ApproveChangeRequestUseCase,
    private readonly rejectChangeRequest: RejectChangeRequestUseCase,
    private readonly transitionChangeRequest: TransitionChangeRequestUseCase,
    private readonly listCrAuditLogs: ListCrAuditLogsUseCase,
  ) {}

  @Get()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'List change requests with policy gate status' })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiResponse({ status: 200, type: ChangeRequestListResponseDto })
  async list(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListChangeRequestsQueryDto,
  ) {
    const items = await this.listChangeRequests.execute(
      workspace.workspaceId,
      user.userId,
      query,
    );
    return items.map(serializeCr);
  }

  @Get(':crId')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'Get change request detail with policy gates' })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'crId', format: 'uuid' })
  @ApiResponse({ status: 200, type: ChangeRequestSingleResponseDto })
  async getOne(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('crId', ParseUUIDPipe) crId: string,
  ) {
    const item = await this.getChangeRequest.execute(
      workspace.workspaceId,
      crId,
      user.userId,
    );
    return serializeCr(item);
  }

  @Post()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'Create a new change request (DRAFT)' })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiResponse({ status: 201, type: ChangeRequestSingleResponseDto })
  async create(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateChangeRequestDto,
    @Req() req: Request & { id?: string },
  ) {
    const created = await this.createChangeRequest.execute({
      workspaceId: workspace.workspaceId,
      assetId: body.assetId,
      type: body.type,
      isRefactorOnly: body.isRefactorOnly,
      title: body.title,
      prUrl: body.prUrl,
      rollbackPlan: body.rollbackPlan,
      postDeployTestPlan: body.postDeployTestPlan,
      scheduledStart: body.scheduledStart,
      scheduledEnd: body.scheduledEnd,
      actorId: user.userId,
      requestId: typeof req.id === 'string' ? req.id : 'unknown',
    });
    return serializeCr(created);
  }

  @Post(':crId/submit')
  @HttpCode(HttpStatus.OK)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({
    summary:
      'Submit CR for approval (checks 30-char plans; auto-approves STANDARD if valid)',
  })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'crId', format: 'uuid' })
  @ApiResponse({ status: 200, type: ChangeRequestSingleResponseDto })
  async submit(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('crId', ParseUUIDPipe) crId: string,
    @Body() body: CrVersionBodyDto,
    @Req() req: Request & { id?: string },
  ) {
    const updated = await this.submitChangeRequest.execute({
      workspaceId: workspace.workspaceId,
      crId,
      version: body.version,
      actorId: user.userId,
      requestId: typeof req.id === 'string' ? req.id : 'unknown',
    });
    return serializeCr(updated);
  }

  @Post(':crId/approve')
  @HttpCode(HttpStatus.OK)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'QA_PM')
  @ApiOperation({
    summary: 'Approve CR after evaluating all 4 policy gates and SoD',
  })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'crId', format: 'uuid' })
  @ApiResponse({ status: 200, type: ChangeRequestSingleResponseDto })
  async approve(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('crId', ParseUUIDPipe) crId: string,
    @Body() body: CrVersionBodyDto,
    @Req() req: Request & { id?: string },
  ) {
    const updated = await this.approveChangeRequest.execute({
      workspaceId: workspace.workspaceId,
      crId,
      version: body.version,
      actorId: user.userId,
      requestId: typeof req.id === 'string' ? req.id : 'unknown',
    });
    return serializeCr(updated);
  }

  @Post(':crId/reject')
  @HttpCode(HttpStatus.OK)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'QA_PM')
  @ApiOperation({ summary: 'Reject a pending change request' })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'crId', format: 'uuid' })
  @ApiResponse({ status: 200, type: ChangeRequestSingleResponseDto })
  async reject(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('crId', ParseUUIDPipe) crId: string,
    @Body() body: CrVersionBodyDto,
    @Req() req: Request & { id?: string },
  ) {
    const updated = await this.rejectChangeRequest.execute({
      workspaceId: workspace.workspaceId,
      crId,
      version: body.version,
      actorId: user.userId,
      requestId: typeof req.id === 'string' ? req.id : 'unknown',
    });
    return serializeCr(updated);
  }

  @Post(':crId/transition')
  @HttpCode(HttpStatus.OK)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({
    summary:
      'Transition CR through IN_PROGRESS, DEPLOYED, ROLLED_BACK, or CLOSED (PIR required if ROLLED_BACK)',
  })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'crId', format: 'uuid' })
  @ApiResponse({ status: 200, type: ChangeRequestSingleResponseDto })
  async transition(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('crId', ParseUUIDPipe) crId: string,
    @Body() body: TransitionChangeRequestDto,
    @Req() req: Request & { id?: string },
  ) {
    const updated = await this.transitionChangeRequest.execute({
      workspaceId: workspace.workspaceId,
      crId,
      targetStatus: body.targetStatus,
      version: body.version,
      pirReportUrl: body.pirReportUrl,
      actorId: user.userId,
      requestId: typeof req.id === 'string' ? req.id : 'unknown',
    });
    return serializeCr(updated);
  }

  @Get(':crId/audit-logs')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'List immutable audit logs for a change request' })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'crId', format: 'uuid' })
  @ApiResponse({ status: 200, type: CrAuditLogListResponseDto })
  async auditLogs(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('crId', ParseUUIDPipe) crId: string,
  ) {
    const logs = await this.listCrAuditLogs.execute(
      workspace.workspaceId,
      crId,
    );
    return logs.map(serializeAuditLog);
  }
}

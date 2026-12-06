import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentWorkspace,
  RequireRoles,
  type WorkspaceContext,
} from '@/common/decorators/auth.decorators';
import { RolesGuard } from '@/common/guards/roles.guard';
import { WorkspaceScopeGuard } from '@/common/guards/workspace-scope.guard';
import { ListAuditLogsUseCase } from '../application/use-cases/list-audit-logs.use-case';
import {
  AuditLogsListResponseDto,
  ListAuditLogsQueryDto,
} from './audit.dto';

@ApiTags('Audit Logs')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/audit-logs')
@UseGuards(WorkspaceScopeGuard, RolesGuard)
export class AuditController {
  constructor(private readonly listAuditLogs: ListAuditLogsUseCase) {}

  @Get()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD')
  @ApiOperation({
    summary: 'List immutable audit logs in workspace (ADMIN_SECURITY & TECH_LEAD only)',
  })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiResponse({ status: 200, type: AuditLogsListResponseDto })
  async list(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Query() query: ListAuditLogsQueryDto,
  ) {
    const result = await this.listAuditLogs.execute({
      workspaceId: workspace.workspaceId,
      actorId: query.actorId,
      action: query.action,
      entityType: query.entityType,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      page: query.page,
      limit: query.limit,
    });

    return {
      items: result.items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      })),
      pagination: result.pagination,
    };
  }
}

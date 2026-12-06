import {
  Body,
  Controller,
  Get,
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
import { IncidentsUseCases } from '../application/use-cases/incidents.use-cases';
import type { PirRecord } from '../domain/incidents.types';
import {
  ConvertPirActionToDebtDto,
  ConvertPirActionToDebtResponseDto,
  CreatePirDto,
  ListIncidentsQueryDto,
  PirItemResponseDto,
  PirListResponseDto,
  UpdatePirDto,
} from './incidents.dto';

function extractRequestId(req: Request & { id?: string }): string {
  return typeof req.id === 'string' ? req.id : 'unknown';
}

function serializePir(r: PirRecord) {
  return {
    ...r,
    createdAt: r.createdAt.toISOString(),
    resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
    updatedAt: r.updatedAt.toISOString(),
    actionItems: r.actionItems.map((item) => ({
      ...item,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

@ApiTags('Incidents (PIR)')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/incidents')
@UseGuards(WorkspaceScopeGuard, RolesGuard)
export class IncidentsController {
  constructor(private readonly useCases: IncidentsUseCases) {}

  @Get()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'List Post-Incident Reviews in workspace' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: PirListResponseDto })
  async list(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Query() query: ListIncidentsQueryDto,
  ) {
    const rows = await this.useCases.list(workspace.workspaceId, query.status);
    return rows.map(serializePir);
  }

  @Get(':pirId')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'Get single PIR detail' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'pirId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: PirItemResponseDto })
  async getOne(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('pirId', ParseUUIDPipe) pirId: string,
  ) {
    const pir = await this.useCases.getById(workspace.workspaceId, pirId);
    return serializePir(pir);
  }

  @Post()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'Create a Post-Incident Review (PIR)' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 201, type: PirItemResponseDto })
  async create(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Body() dto: CreatePirDto,
  ) {
    const pir = await this.useCases.create({
      workspaceId: workspace.workspaceId,
      title: dto.title,
      sourceType: dto.sourceType,
      sourceId: dto.sourceId,
      assetId: dto.assetId ?? null,
      rootCause: dto.rootCause,
      impactSummary: dto.impactSummary,
      actionItems: dto.actionItems,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });
    return serializePir(pir);
  }

  @Patch(':pirId')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'Update PIR root cause, impact, status, or action items' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'pirId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: PirItemResponseDto })
  async update(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Param('pirId', ParseUUIDPipe) pirId: string,
    @Body() dto: UpdatePirDto,
  ) {
    const pir = await this.useCases.update({
      workspaceId: workspace.workspaceId,
      pirId,
      status: dto.status,
      rootCause: dto.rootCause,
      impactSummary: dto.impactSummary,
      newActionItems: dto.newActionItems,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });
    return serializePir(pir);
  }

  @Post(':pirId/action-items/:itemId/convert-to-debt')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER')
  @ApiOperation({ summary: 'Convert a PIR action item into a Tech Debt entry' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'pirId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'itemId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 201, type: ConvertPirActionToDebtResponseDto })
  async convertToDebt(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Param('pirId', ParseUUIDPipe) pirId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: ConvertPirActionToDebtDto,
  ) {
    const result = await this.useCases.convertToDebt({
      workspaceId: workspace.workspaceId,
      pirId,
      itemId,
      assetId: dto.assetId,
      title: dto.title,
      description: dto.description,
      prUrl: dto.prUrl,
      principalHours: dto.principalHours,
      interestRateWeekly: dto.interestRateWeekly,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });
    return {
      pir: serializePir(result.pir),
      debtId: result.debtId,
    };
  }
}

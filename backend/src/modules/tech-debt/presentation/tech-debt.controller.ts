import {
  Body,
  Controller,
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
import type {
  DebtInterestLogRecord,
  TechDebtRecord,
} from '../application/ports/tech-debt.repository.port';
import {
  ApprovePayoffUseCase,
  CreateTechDebtUseCase,
  GetTechDebtInterestLogsUseCase,
  ListTechDebtsUseCase,
  SubmitPayoffPrUseCase,
  WaiveTechDebtUseCase,
} from '../application/use-cases/tech-debt.use-cases';
import {
  ApprovePayoffDto,
  CreateTechDebtDto,
  DebtInterestLogsResponseDto,
  ListTechDebtsQueryDto,
  SubmitPayoffPrDto,
  TechDebtItemResponseDto,
  TechDebtListResponseDto,
  WaiveTechDebtDto,
} from './tech-debt.dto';

function serializeTechDebt(record: TechDebtRecord) {
  return {
    id: record.id,
    workspaceId: record.workspaceId,
    assetId: record.assetId,
    assetCode: record.assetCode,
    assetName: record.assetName,
    assetStatus: record.assetStatus,
    assetDebtCeilingHours: record.assetDebtCeilingHours,
    title: record.title,
    description: record.description,
    prUrl: record.prUrl,
    principalHours: record.principalHours,
    weeklyInterestRate: record.weeklyInterestRate,
    accruedHours: record.accruedHours,
    status: record.status,
    createdBy: record.createdBy,
    createdByName: record.createdByName,
    approvedPayoffBy: record.approvedPayoffBy,
    refactorPrUrl: record.refactorPrUrl,
    version: record.version,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function serializeInterestLog(log: DebtInterestLogRecord) {
  return {
    id: log.id,
    debtEntryId: log.debtEntryId,
    weekIndex: log.weekIndex,
    previousHours: log.previousHours,
    interestAdded: log.interestAdded,
    newTotalHours: log.newTotalHours,
    calculatedAt: log.calculatedAt.toISOString(),
  };
}

function extractRequestId(req: Request & { id?: string }): string {
  return typeof req.id === 'string' ? req.id : 'unknown';
}

@ApiTags('Tech Debt')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/tech-debts')
@UseGuards(WorkspaceScopeGuard, RolesGuard)
export class TechDebtController {
  constructor(
    private readonly listTechDebts: ListTechDebtsUseCase,
    private readonly getInterestLogs: GetTechDebtInterestLogsUseCase,
    private readonly createTechDebt: CreateTechDebtUseCase,
    private readonly submitPayoffPr: SubmitPayoffPrUseCase,
    private readonly approvePayoff: ApprovePayoffUseCase,
    private readonly waiveTechDebt: WaiveTechDebtUseCase,
  ) {}

  @Get()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'List tech debt entries in workspace' })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiResponse({ status: 200, type: TechDebtListResponseDto })
  async list(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Query() query: ListTechDebtsQueryDto,
  ) {
    const result = await this.listTechDebts.execute({
      workspaceId: workspace.workspaceId,
      assetId: query.assetId,
      status: query.status,
      search: query.search,
      page: query.page,
      limit: query.limit,
    });

    return {
      items: result.items.map(serializeTechDebt),
      page: query.page,
      limit: query.limit,
      totalItems: result.totalItems,
      totalPages: Math.max(1, Math.ceil(result.totalItems / query.limit)),
    };
  }

  @Post()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({
    summary: 'Log a new tech debt entry and evaluate asset debt ceiling',
  })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiResponse({ status: 201, type: TechDebtItemResponseDto })
  async create(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateTechDebtDto,
    @Req() req: Request & { id?: string },
  ) {
    const created = await this.createTechDebt.execute({
      workspaceId: workspace.workspaceId,
      assetId: body.assetId,
      title: body.title,
      description: body.description,
      prUrl: body.prUrl,
      principalHours: body.principalHours,
      weeklyInterestRate: body.weeklyInterestRate,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });

    return serializeTechDebt(created);
  }

  @Get(':debtId/interest-logs')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'Get compounding interest history for a debt entry' })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'debtId', format: 'uuid' })
  @ApiResponse({ status: 200, type: DebtInterestLogsResponseDto })
  async interestLogs(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('debtId', ParseUUIDPipe) debtId: string,
  ) {
    const logs = await this.getInterestLogs.execute(
      workspace.workspaceId,
      debtId,
    );
    return logs.map(serializeInterestLog);
  }

  @Patch(':debtId/payoff')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER')
  @ApiOperation({ summary: 'Submit refactor PR URL to mark debt as PAYING_OFF' })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'debtId', format: 'uuid' })
  @ApiResponse({ status: 200, type: TechDebtItemResponseDto })
  async submitPayoff(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('debtId', ParseUUIDPipe) debtId: string,
    @Body() body: SubmitPayoffPrDto,
    @Req() req: Request & { id?: string },
  ) {
    const updated = await this.submitPayoffPr.execute({
      workspaceId: workspace.workspaceId,
      debtId,
      refactorPrUrl: body.refactorPrUrl,
      version: body.version,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });

    return serializeTechDebt(updated);
  }

  @Post(':debtId/approve-payoff')
  @HttpCode(HttpStatus.OK)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD')
  @ApiOperation({
    summary:
      'Approve debt payoff (SoD enforced) and reopen frozen asset if below ceiling',
  })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'debtId', format: 'uuid' })
  @ApiResponse({ status: 200, type: TechDebtItemResponseDto })
  async approve(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('debtId', ParseUUIDPipe) debtId: string,
    @Body() body: ApprovePayoffDto,
    @Req() req: Request & { id?: string },
  ) {
    const updated = await this.approvePayoff.execute({
      workspaceId: workspace.workspaceId,
      debtId,
      refactorPrUrl: body.refactorPrUrl,
      version: body.version,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });

    return serializeTechDebt(updated);
  }

  @Post(':debtId/waive')
  @HttpCode(HttpStatus.OK)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD')
  @ApiOperation({
    summary: 'Waive tech debt entry and evaluate asset debt ceiling',
  })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'debtId', format: 'uuid' })
  @ApiResponse({ status: 200, type: TechDebtItemResponseDto })
  async waive(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('debtId', ParseUUIDPipe) debtId: string,
    @Body() body: WaiveTechDebtDto,
    @Req() req: Request & { id?: string },
  ) {
    const updated = await this.waiveTechDebt.execute({
      workspaceId: workspace.workspaceId,
      debtId,
      reason: body.reason,
      version: body.version,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });

    return serializeTechDebt(updated);
  }
}

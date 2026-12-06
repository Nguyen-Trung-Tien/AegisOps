import { Controller, Get, UseGuards } from '@nestjs/common';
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
import { GetDashboardSummaryUseCase } from '../application/use-cases/get-dashboard-summary.use-case';
import { DashboardSummaryResponseDto } from './dashboard.dto';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/dashboard')
@UseGuards(WorkspaceScopeGuard, RolesGuard)
export class DashboardController {
  constructor(private readonly getSummaryUseCase: GetDashboardSummaryUseCase) {}

  @Get('summary')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({
    summary: 'Get aggregated governance dashboard KPIs and top actionable alerts',
  })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiResponse({ status: 200, type: DashboardSummaryResponseDto })
  async getSummary(@CurrentWorkspace() workspace: WorkspaceContext) {
    const summary = await this.getSummaryUseCase.execute(workspace.workspaceId);
    return {
      totalDebtHours: summary.totalDebtHours,
      frozenAssetsCount: summary.frozenAssetsCount,
      spofAssetsCount: summary.spofAssetsCount,
      pendingCrsCount: summary.pendingCrsCount,
      activeJitGrantsCount: summary.activeJitGrantsCount,
      activeBreakGlassCount: summary.activeBreakGlassCount,
      pendingCrs: summary.pendingCrs.map((cr) => ({
        ...cr,
        scheduledStart: cr.scheduledStart.toISOString(),
        scheduledEnd: cr.scheduledEnd.toISOString(),
        createdAt: cr.createdAt.toISOString(),
      })),
      spofAlerts: summary.spofAlerts.map((asset) => ({
        ...asset,
        lastBackupVerifiedAt: asset.lastBackupVerifiedAt
          ? asset.lastBackupVerifiedAt.toISOString()
          : null,
      })),
    };
  }
}

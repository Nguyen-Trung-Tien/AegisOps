import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import {
  CurrentWorkspace,
  RequireRoles,
  type WorkspaceContext,
} from '@/common/decorators/auth.decorators';
import { RolesGuard } from '@/common/guards/roles.guard';
import { WorkspaceScopeGuard } from '@/common/guards/workspace-scope.guard';
import { CompoundingInterestWorker } from '../infrastructure/compounding-interest.worker';
import {
  RunCompoundingDto,
  RunCompoundingResponseDto,
} from './tech-debt.dto';

function extractRequestId(req: Request & { id?: string }): string {
  return typeof req.id === 'string' ? req.id : 'unknown';
}

@ApiTags('Admin Jobs')
@ApiBearerAuth()
@Controller('admin/jobs')
@UseGuards(WorkspaceScopeGuard, RolesGuard)
export class AdminJobsController {
  constructor(private readonly worker: CompoundingInterestWorker) {}

  @Post('run-compounding')
  @HttpCode(HttpStatus.OK)
  @RequireRoles('ADMIN_SECURITY')
  @ApiHeader({
    name: 'x-workspace-id',
    required: true,
    description: 'Target workspace UUID',
  })
  @ApiOperation({
    summary:
      'Manually trigger weekly compounding interest calculation (ADMIN_SECURITY only)',
  })
  @ApiResponse({ status: 200, type: RunCompoundingResponseDto })
  async runCompounding(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() body: RunCompoundingDto,
    @Req() req: Request & { id?: string },
  ) {
    return this.worker.runNowForWorkspace({
      workspaceId: workspace.workspaceId,
      weekIndex: body.weekIndex,
      requestId: extractRequestId(req),
    });
  }
}

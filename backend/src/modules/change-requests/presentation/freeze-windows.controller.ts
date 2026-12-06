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
import type { FreezeWindowRecord } from '../application/ports/change-requests.repository.port';
import {
  CreateFreezeWindowUseCase,
  DeleteFreezeWindowUseCase,
  ListFreezeWindowsUseCase,
  UpdateFreezeWindowUseCase,
} from '../application/use-cases/change-requests.use-cases';
import {
  CreateFreezeWindowDto,
  FreezeWindowListResponseDto,
  FreezeWindowSingleResponseDto,
  UpdateFreezeWindowDto,
} from './change-requests.dto';

function serializeFreezeWindow(fw: FreezeWindowRecord) {
  return {
    ...fw,
    startAt: fw.startAt.toISOString(),
    endAt: fw.endAt.toISOString(),
    createdAt: fw.createdAt.toISOString(),
    updatedAt: fw.updatedAt.toISOString(),
  };
}

@ApiTags('Freeze Windows')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/freeze-windows')
@UseGuards(WorkspaceScopeGuard, RolesGuard)
export class FreezeWindowsController {
  constructor(
    private readonly listFreezeWindows: ListFreezeWindowsUseCase,
    private readonly createFreezeWindow: CreateFreezeWindowUseCase,
    private readonly updateFreezeWindow: UpdateFreezeWindowUseCase,
    private readonly deleteFreezeWindow: DeleteFreezeWindowUseCase,
  ) {}

  @Get()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'List workspace freeze windows' })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiResponse({ status: 200, type: FreezeWindowListResponseDto })
  async list(@CurrentWorkspace() workspace: WorkspaceContext) {
    const items = await this.listFreezeWindows.execute(workspace.workspaceId);
    return items.map(serializeFreezeWindow);
  }

  @Post()
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD')
  @ApiOperation({ summary: 'Create a freeze window' })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiResponse({ status: 201, type: FreezeWindowSingleResponseDto })
  async create(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateFreezeWindowDto,
    @Req() req: Request & { id?: string },
  ) {
    const created = await this.createFreezeWindow.execute({
      workspaceId: workspace.workspaceId,
      name: body.name,
      startAt: body.startAt,
      endAt: body.endAt,
      isActive: body.isActive,
      actorId: user.userId,
      requestId: typeof req.id === 'string' ? req.id : 'unknown',
    });
    return serializeFreezeWindow(created);
  }

  @Patch(':freezeWindowId')
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD')
  @ApiOperation({ summary: 'Update or toggle a freeze window' })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'freezeWindowId', format: 'uuid' })
  @ApiResponse({ status: 200, type: FreezeWindowSingleResponseDto })
  async update(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('freezeWindowId', ParseUUIDPipe) freezeWindowId: string,
    @Body() body: UpdateFreezeWindowDto,
    @Req() req: Request & { id?: string },
  ) {
    const updated = await this.updateFreezeWindow.execute({
      workspaceId: workspace.workspaceId,
      freezeWindowId,
      name: body.name,
      startAt: body.startAt,
      endAt: body.endAt,
      isActive: body.isActive,
      actorId: user.userId,
      requestId: typeof req.id === 'string' ? req.id : 'unknown',
    });
    return serializeFreezeWindow(updated);
  }

  @Delete(':freezeWindowId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD')
  @ApiOperation({ summary: 'Delete a freeze window' })
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'freezeWindowId', format: 'uuid' })
  @ApiResponse({ status: 204 })
  async remove(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('freezeWindowId', ParseUUIDPipe) freezeWindowId: string,
    @Req() req: Request & { id?: string },
  ) {
    await this.deleteFreezeWindow.execute({
      workspaceId: workspace.workspaceId,
      freezeWindowId,
      actorId: user.userId,
      requestId: typeof req.id === 'string' ? req.id : 'unknown',
    });
  }
}

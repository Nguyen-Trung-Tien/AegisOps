import { Controller, Get, UseGuards } from '@nestjs/common';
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
  type AuthenticatedUser,
  CurrentUser,
  CurrentWorkspace,
  RequireRoles,
  type WorkspaceContext,
} from '@/common/decorators/auth.decorators';
import { RolesGuard } from '@/common/guards/roles.guard';
import { WorkspaceScopeGuard } from '@/common/guards/workspace-scope.guard';
import { ROLES } from '@/infrastructure/database/schema';
import {
  ListWorkspaceMembersUseCase,
  ListWorkspacesUseCase,
} from '../application/use-cases/workspaces.use-cases';

export const WorkspaceSummarySchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  role: z.enum(ROLES),
  trustScore: z.number().int(),
});

export class WorkspaceListResponseDto extends createZodDto(
  z.array(WorkspaceSummarySchema),
) {}

export const WorkspaceMemberItemSchema = z.object({
  memberId: z.string().uuid(),
  userId: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string(),
  role: z.enum(ROLES),
  trustScore: z.number().int(),
  overrideBlockedUntil: z.string().datetime().nullable(),
});

export class WorkspaceMembersResponseDto extends createZodDto(
  z.array(WorkspaceMemberItemSchema),
) {}

@ApiTags('Workspaces')
@ApiBearerAuth()
@Controller('workspaces')
export class WorkspacesController {
  constructor(
    private readonly listWorkspaces: ListWorkspacesUseCase,
    private readonly listMembers: ListWorkspaceMembersUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List workspaces the authenticated user belongs to' })
  @ApiResponse({ status: 200, type: WorkspaceListResponseDto })
  async getMyWorkspaces(@CurrentUser() user: AuthenticatedUser) {
    return this.listWorkspaces.execute(user.userId);
  }

  @Get(':workspaceId/members')
  @UseGuards(WorkspaceScopeGuard, RolesGuard)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({
    summary: 'List members in workspace (enforces WorkspaceScopeGuard anti-IDOR)',
  })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: WorkspaceMembersResponseDto })
  @ApiResponse({ status: 403, description: 'WORKSPACE_ACCESS_DENIED' })
  async getMembers(@CurrentWorkspace() workspace: WorkspaceContext) {
    const members = await this.listMembers.execute(workspace.workspaceId);
    return members.map((m) => ({
      ...m,
      overrideBlockedUntil: m.overrideBlockedUntil
        ? m.overrideBlockedUntil.toISOString()
        : null,
    }));
  }
}

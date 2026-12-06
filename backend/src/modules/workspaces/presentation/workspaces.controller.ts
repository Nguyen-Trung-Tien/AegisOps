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
  AddWorkspaceMemberUseCase,
  ListWorkspaceMembersUseCase,
  ListWorkspacesUseCase,
  ResetMemberTrustScoreUseCase,
  UpdateWorkspaceMemberRoleUseCase,
  WorkspacePoliciesUseCases,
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
  totpEnabled: z.boolean(),
  role: z.enum(ROLES),
  trustScore: z.number().int(),
  overrideBlockedUntil: z.string().datetime().nullable(),
});

export class WorkspaceMemberItemDto extends createZodDto(
  WorkspaceMemberItemSchema,
) {}

export class WorkspaceMembersResponseDto extends createZodDto(
  z.array(WorkspaceMemberItemSchema),
) {}

export class AddWorkspaceMemberDto extends createZodDto(
  z.object({
    email: z.string().email(),
    role: z.enum(ROLES),
  }),
) {}

export class UpdateWorkspaceMemberRoleDto extends createZodDto(
  z.object({
    role: z.enum(ROLES),
  }),
) {}

export const WorkspacePoliciesSchema = z.object({
  workspaceId: z.string().uuid(),
  spofVerifyDays: z.number().int().min(7).max(365),
  maxJitTtlHours: z.number().int().min(1).max(24),
  breakGlassReviewSlaHours: z.number().int().min(1).max(72),
  trustScoreAbusePenalty: z.number().int().min(5).max(100),
  trustScoreLockThreshold: z.number().int().min(0).max(100),
  trustScoreLockDays: z.number().int().min(1).max(90),
  minRollbackPlanChars: z.number().int().min(10).max(500),
  updatedAt: z.string().datetime(),
});

export class WorkspacePoliciesResponseDto extends createZodDto(
  WorkspacePoliciesSchema,
) {}

export class UpdateWorkspacePoliciesDto extends createZodDto(
  WorkspacePoliciesSchema.omit({ workspaceId: true, updatedAt: true }),
) {}

function extractRequestId(req: Request & { id?: string }): string {
  return typeof req.id === 'string' ? req.id : 'unknown';
}

function serializeMember(m: {
  memberId: string;
  userId: string;
  email: string;
  fullName: string;
  totpEnabled: boolean;
  role: (typeof ROLES)[number];
  trustScore: number;
  overrideBlockedUntil: Date | null;
}) {
  return {
    ...m,
    overrideBlockedUntil: m.overrideBlockedUntil
      ? m.overrideBlockedUntil.toISOString()
      : null,
  };
}

@ApiTags('Workspaces')
@ApiBearerAuth()
@Controller('workspaces')
export class WorkspacesController {
  constructor(
    private readonly listWorkspaces: ListWorkspacesUseCase,
    private readonly listMembers: ListWorkspaceMembersUseCase,
    private readonly addMember: AddWorkspaceMemberUseCase,
    private readonly updateMemberRole: UpdateWorkspaceMemberRoleUseCase,
    private readonly resetTrustScore: ResetMemberTrustScoreUseCase,
    private readonly policiesUseCases: WorkspacePoliciesUseCases,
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
    return members.map(serializeMember);
  }

  @Post(':workspaceId/members')
  @UseGuards(WorkspaceScopeGuard, RolesGuard)
  @RequireRoles('ADMIN_SECURITY')
  @ApiOperation({ summary: 'Add an existing user to workspace (ADMIN_SECURITY)' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 201, type: WorkspaceMemberItemDto })
  async createMember(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Body() dto: AddWorkspaceMemberDto,
  ) {
    const created = await this.addMember.execute({
      workspaceId: workspace.workspaceId,
      email: dto.email,
      role: dto.role,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });
    return serializeMember(created);
  }

  @Patch(':workspaceId/members/:memberId/role')
  @UseGuards(WorkspaceScopeGuard, RolesGuard)
  @RequireRoles('ADMIN_SECURITY')
  @ApiOperation({ summary: 'Update member role (ADMIN_SECURITY)' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'memberId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: WorkspaceMemberItemDto })
  async patchMemberRole(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateWorkspaceMemberRoleDto,
  ) {
    const updated = await this.updateMemberRole.execute({
      workspaceId: workspace.workspaceId,
      memberId,
      role: dto.role,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });
    return serializeMember(updated);
  }

  @Post(':workspaceId/members/:memberId/reset-trust-score')
  @HttpCode(HttpStatus.OK)
  @UseGuards(WorkspaceScopeGuard, RolesGuard)
  @RequireRoles('ADMIN_SECURITY')
  @ApiOperation({ summary: 'Reset member Trust Score to 100 (ADMIN_SECURITY)' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'memberId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: WorkspaceMemberItemDto })
  async resetMemberTrust(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    const updated = await this.resetTrustScore.execute({
      workspaceId: workspace.workspaceId,
      memberId,
      actorId: user.userId,
      requestId: extractRequestId(req),
    });
    return serializeMember(updated);
  }

  @Get(':workspaceId/policies')
  @UseGuards(WorkspaceScopeGuard, RolesGuard)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM')
  @ApiOperation({ summary: 'Get workspace governance policy thresholds' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: WorkspacePoliciesResponseDto })
  async getPolicies(@CurrentWorkspace() workspace: WorkspaceContext) {
    const policies = await this.policiesUseCases.get(workspace.workspaceId);
    return {
      ...policies,
      updatedAt: policies.updatedAt.toISOString(),
    };
  }

  @Patch(':workspaceId/policies')
  @UseGuards(WorkspaceScopeGuard, RolesGuard)
  @RequireRoles('ADMIN_SECURITY')
  @ApiOperation({ summary: 'Update workspace governance policy thresholds' })
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: WorkspacePoliciesResponseDto })
  async patchPolicies(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { id?: string },
    @Body() dto: UpdateWorkspacePoliciesDto,
  ) {
    const updated = await this.policiesUseCases.update({
      workspaceId: workspace.workspaceId,
      actorId: user.userId,
      requestId: extractRequestId(req),
      policies: dto,
    });
    return {
      ...updated,
      updatedAt: updated.updatedAt.toISOString(),
    };
  }
}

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
import { ROLES } from '@/infrastructure/database/schema';
import type { JitGrantRecord } from '../application/ports/jit-access.repository.port';
import {
  ActivateBreakGlassUseCase,
  ListJitGrantsUseCase,
  PostHocReviewBreakGlassUseCase,
  RevokeJitGrantUseCase,
} from '../application/use-cases/jit-access.use-cases';
import {
  BreakGlassRequestDto,
  JitGrantListResponseDto,
  JitGrantSingleResponseDto,
  ListJitGrantsQueryDto,
} from './jit-access.dto';

function serializeGrant(item: JitGrantRecord) {
  return {
    ...item,
    startsAt: item.startsAt.toISOString(),
    expiresAt: item.expiresAt.toISOString(),
    revokedAt: item.revokedAt ? item.revokedAt.toISOString() : null,
    postHocReviewDueAt: item.postHocReviewDueAt
      ? item.postHocReviewDueAt.toISOString()
      : null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

function resolveRequestId(req: Request): string {
  const id = (req as Request & { id?: unknown }).id;
  if (typeof id === 'string') {
    return id;
  }
  const header = req.headers['x-request-id'];
  return typeof header === 'string' && header.length > 0 ? header : 'unknown';
}

@ApiTags('JIT Access')
@ApiBearerAuth()
@UseGuards(WorkspaceScopeGuard, RolesGuard)
@Controller('workspaces/:workspaceId/jit-grants')
export class JitAccessController {
  constructor(
    private readonly listGrantsUseCase: ListJitGrantsUseCase,
    private readonly activateBreakGlassUseCase: ActivateBreakGlassUseCase,
    private readonly revokeGrantUseCase: RevokeJitGrantUseCase,
    private readonly postHocReviewUseCase: PostHocReviewBreakGlassUseCase,
  ) {}

  @Get()
  @RequireRoles(...ROLES)
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiOperation({ summary: 'List JIT access grants in workspace' })
  @ApiResponse({ status: 200, type: JitGrantListResponseDto })
  async list(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() query: ListJitGrantsQueryDto,
  ) {
    const items = await this.listGrantsUseCase.execute(workspaceId, {
      status: query.status,
      grantType: query.grantType,
      pendingReview: query.pendingReview,
    });
    return items.map(serializeGrant);
  }

  @Post('break-glass')
  @HttpCode(HttpStatus.CREATED)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER')
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiOperation({
    summary: 'Activate 60-minute Break-Glass ADMIN grant with TOTP 2FA',
  })
  @ApiResponse({ status: 201, type: JitGrantSingleResponseDto })
  @ApiResponse({ status: 403, description: 'JIT_TOTP_INVALID' })
  async breakGlass(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: BreakGlassRequestDto,
    @Req() req: Request,
  ) {
    const grant = await this.activateBreakGlassUseCase.execute({
      workspaceId,
      userId: user.userId,
      assetId: body.assetId,
      breakGlassReason: body.breakGlassReason,
      totpCode: body.totpCode,
      requestId: resolveRequestId(req),
    });
    return serializeGrant(grant);
  }

  @Post(':grantId/revoke')
  @HttpCode(HttpStatus.OK)
  @RequireRoles(...ROLES)
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'grantId', type: 'string', format: 'uuid' })
  @ApiOperation({ summary: 'Manually revoke an active or scheduled JIT grant' })
  @ApiResponse({ status: 200, type: JitGrantSingleResponseDto })
  async revoke(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('grantId', ParseUUIDPipe) grantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentWorkspace() ws: WorkspaceContext,
    @Req() req: Request,
  ) {
    const grant = await this.revokeGrantUseCase.execute({
      workspaceId,
      grantId,
      actorId: user.userId,
      actorRole: ws.role,
      requestId: resolveRequestId(req),
    });
    return serializeGrant(grant);
  }

  @Post(':grantId/post-hoc-review')
  @HttpCode(HttpStatus.OK)
  @RequireRoles('ADMIN_SECURITY', 'TECH_LEAD')
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'grantId', type: 'string', format: 'uuid' })
  @ApiOperation({
    summary: 'Approve 24h post-hoc review for a Break-Glass grant (SoD enforced)',
  })
  @ApiResponse({ status: 200, type: JitGrantSingleResponseDto })
  @ApiResponse({ status: 403, description: 'SOD_SELF_APPROVAL_FORBIDDEN' })
  async postHocReview(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('grantId', ParseUUIDPipe) grantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const grant = await this.postHocReviewUseCase.execute({
      workspaceId,
      grantId,
      reviewerId: user.userId,
      requestId: resolveRequestId(req),
    });
    return serializeGrant(grant);
  }
}

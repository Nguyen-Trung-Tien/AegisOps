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
  RequireRoles,
} from '@/common/decorators/auth.decorators';
import { RolesGuard } from '@/common/guards/roles.guard';
import { WorkspaceScopeGuard } from '@/common/guards/workspace-scope.guard';
import { ROLES } from '@/infrastructure/database/schema';
import type {
  FocusSessionRecord,
  InterruptRequestRecord,
} from '../application/ports/firewall.repository.port';
import {
  CreateInterruptUseCase,
  EndFocusSessionUseCase,
  FlagAbuseUseCase,
  GetMyFocusStatusUseCase,
  ListInterruptsUseCase,
  ListMemberFocusStatusesUseCase,
  StartFocusSessionUseCase,
  UpdateInterruptStatusUseCase,
} from '../application/use-cases/firewall.use-cases';
import {
  CreateInterruptDto,
  EndFocusResponseDto,
  FlagAbuseResponseDto,
  InterruptRequestItemDto,
  ListInterruptsQueryDto,
  ListInterruptsResponseDto,
  MemberFocusStatusDto,
  MyFocusStatusResponseDto,
  StartFocusSessionDto,
} from './firewall.dto';

function serializeSession(session: FocusSessionRecord) {
  return {
    ...session,
    startsAt: session.startsAt.toISOString(),
    endsAt: session.endsAt.toISOString(),
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
  };
}

function serializeInterrupt(item: InterruptRequestRecord) {
  return {
    ...item,
    deliveredAt: item.deliveredAt ? item.deliveredAt.toISOString() : null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

@ApiTags('Firewall')
@ApiBearerAuth()
@UseGuards(WorkspaceScopeGuard, RolesGuard)
@Controller('workspaces/:workspaceId/firewall')
export class FirewallController {
  constructor(
    private readonly getMyFocusStatus: GetMyFocusStatusUseCase,
    private readonly listMemberFocusStatuses: ListMemberFocusStatusesUseCase,
    private readonly startFocusSession: StartFocusSessionUseCase,
    private readonly endFocusSession: EndFocusSessionUseCase,
    private readonly listInterruptsUseCase: ListInterruptsUseCase,
    private readonly createInterruptUseCase: CreateInterruptUseCase,
    private readonly updateInterruptStatus: UpdateInterruptStatusUseCase,
    private readonly flagAbuseUseCase: FlagAbuseUseCase,
  ) {}

  @Get('focus/me')
  @RequireRoles(...ROLES)
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiOperation({ summary: 'Get current user focus session & trust score' })
  @ApiResponse({ status: 200, type: MyFocusStatusResponseDto })
  async getMe(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const result = await this.getMyFocusStatus.execute(
      workspaceId,
      user.userId,
      String(req.id ?? 'req'),
    );
    return {
      status: result.status,
      session: result.session ? serializeSession(result.session) : null,
      queuedDigestCount: result.queuedDigestCount,
      trustScore: result.trustScore,
      overrideBlockedUntil: result.overrideBlockedUntil
        ? result.overrideBlockedUntil.toISOString()
        : null,
    };
  }

  @Get('focus/members')
  @RequireRoles(...ROLES)
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiOperation({ summary: 'List workspace members focus statuses' })
  @ApiResponse({ status: 200, type: [MemberFocusStatusDto] })
  async listMembers(@Param('workspaceId', ParseUUIDPipe) workspaceId: string) {
    const members = await this.listMemberFocusStatuses.execute(workspaceId);
    return members.map((m) => ({
      ...m,
      endsAt: m.endsAt ? m.endsAt.toISOString() : null,
      overrideBlockedUntil: m.overrideBlockedUntil
        ? m.overrideBlockedUntil.toISOString()
        : null,
    }));
  }

  @Post('focus/start')
  @HttpCode(HttpStatus.CREATED)
  @RequireRoles(...ROLES)
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiOperation({ summary: 'Start a Deep Work focus session (30/60/120/180m)' })
  @ApiResponse({ status: 201 })
  async startFocus(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: StartFocusSessionDto,
    @Req() req: Request,
  ) {
    const session = await this.startFocusSession.execute({
      workspaceId,
      userId: user.userId,
      durationMinutes: body.durationMinutes,
      dailyInterruptQuota: body.dailyInterruptQuota,
      requestId: String(req.id ?? 'req'),
    });
    return serializeSession(session);
  }

  @Post('focus/end')
  @HttpCode(HttpStatus.OK)
  @RequireRoles(...ROLES)
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiOperation({
    summary: 'End current Deep Work focus session and flush Digest Queue',
  })
  @ApiResponse({ status: 200, type: EndFocusResponseDto })
  async endFocus(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const result = await this.endFocusSession.execute({
      workspaceId,
      userId: user.userId,
      actorId: user.userId,
      requestId: String(req.id ?? 'req'),
    });
    return {
      ended: result.ended,
      flushedCount: result.flushedCount,
    };
  }

  @Get('interrupts')
  @RequireRoles(...ROLES)
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiOperation({ summary: 'List interrupt requests (incoming/outgoing)' })
  @ApiResponse({ status: 200, type: ListInterruptsResponseDto })
  async listInterrupts(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListInterruptsQueryDto,
    @Req() req: Request,
  ) {
    const result = await this.listInterruptsUseCase.execute(
      workspaceId,
      user.userId,
      query.direction,
      String(req.id ?? 'req'),
    );
    return {
      items: result.items.map(serializeInterrupt),
      queuedDigestCount: result.queuedDigestCount,
    };
  }

  @Post('interrupts')
  @HttpCode(HttpStatus.CREATED)
  @RequireRoles(...ROLES)
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiOperation({ summary: 'Send an interrupt request or emergency override' })
  @ApiResponse({ status: 201, type: InterruptRequestItemDto })
  async createInterrupt(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateInterruptDto,
    @Req() req: Request,
  ) {
    const created = await this.createInterruptUseCase.execute({
      workspaceId,
      senderId: user.userId,
      targetUserId: body.targetUserId,
      priority: body.priority,
      title: body.title,
      contextUrl: body.contextUrl ?? null,
      isOverride: body.isOverride,
      requestId: String(req.id ?? 'req'),
    });
    return serializeInterrupt(created);
  }

  @Post('interrupts/:id/acknowledge')
  @HttpCode(HttpStatus.OK)
  @RequireRoles(...ROLES)
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiOperation({ summary: 'Acknowledge a delivered interrupt request' })
  @ApiResponse({ status: 200, type: InterruptRequestItemDto })
  async acknowledgeInterrupt(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const updated = await this.updateInterruptStatus.execute({
      workspaceId,
      interruptId: id,
      targetUserId: user.userId,
      toStatus: 'ACKNOWLEDGED',
      requestId: String(req.id ?? 'req'),
    });
    return serializeInterrupt(updated);
  }

  @Post('interrupts/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @RequireRoles(...ROLES)
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiOperation({ summary: 'Resolve an interrupt request' })
  @ApiResponse({ status: 200, type: InterruptRequestItemDto })
  async resolveInterrupt(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const updated = await this.updateInterruptStatus.execute({
      workspaceId,
      interruptId: id,
      targetUserId: user.userId,
      toStatus: 'RESOLVED',
      requestId: String(req.id ?? 'req'),
    });
    return serializeInterrupt(updated);
  }

  @Post('interrupts/:id/flag-abuse')
  @HttpCode(HttpStatus.OK)
  @RequireRoles(...ROLES)
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiOperation({
    summary:
      'Flag an override interrupt for abuse (-25 sender trust score, 7d block if < 50)',
  })
  @ApiResponse({ status: 200, type: FlagAbuseResponseDto })
  async flagAbuse(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const result = await this.flagAbuseUseCase.execute({
      workspaceId,
      interruptId: id,
      targetUserId: user.userId,
      requestId: String(req.id ?? 'req'),
    });
    return {
      interrupt: serializeInterrupt(result.interrupt),
      nextTrustScore: result.nextTrustScore,
      overrideBlockedUntil: result.overrideBlockedUntil
        ? result.overrideBlockedUntil.toISOString()
        : null,
    };
  }
}

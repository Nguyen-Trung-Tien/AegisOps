import {
  Controller,
  type MessageEvent,
  Param,
  ParseUUIDPipe,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { filter, interval, map, merge, type Observable, Subject } from 'rxjs';
import { RequireRoles } from '@/common/decorators/auth.decorators';
import { RolesGuard } from '@/common/guards/roles.guard';
import { WorkspaceScopeGuard } from '@/common/guards/workspace-scope.guard';
import { ROLES } from '@/infrastructure/database/schema';
import {
  DOMAIN_EVENTS,
  type WorkspaceSseEvent,
} from '../domain/workspace-events.types';

@ApiTags('Events')
@ApiBearerAuth()
@UseGuards(WorkspaceScopeGuard, RolesGuard)
@Controller('workspaces/:workspaceId/events')
export class EventsController {
  private readonly stream$ = new Subject<WorkspaceSseEvent>();

  @OnEvent(DOMAIN_EVENTS.SSE_WORKSPACE)
  handleWorkspaceEvent(event: WorkspaceSseEvent): void {
    this.stream$.next(event);
  }

  @Sse('stream')
  @RequireRoles(...ROLES)
  @ApiParam({ name: 'workspaceId', type: 'string', format: 'uuid' })
  @ApiOperation({ summary: 'Subscribe to workspace SSE realtime events' })
  stream(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ): Observable<MessageEvent> {
    const events$ = this.stream$.pipe(
      filter((event) => event.workspaceId === workspaceId),
      map(
        (event): MessageEvent => ({
          type: event.type,
          data: {
            type: event.type,
            workspaceId: event.workspaceId,
            ...event.payload,
          },
        }),
      ),
    );

    const heartbeat$ = interval(25_000).pipe(
      map(
        (): MessageEvent => ({
          type: 'ping',
          data: { timestamp: new Date().toISOString() },
        }),
      ),
    );

    return merge(events$, heartbeat$);
  }
}

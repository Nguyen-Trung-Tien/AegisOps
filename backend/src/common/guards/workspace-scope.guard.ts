import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { RequestWithAuth } from '../decorators/auth.decorators';
import { ERROR_CODES } from '../errors/error-codes';
import { DomainException } from '../result/result';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '@/infrastructure/database/database.module';
import {
  workspaceMembers,
  workspaces,
} from '@/infrastructure/database/schema';

const uuidSchema = z.string().uuid();

@Injectable()
export class WorkspaceScopeGuard implements CanActivate {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const user = request.user;
    if (!user) {
      throw new DomainException({
        code: ERROR_CODES.AUTH_SESSION_REVOKED,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    const paramWorkspaceId = request.params['workspaceId'];
    const headerWorkspaceId = request.headers['x-workspace-id'];
    const rawWorkspaceId =
      typeof paramWorkspaceId === 'string'
        ? paramWorkspaceId
        : typeof headerWorkspaceId === 'string'
          ? headerWorkspaceId
          : undefined;

    const parsedId = uuidSchema.safeParse(rawWorkspaceId);
    if (!parsedId.success) {
      throw new DomainException({
        code: ERROR_CODES.WORKSPACE_ACCESS_DENIED,
        httpStatus: HttpStatus.FORBIDDEN,
      });
    }

    const [membership] = await this.db
      .select({
        memberId: workspaceMembers.id,
        workspaceId: workspaceMembers.workspaceId,
        role: workspaceMembers.role,
        trustScore: workspaceMembers.trustScore,
        overrideBlockedUntil: workspaceMembers.overrideBlockedUntil,
      })
      .from(workspaceMembers)
      .innerJoin(
        workspaces,
        eq(workspaceMembers.workspaceId, workspaces.id),
      )
      .where(
        and(
          eq(workspaceMembers.workspaceId, parsedId.data),
          eq(workspaceMembers.userId, user.userId),
          isNull(workspaces.deletedAt),
        ),
      )
      .limit(1);

    if (!membership) {
      throw new DomainException({
        code: ERROR_CODES.WORKSPACE_ACCESS_DENIED,
        httpStatus: HttpStatus.FORBIDDEN,
      });
    }

    request.workspaceContext = {
      workspaceId: membership.workspaceId,
      memberId: membership.memberId,
      role: membership.role,
      trustScore: membership.trustScore,
      overrideBlockedUntil: membership.overrideBlockedUntil,
    };

    return true;
  }
}

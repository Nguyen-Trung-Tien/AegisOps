import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import type { WorkspaceRole } from '@/infrastructure/database/schema';

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';

export interface AuthenticatedUser {
  readonly userId: string;
  readonly email: string;
  readonly sessionId: string;
}

export interface WorkspaceContext {
  readonly workspaceId: string;
  readonly memberId: string;
  readonly role: WorkspaceRole;
  readonly trustScore: number;
  readonly overrideBlockedUntil: Date | null;
}

export interface RequestWithAuth extends Request {
  user?: AuthenticatedUser;
  workspaceContext?: WorkspaceContext;
}

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const RequireRoles = (...roles: WorkspaceRole[]) =>
  SetMetadata(ROLES_KEY, roles);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<RequestWithAuth>();
    if (!request.user) {
      throw new Error('AuthenticatedUser missing on request');
    }
    return request.user;
  },
);

export const CurrentWorkspace = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): WorkspaceContext => {
    const request = ctx.switchToHttp().getRequest<RequestWithAuth>();
    if (!request.workspaceContext) {
      throw new Error('WorkspaceContext missing on request');
    }
    return request.workspaceContext;
  },
);

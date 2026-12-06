import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ROLES_KEY,
  type RequestWithAuth,
} from '../decorators/auth.decorators';
import { ERROR_CODES } from '../errors/error-codes';
import { DomainException } from '../result/result';
import type { WorkspaceRole } from '@/infrastructure/database/schema';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<
      WorkspaceRole[] | undefined
    >(ROLES_KEY, [context.getHandler(), context.getClass()]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const workspaceRole = request.workspaceContext?.role;

    if (!workspaceRole || !requiredRoles.includes(workspaceRole)) {
      throw new DomainException({
        code: ERROR_CODES.AUTH_FORBIDDEN_ROLE,
        httpStatus: HttpStatus.FORBIDDEN,
      });
    }

    return true;
  }
}

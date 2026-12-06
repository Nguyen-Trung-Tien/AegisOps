import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { and, eq, gt, isNull } from 'drizzle-orm';
import {
  IS_PUBLIC_KEY,
  type RequestWithAuth,
} from '../decorators/auth.decorators';
import { ERROR_CODES } from '../errors/error-codes';
import { DomainException } from '../result/result';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '@/infrastructure/database/database.module';
import { sessions } from '@/infrastructure/database/schema';

export interface JwtAccessPayload {
  sub: string;
  email: string;
  sid: string;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new DomainException({
        code: ERROR_CODES.AUTH_SESSION_REVOKED,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new DomainException({
        code: ERROR_CODES.AUTH_SESSION_REVOKED,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    let payload: JwtAccessPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
    } catch {
      throw new DomainException({
        code: ERROR_CODES.AUTH_SESSION_REVOKED,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    const [activeSession] = await this.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.id, payload.sid),
          eq(sessions.userId, payload.sub),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!activeSession) {
      throw new DomainException({
        code: ERROR_CODES.AUTH_SESSION_REVOKED,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    request.user = {
      userId: payload.sub,
      email: payload.email,
      sessionId: payload.sid,
    };

    return true;
  }
}

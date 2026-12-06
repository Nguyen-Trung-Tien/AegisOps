import { randomBytes } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { type DomainError, err, ok, type Result } from '@/common/result/result';
import {
  AUTH_REPOSITORY_PORT,
  type AuthRepositoryPort,
} from '../ports/auth.repository.port';
import { hashRefreshToken, parseDurationMs } from './login.use-case';

export interface RefreshTokenOutput {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly refreshExpiresAt: Date;
}

@Injectable()
export class RefreshTokenUseCase {
  constructor(
    @Inject(AUTH_REPOSITORY_PORT)
    private readonly authRepo: AuthRepositoryPort,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async execute(
    rawRefreshToken: string | undefined,
  ): Promise<Result<RefreshTokenOutput, DomainError>> {
    if (!rawRefreshToken) {
      return err({
        code: ERROR_CODES.AUTH_SESSION_REVOKED,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    const tokenHash = hashRefreshToken(rawRefreshToken);
    const session = await this.authRepo.findSessionByRefreshHash(tokenHash);

    if (!session) {
      return err({
        code: ERROR_CODES.AUTH_SESSION_REVOKED,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    if (session.revokedAt !== null || session.expiresAt <= new Date()) {
      // Potential refresh token reuse — revoke all active sessions for safety
      await this.authRepo.revokeAllUserSessions(session.userId);
      return err({
        code: ERROR_CODES.AUTH_SESSION_REVOKED,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    const user = await this.authRepo.findUserById(session.userId);
    if (!user) {
      return err({
        code: ERROR_CODES.AUTH_SESSION_REVOKED,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    const newRefreshToken = randomBytes(48).toString('base64url');
    const newRefreshHash = hashRefreshToken(newRefreshToken);
    const refreshTtl = this.configService.getOrThrow<string>(
      'JWT_REFRESH_EXPIRES_IN',
    );
    const newExpiresAt = new Date(Date.now() + parseDurationMs(refreshTtl));

    await this.authRepo.rotateSessionToken(
      session.id,
      newRefreshHash,
      newExpiresAt,
    );

    const accessToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        sid: session.id,
      },
      {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.configService.getOrThrow<string>(
          'JWT_ACCESS_EXPIRES_IN',
        ) as `${number}${'s' | 'm' | 'h' | 'd'}`,
      },
    );

    return ok({
      accessToken,
      refreshToken: newRefreshToken,
      refreshExpiresAt: newExpiresAt,
    });
  }
}

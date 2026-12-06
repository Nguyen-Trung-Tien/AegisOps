import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { verifySync } from 'otplib';
import { decryptSecret } from '@/common/crypto/aes-gcm';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { type DomainError, err, ok, type Result } from '@/common/result/result';
import type { AuthUserProfile } from '../../domain/auth.types';
import {
  AUTH_REPOSITORY_PORT,
  type AuthRepositoryPort,
} from '../ports/auth.repository.port';

export interface LoginCommand {
  readonly email: string;
  readonly password: string;
  readonly totpCode?: string;
  readonly userAgent: string | null;
  readonly ipAddress: string | null;
  readonly requestId: string;
}

export interface LoginOutput {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly refreshExpiresAt: Date;
  readonly user: AuthUserProfile;
}

export function hashRefreshToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function parseDurationMs(duration: string): number {
  const match = /^(\d+)([smhd])$/.exec(duration.trim());
  if (!match) {
    return 7 * 24 * 60 * 60 * 1000;
  }
  const value = Number(match[1]);
  const unit = match[2];
  switch (unit) {
    case 's':
      return value * 1000;
    case 'm':
      return value * 60 * 1000;
    case 'h':
      return value * 60 * 60 * 1000;
    case 'd':
      return value * 24 * 60 * 60 * 1000;
    default:
      return 7 * 24 * 60 * 60 * 1000;
  }
}

@Injectable()
export class LoginUseCase {
  constructor(
    @Inject(AUTH_REPOSITORY_PORT)
    private readonly authRepo: AuthRepositoryPort,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async execute(command: LoginCommand): Promise<Result<LoginOutput, DomainError>> {
    const normalizedEmail = command.email.trim().toLowerCase();
    const user = await this.authRepo.findUserByEmail(normalizedEmail);

    if (!user) {
      return err({
        code: ERROR_CODES.AUTH_INVALID_CREDENTIALS,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    const passwordValid = await argon2.verify(
      user.passwordHash,
      command.password,
    );
    if (!passwordValid) {
      return err({
        code: ERROR_CODES.AUTH_INVALID_CREDENTIALS,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    if (user.totpEnabled) {
      if (!command.totpCode) {
        return err({
          code: ERROR_CODES.AUTH_2FA_REQUIRED,
          httpStatus: HttpStatus.UNAUTHORIZED,
        });
      }
      const totpRecord = await this.authRepo.getUserTotp(user.id);
      if (!totpRecord?.totpSecretEncrypted) {
        return err({
          code: ERROR_CODES.AUTH_2FA_INVALID,
          httpStatus: HttpStatus.UNAUTHORIZED,
        });
      }
      const encryptionKey =
        this.configService.getOrThrow<string>('ENCRYPTION_KEY');
      const secret = decryptSecret(
        totpRecord.totpSecretEncrypted,
        encryptionKey,
      );
      const verification = verifySync({ secret, token: command.totpCode });
      if (!verification.valid) {
        return err({
          code: ERROR_CODES.AUTH_2FA_INVALID,
          httpStatus: HttpStatus.UNAUTHORIZED,
        });
      }
    }

    return this.issueSession(user, command);
  }

  /** Development-only passwordless switch for seeded demo accounts. */
  async executeDevSwitch(
    command: Omit<LoginCommand, 'password'>,
  ): Promise<Result<LoginOutput, DomainError>> {
    if (this.configService.get<string>('NODE_ENV') !== 'development') {
      return err({
        code: ERROR_CODES.AUTH_FORBIDDEN_ROLE,
        httpStatus: HttpStatus.FORBIDDEN,
      });
    }

    const normalizedEmail = command.email.trim().toLowerCase();
    const user = await this.authRepo.findUserByEmail(normalizedEmail);
    if (!user) {
      return err({
        code: ERROR_CODES.AUTH_INVALID_CREDENTIALS,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    return this.issueSession(user, command);
  }

  private async issueSession(
    user: NonNullable<Awaited<ReturnType<AuthRepositoryPort['findUserByEmail']>>>,
    command: Omit<LoginCommand, 'password'>,
  ): Promise<Result<LoginOutput, DomainError>> {

    const refreshToken = randomBytes(48).toString('base64url');
    const refreshTokenHash = hashRefreshToken(refreshToken);
    const refreshTtl = this.configService.getOrThrow<string>(
      'JWT_REFRESH_EXPIRES_IN',
    );
    const refreshExpiresAt = new Date(Date.now() + parseDurationMs(refreshTtl));

    const session = await this.authRepo.createSession({
      userId: user.id,
      refreshTokenHash,
      userAgent: command.userAgent,
      ipAddress: command.ipAddress,
      expiresAt: refreshExpiresAt,
    });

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

    const workspaces = await this.authRepo.listUserWorkspaces(user.id);
    const primaryWorkspace = workspaces[0];
    if (primaryWorkspace) {
      await this.authRepo.writeAuthAuditLog({
        workspaceId: primaryWorkspace.workspaceId,
        actorId: user.id,
        entityId: session.id,
        action: 'AUTH_LOGIN',
        afterState: { sessionId: session.id, ipAddress: command.ipAddress },
        requestId: command.requestId,
      });
    }

    return ok({
      accessToken,
      refreshToken,
      refreshExpiresAt,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        totpEnabled: user.totpEnabled,
        workspaces,
      },
    });
  }
}

import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type { UserFocusPreferences } from '../../domain/auth.types';
import {
  AUTH_REPOSITORY_PORT,
  type AuthRepositoryPort,
} from '../ports/auth.repository.port';
import { hashRefreshToken } from './login.use-case';

@Injectable()
export class ProfileUseCases {
  constructor(
    @Inject(AUTH_REPOSITORY_PORT)
    private readonly authRepo: AuthRepositoryPort,
  ) {}

  async listSessions(userId: string, currentRefreshToken?: string) {
    const currentHash = currentRefreshToken
      ? hashRefreshToken(currentRefreshToken)
      : null;
    const rows = await this.authRepo.listActiveSessions(userId);
    return rows.map((row) => ({
      id: row.id,
      userAgent: row.userAgent,
      ipAddress: row.ipAddress,
      expiresAt: row.expiresAt.toISOString(),
      createdAt: (row.createdAt ?? new Date()).toISOString(),
      isCurrent: currentHash !== null && row.refreshTokenHash === currentHash,
    }));
  }

  async revokeSession(userId: string, sessionId: string) {
    const revoked = await this.authRepo.revokeUserSession(userId, sessionId);
    if (!revoked) {
      throw new DomainException({
        httpStatus: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        params: { sessionId },
      });
    }
    return { revoked: true };
  }

  async getPreferences(userId: string): Promise<UserFocusPreferences> {
    const prefs = await this.authRepo.getUserPreferences(userId);
    if (!prefs) {
      throw new DomainException({
        httpStatus: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        params: { userId },
      });
    }
    return prefs;
  }

  async updatePreferences(
    userId: string,
    prefs: UserFocusPreferences,
  ): Promise<UserFocusPreferences> {
    return this.authRepo.updateUserPreferences(userId, prefs);
  }
}

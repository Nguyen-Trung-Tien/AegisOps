import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { beforeEach, describe, expect, it } from 'vitest';
import type {
  AuditAuthEventInput,
  AuthRepositoryPort,
  CreateSessionInput,
} from './ports/auth.repository.port';
import type {
  SessionEntity,
  UserEntity,
  WorkspaceMembershipSummary,
} from '../domain/auth.types';
import { LoginUseCase } from './use-cases/login.use-case';
import { LogoutUseCase } from './use-cases/logout.use-case';
import { RefreshTokenUseCase } from './use-cases/refresh-token.use-case';

class InMemoryAuthRepo implements AuthRepositoryPort {
  users: UserEntity[] = [];
  sessions: SessionEntity[] = [];
  audits: AuditAuthEventInput[] = [];
  workspaces: WorkspaceMembershipSummary[] = [
    {
      workspaceId: '00000000-0000-4000-8000-000000000001',
      workspaceSlug: 'aegisops-core',
      workspaceName: 'AegisOps Core',
      role: 'ADMIN_SECURITY',
      trustScore: 100,
      overrideBlockedUntil: null,
    },
  ];

  async findUserByEmail(email: string): Promise<UserEntity | null> {
    return this.users.find((u) => u.email === email) ?? null;
  }
  async findUserById(userId: string): Promise<UserEntity | null> {
    return this.users.find((u) => u.id === userId) ?? null;
  }
  async listUserWorkspaces(): Promise<WorkspaceMembershipSummary[]> {
    return this.workspaces;
  }
  async createSession(input: CreateSessionInput): Promise<SessionEntity> {
    const session: SessionEntity = {
      id: `sess-${this.sessions.length + 1}`,
      userId: input.userId,
      refreshTokenHash: input.refreshTokenHash,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
      expiresAt: input.expiresAt,
      revokedAt: null,
    };
    this.sessions.push(session);
    return session;
  }
  async findSessionByRefreshHash(hash: string): Promise<SessionEntity | null> {
    return this.sessions.find((s) => s.refreshTokenHash === hash) ?? null;
  }
  async rotateSessionToken(
    sessionId: string,
    newHash: string,
    newExpiresAt: Date,
  ): Promise<void> {
    const s = this.sessions.find((item) => item.id === sessionId);
    if (s) {
      Object.assign(s, { refreshTokenHash: newHash, expiresAt: newExpiresAt });
    }
  }
  async revokeSession(sessionId: string): Promise<void> {
    const s = this.sessions.find((item) => item.id === sessionId);
    if (s) {
      Object.assign(s, { revokedAt: new Date() });
    }
  }
  async revokeAllUserSessions(userId: string): Promise<void> {
    for (const s of this.sessions) {
      if (s.userId === userId && !s.revokedAt) {
        Object.assign(s, { revokedAt: new Date() });
      }
    }
  }
  async writeAuthAuditLog(input: AuditAuthEventInput): Promise<void> {
    this.audits.push(input);
  }
  async getUserTotp(userId: string) {
    const u = this.users.find((item) => item.id === userId);
    if (!u) return null;
    return {
      email: u.email,
      totpEnabled: u.totpEnabled,
      totpSecretEncrypted: null,
    };
  }
  async saveTotpSecret(): Promise<void> {}
  async enableTotp(): Promise<void> {}
  async listActiveSessions() {
    return this.sessions.filter((s) => !s.revokedAt);
  }
  async revokeUserSession(userId: string, sessionId: string) {
    const idx = this.sessions.findIndex(
      (x) => x.id === sessionId && x.userId === userId,
    );
    const current = idx >= 0 ? this.sessions[idx] : undefined;
    if (!current || current.revokedAt) return false;
    this.sessions[idx] = { ...current, revokedAt: new Date() };
    return true;
  }
  async getUserPreferences() {
    return { defaultFocusDurationMin: 60, defaultInterruptLimit: 2 };
  }
  async updateUserPreferences(
    _userId: string,
    prefs: { defaultFocusDurationMin: number; defaultInterruptLimit: number },
  ) {
    return prefs;
  }
}

describe('Auth Use Cases (Unit)', () => {
  let repo: InMemoryAuthRepo;
  let loginUseCase: LoginUseCase;
  let refreshUseCase: RefreshTokenUseCase;
  let logoutUseCase: LogoutUseCase;

  beforeEach(async () => {
    repo = new InMemoryAuthRepo();
    const passwordHash = await argon2.hash('ValidPassword123!', {
      type: argon2.argon2id,
    });
    repo.users.push({
      id: 'user-1',
      email: 'admin@aegisops.local',
      fullName: 'Admin',
      passwordHash,
      totpEnabled: false,
    });

    const jwtService = new JwtService({});
    const configService = new ConfigService({
      JWT_ACCESS_SECRET: 'a'.repeat(64),
      JWT_REFRESH_SECRET: 'b'.repeat(64),
      JWT_ACCESS_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '7d',
    });

    loginUseCase = new LoginUseCase(repo, jwtService, configService);
    refreshUseCase = new RefreshTokenUseCase(repo, jwtService, configService);
    logoutUseCase = new LogoutUseCase(repo);
  });

  it('logs in, rotates refresh token, and revokes on logout', async () => {
    const badLogin = await loginUseCase.execute({
      email: 'admin@aegisops.local',
      password: 'WrongPassword!',
      userAgent: null,
      ipAddress: null,
      requestId: 'req-1',
    });
    expect(badLogin.ok).toBe(false);
    if (!badLogin.ok) {
      expect(badLogin.error.code).toBe('AUTH_INVALID_CREDENTIALS');
    }

    const goodLogin = await loginUseCase.execute({
      email: 'admin@aegisops.local',
      password: 'ValidPassword123!',
      userAgent: 'vitest',
      ipAddress: '127.0.0.1',
      requestId: 'req-2',
    });
    expect(goodLogin.ok).toBe(true);
    if (!goodLogin.ok) return;

    const firstRefresh = goodLogin.value.refreshToken;
    const rotated = await refreshUseCase.execute(firstRefresh);
    expect(rotated.ok).toBe(true);
    if (!rotated.ok) return;

    // Reusing old refresh token fails
    const reuse = await refreshUseCase.execute(firstRefresh);
    expect(reuse.ok).toBe(false);
    if (!reuse.ok) {
      expect(reuse.error.code).toBe('AUTH_SESSION_REVOKED');
    }

    await logoutUseCase.execute({
      userId: 'user-1',
      sessionId: 'sess-1',
      requestId: 'req-3',
    });
    expect(repo.sessions[0]?.revokedAt).not.toBeNull();
    expect(repo.audits.length).toBe(2);
  });
});

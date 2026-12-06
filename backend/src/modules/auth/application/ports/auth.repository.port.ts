import type {
  SessionEntity,
  UserEntity,
  UserFocusPreferences,
  WorkspaceMembershipSummary,
} from '../../domain/auth.types';

export const AUTH_REPOSITORY_PORT = Symbol('AUTH_REPOSITORY_PORT');

export interface CreateSessionInput {
  readonly userId: string;
  readonly refreshTokenHash: string;
  readonly userAgent: string | null;
  readonly ipAddress: string | null;
  readonly expiresAt: Date;
}

export interface AuditAuthEventInput {
  readonly workspaceId: string;
  readonly actorId: string;
  readonly entityId: string;
  readonly action: string;
  readonly afterState: Record<string, unknown> | null;
  readonly requestId: string;
}

export interface AuthRepositoryPort {
  findUserByEmail(email: string): Promise<UserEntity | null>;
  findUserById(userId: string): Promise<UserEntity | null>;
  listUserWorkspaces(userId: string): Promise<WorkspaceMembershipSummary[]>;
  createSession(input: CreateSessionInput): Promise<SessionEntity>;
  findSessionByRefreshHash(refreshTokenHash: string): Promise<SessionEntity | null>;
  rotateSessionToken(
    sessionId: string,
    newRefreshTokenHash: string,
    newExpiresAt: Date,
  ): Promise<void>;
  revokeSession(sessionId: string): Promise<void>;
  revokeAllUserSessions(userId: string): Promise<void>;
  writeAuthAuditLog(input: AuditAuthEventInput): Promise<void>;
  getUserTotp(userId: string): Promise<{
    email: string;
    totpEnabled: boolean;
    totpSecretEncrypted: string | null;
  } | null>;
  saveTotpSecret(userId: string, encryptedSecret: string): Promise<void>;
  enableTotp(userId: string): Promise<void>;
  listActiveSessions(userId: string): Promise<SessionEntity[]>;
  revokeUserSession(userId: string, sessionId: string): Promise<boolean>;
  getUserPreferences(userId: string): Promise<UserFocusPreferences | null>;
  updateUserPreferences(
    userId: string,
    prefs: UserFocusPreferences,
  ): Promise<UserFocusPreferences>;
}

import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '@/infrastructure/database/database.module';
import {
  auditLogs,
  sessions,
  users,
  workspaceMembers,
  workspaces,
} from '@/infrastructure/database/schema';
import type {
  AuditAuthEventInput,
  AuthRepositoryPort,
  CreateSessionInput,
} from '../application/ports/auth.repository.port';
import type {
  SessionEntity,
  UserEntity,
  WorkspaceMembershipSummary,
} from '../domain/auth.types';

@Injectable()
export class DrizzleAuthRepository implements AuthRepositoryPort {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async findUserByEmail(email: string): Promise<UserEntity | null> {
    const [row] = await this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        passwordHash: users.passwordHash,
        totpEnabled: users.totpEnabled,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    return row ?? null;
  }

  async findUserById(userId: string): Promise<UserEntity | null> {
    const [row] = await this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        passwordHash: users.passwordHash,
        totpEnabled: users.totpEnabled,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return row ?? null;
  }

  async listUserWorkspaces(
    userId: string,
  ): Promise<WorkspaceMembershipSummary[]> {
    return this.db
      .select({
        workspaceId: workspaces.id,
        workspaceSlug: workspaces.slug,
        workspaceName: workspaces.name,
        role: workspaceMembers.role,
        trustScore: workspaceMembers.trustScore,
        overrideBlockedUntil: workspaceMembers.overrideBlockedUntil,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
      .where(
        and(
          eq(workspaceMembers.userId, userId),
          isNull(workspaces.deletedAt),
        ),
      );
  }

  async createSession(input: CreateSessionInput): Promise<SessionEntity> {
    const [row] = await this.db
      .insert(sessions)
      .values({
        userId: input.userId,
        refreshTokenHash: input.refreshTokenHash,
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
        expiresAt: input.expiresAt,
      })
      .returning({
        id: sessions.id,
        userId: sessions.userId,
        refreshTokenHash: sessions.refreshTokenHash,
        userAgent: sessions.userAgent,
        ipAddress: sessions.ipAddress,
        expiresAt: sessions.expiresAt,
        revokedAt: sessions.revokedAt,
      });

    if (!row) {
      throw new Error('Failed to create session');
    }
    return row;
  }

  async findSessionByRefreshHash(
    refreshTokenHash: string,
  ): Promise<SessionEntity | null> {
    const [row] = await this.db
      .select({
        id: sessions.id,
        userId: sessions.userId,
        refreshTokenHash: sessions.refreshTokenHash,
        userAgent: sessions.userAgent,
        ipAddress: sessions.ipAddress,
        expiresAt: sessions.expiresAt,
        revokedAt: sessions.revokedAt,
      })
      .from(sessions)
      .where(eq(sessions.refreshTokenHash, refreshTokenHash))
      .limit(1);

    return row ?? null;
  }

  async rotateSessionToken(
    sessionId: string,
    newRefreshTokenHash: string,
    newExpiresAt: Date,
  ): Promise<void> {
    await this.db
      .update(sessions)
      .set({
        refreshTokenHash: newRefreshTokenHash,
        expiresAt: newExpiresAt,
      })
      .where(eq(sessions.id, sessionId));
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.id, sessionId));
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  }

  async writeAuthAuditLog(input: AuditAuthEventInput): Promise<void> {
    await this.db.insert(auditLogs).values({
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      entityType: 'sessions',
      entityId: input.entityId,
      action: input.action,
      beforeState: null,
      afterState: input.afterState,
      requestId: input.requestId,
    });
  }

  async getUserTotp(userId: string): Promise<{
    email: string;
    totpEnabled: boolean;
    totpSecretEncrypted: string | null;
  } | null> {
    const [row] = await this.db
      .select({
        email: users.email,
        totpEnabled: users.totpEnabled,
        totpSecretEncrypted: users.totpSecretEncrypted,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return row ?? null;
  }

  async saveTotpSecret(userId: string, encryptedSecret: string): Promise<void> {
    await this.db
      .update(users)
      .set({
        totpSecretEncrypted: encryptedSecret,
        totpEnabled: false,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  }

  async enableTotp(userId: string): Promise<void> {
    await this.db
      .update(users)
      .set({
        totpEnabled: true,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  }
}

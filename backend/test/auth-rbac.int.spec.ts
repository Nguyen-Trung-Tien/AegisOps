import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { eq } from 'drizzle-orm';
import RedisMock from 'ioredis-mock';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '@/app.module';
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
import { REDIS_CLIENT } from '@/infrastructure/redis/redis.module';

describe('Auth, Refresh Rotation, Logout & Anti-IDOR Integration', () => {
  let app: INestApplication;
  let db: DrizzleDb;

  const testRunId = randomUUID().slice(0, 8);
  const testPassword = `TestPass_${testRunId}!`;
  const userEmail = `int-user-${testRunId}@aegisops.local`;

  let userId = '';
  let ownWorkspaceId = '';
  let otherWorkspaceId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(REDIS_CLIENT)
      .useValue(new RedisMock())
      .compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['health'] });
    await app.init();

    db = app.get<DrizzleDb>(DRIZZLE_DB);

    // Create two isolated workspaces and one user who only belongs to ownWorkspaceId
    const [wsOwn] = await db
      .insert(workspaces)
      .values({
        slug: `ws-own-${testRunId}`,
        name: `Own Workspace ${testRunId}`,
      })
      .returning();
    const [wsOther] = await db
      .insert(workspaces)
      .values({
        slug: `ws-other-${testRunId}`,
        name: `Other Workspace ${testRunId}`,
      })
      .returning();

    if (!wsOwn || !wsOther) {
      throw new Error('Failed to insert test workspaces');
    }
    ownWorkspaceId = wsOwn.id;
    otherWorkspaceId = wsOther.id;

    const passwordHash = await argon2.hash(testPassword, {
      type: argon2.argon2id,
    });
    const [createdUser] = await db
      .insert(users)
      .values({
        email: userEmail,
        fullName: 'Integration Test User',
        passwordHash,
      })
      .returning();

    if (!createdUser) {
      throw new Error('Failed to insert test user');
    }
    userId = createdUser.id;

    await db.insert(workspaceMembers).values({
      workspaceId: ownWorkspaceId,
      userId,
      role: 'DEVELOPER',
      trustScore: 100,
    });
  });

  afterAll(async () => {
    if (db && userId) {
      await db.delete(auditLogs).where(eq(auditLogs.actorId, userId));
      await db.delete(sessions).where(eq(sessions.userId, userId));
      await db
        .delete(workspaceMembers)
        .where(eq(workspaceMembers.userId, userId));
      await db.delete(users).where(eq(users.id, userId));
    }
    if (db && ownWorkspaceId) {
      await db.delete(workspaces).where(eq(workspaces.id, ownWorkspaceId));
    }
    if (db && otherWorkspaceId) {
      await db.delete(workspaces).where(eq(workspaces.id, otherWorkspaceId));
    }
    if (app) {
      await app.close();
    }
  });

  it('rejects invalid credentials with 401 AUTH_INVALID_CREDENTIALS', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: userEmail, password: 'WrongPassword123!' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('AUTH_INVALID_CREDENTIALS');
  });

  it('logs in, rotates refresh cookie, blocks IDOR cross-workspace, and revokes on logout', async () => {
    // 1. Login
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: userEmail, password: testPassword });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.success).toBe(true);
    expect(typeof loginRes.body.data.accessToken).toBe('string');
    expect(loginRes.body.data.user.email).toBe(userEmail);

    const initialAccessToken = loginRes.body.data.accessToken as string;
    const setCookies = loginRes.headers['set-cookie'];
    expect(Array.isArray(setCookies)).toBe(true);
    const initialCookie = (setCookies as unknown as string[]).find((c) =>
      c.startsWith('aegisops_refresh_token='),
    );
    expect(initialCookie).toBeDefined();

    // 2. Allowed workspace access
    const ownMembersRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ownWorkspaceId}/members`)
      .set('Authorization', `Bearer ${initialAccessToken}`);

    expect(ownMembersRes.status).toBe(200);
    expect(ownMembersRes.body.success).toBe(true);
    expect(ownMembersRes.body.data.length).toBe(1);

    // 3. Cross-workspace IDOR blocked (403 WORKSPACE_ACCESS_DENIED)
    const idorRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${otherWorkspaceId}/members`)
      .set('Authorization', `Bearer ${initialAccessToken}`);

    expect(idorRes.status).toBe(403);
    expect(idorRes.body.success).toBe(false);
    expect(idorRes.body.error.code).toBe('WORKSPACE_ACCESS_DENIED');

    // 4. Refresh rotation issues new cookie & new accessToken
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', [initialCookie as string]);

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.success).toBe(true);
    const rotatedAccessToken = refreshRes.body.data.accessToken as string;
    expect(typeof rotatedAccessToken).toBe('string');

    const rotatedCookies = refreshRes.headers['set-cookie'] as unknown as string[];
    const rotatedCookie = rotatedCookies.find((c) =>
      c.startsWith('aegisops_refresh_token='),
    );
    expect(rotatedCookie).toBeDefined();
    expect(rotatedCookie).not.toBe(initialCookie);

    // Reusing old refresh token must fail with 401 AUTH_SESSION_REVOKED
    const reuseRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', [initialCookie as string]);

    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.error.code).toBe('AUTH_SESSION_REVOKED');

    // 5. Logout revokes session
    const logoutRes = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${rotatedAccessToken}`);

    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data.loggedOut).toBe(true);

    // Subsequent /auth/me with revoked session token must fail 401
    const meAfterLogout = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${rotatedAccessToken}`);

    expect(meAfterLogout.status).toBe(401);
    expect(meAfterLogout.body.error.code).toBe('AUTH_SESSION_REVOKED');
  });
});

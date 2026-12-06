import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, or, sql } from 'drizzle-orm';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '@/infrastructure/database/database.module';
import {
  auditLogs,
  focusSessions,
  interruptRequests,
  users,
  workspaceMembers,
} from '@/infrastructure/database/schema';
import {
  canTransitionInterruptStatus,
  computeTrustScorePenalty,
} from '../domain/firewall.logic';
import type {
  EndFocusResult,
  FirewallRepositoryPort,
  FlagAbuseResult,
  FocusSessionRecord,
  InterruptRequestRecord,
  MemberFocusStatusRecord,
  MemberTrustInfo,
} from '../application/ports/firewall.repository.port';

@Injectable()
export class DrizzleFirewallRepository implements FirewallRepositoryPort {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async getActiveFocusSession(
    workspaceId: string,
    userId: string,
  ): Promise<FocusSessionRecord | null> {
    const [row] = await this.db
      .select()
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.workspaceId, workspaceId),
          eq(focusSessions.userId, userId),
          eq(focusSessions.status, 'IN_FLOW'),
        ),
      )
      .orderBy(desc(focusSessions.startsAt))
      .limit(1);
    return row ?? null;
  }

  async getMemberTrustInfo(
    workspaceId: string,
    userId: string,
  ): Promise<MemberTrustInfo | null> {
    const [row] = await this.db
      .select({
        userId: users.id,
        email: users.email,
        fullName: users.fullName,
        trustScore: workspaceMembers.trustScore,
        overrideBlockedUntil: workspaceMembers.overrideBlockedUntil,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, userId),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async countQueuedDigest(
    workspaceId: string,
    userId: string,
  ): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(interruptRequests)
      .where(
        and(
          eq(interruptRequests.workspaceId, workspaceId),
          eq(interruptRequests.targetUserId, userId),
          eq(interruptRequests.status, 'QUEUED_FOR_DIGEST'),
        ),
      );
    return row?.count ?? 0;
  }

  async listMemberFocusStatuses(
    workspaceId: string,
  ): Promise<MemberFocusStatusRecord[]> {
    const now = new Date();
    const members = await this.db
      .select({
        userId: users.id,
        email: users.email,
        fullName: users.fullName,
        role: workspaceMembers.role,
        trustScore: workspaceMembers.trustScore,
        overrideBlockedUntil: workspaceMembers.overrideBlockedUntil,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(workspaceMembers.workspaceId, workspaceId));

    const activeSessions = await this.db
      .select()
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.workspaceId, workspaceId),
          eq(focusSessions.status, 'IN_FLOW'),
          gt(focusSessions.endsAt, now),
        ),
      );

    const sessionByUser = new Map<string, FocusSessionRecord>();
    for (const s of activeSessions) {
      if (!sessionByUser.has(s.userId)) {
        sessionByUser.set(s.userId, s);
      }
    }

    return members.map((m) => {
      const session = sessionByUser.get(m.userId);
      return {
        ...m,
        status: session ? 'IN_FLOW' : 'AVAILABLE',
        endsAt: session ? session.endsAt : null,
      };
    });
  }

  async startFocusSession(input: {
    workspaceId: string;
    userId: string;
    startsAt: Date;
    endsAt: Date;
    dailyInterruptQuota: number;
    requestId: string;
  }): Promise<{ session: FocusSessionRecord; closedSessionId: string | null }> {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(focusSessions)
        .where(
          and(
            eq(focusSessions.workspaceId, input.workspaceId),
            eq(focusSessions.userId, input.userId),
            eq(focusSessions.status, 'IN_FLOW'),
          ),
        )
        .limit(1);

      let closedSessionId: string | null = null;
      if (existing) {
        await tx
          .update(focusSessions)
          .set({
            status: 'AVAILABLE',
            updatedAt: new Date(),
          })
          .where(eq(focusSessions.id, existing.id));
        closedSessionId = existing.id;
      }

      const [created] = await tx
        .insert(focusSessions)
        .values({
          workspaceId: input.workspaceId,
          userId: input.userId,
          status: 'IN_FLOW',
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          dailyInterruptQuota: input.dailyInterruptQuota,
          usedInterrupts: 0,
        })
        .returning();

      if (!created) {
        throw new DomainException({
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
          httpStatus: HttpStatus.INTERNAL_SERVER_ERROR,
        });
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.userId,
        entityType: 'focus_sessions',
        entityId: created.id,
        action: 'FOCUS_SESSION_STARTED',
        beforeState: existing ? { status: existing.status } : null,
        afterState: {
          status: created.status,
          startsAt: created.startsAt,
          endsAt: created.endsAt,
        },
        requestId: input.requestId,
      });

      return { session: created, closedSessionId };
    });
  }

  async endFocusSession(input: {
    workspaceId: string;
    userId: string;
    sessionId?: string;
    actorId: string | null;
    requestId: string;
  }): Promise<EndFocusResult> {
    return this.db.transaction(async (tx) => {
      const conditions = [
        eq(focusSessions.workspaceId, input.workspaceId),
        eq(focusSessions.userId, input.userId),
        eq(focusSessions.status, 'IN_FLOW'),
      ];
      if (input.sessionId) {
        conditions.push(eq(focusSessions.id, input.sessionId));
      }

      const [session] = await tx
        .select()
        .from(focusSessions)
        .where(and(...conditions))
        .limit(1);

      if (!session) {
        return {
          session: null,
          flushedInterrupts: [],
          userEmail: '',
          userFullName: '',
        };
      }

      const now = new Date();
      const [updatedSession] = await tx
        .update(focusSessions)
        .set({
          status: 'AVAILABLE',
          updatedAt: now,
        })
        .where(
          and(
            eq(focusSessions.id, session.id),
            eq(focusSessions.status, 'IN_FLOW'),
          ),
        )
        .returning();

      if (!updatedSession) {
        return {
          session: null,
          flushedInterrupts: [],
          userEmail: '',
          userFullName: '',
        };
      }

      const flushedRows = await tx
        .update(interruptRequests)
        .set({
          status: 'DELIVERED',
          deliveredAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(interruptRequests.workspaceId, input.workspaceId),
            eq(interruptRequests.targetUserId, input.userId),
            eq(interruptRequests.status, 'QUEUED_FOR_DIGEST'),
          ),
        )
        .returning();

      const flushedInterrupts = await this.hydrateInterrupts(
        tx,
        flushedRows.map((r) => r.id),
      );

      const [userRow] = await tx
        .select({ email: users.email, fullName: users.fullName })
        .from(users)
        .where(eq(users.id, input.userId))
        .limit(1);

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        entityType: 'focus_sessions',
        entityId: updatedSession.id,
        action: 'FOCUS_SESSION_ENDED',
        beforeState: { status: 'IN_FLOW' },
        afterState: {
          status: 'AVAILABLE',
          flushedDigestCount: flushedInterrupts.length,
        },
        requestId: input.requestId,
      });

      return {
        session: updatedSession,
        flushedInterrupts,
        userEmail: userRow?.email ?? '',
        userFullName: userRow?.fullName ?? '',
      };
    });
  }

  async listInterrupts(
    workspaceId: string,
    userId: string,
    direction: 'incoming' | 'outgoing' | 'all',
  ): Promise<InterruptRequestRecord[]> {
    const dirFilter =
      direction === 'incoming'
        ? eq(interruptRequests.targetUserId, userId)
        : direction === 'outgoing'
          ? eq(interruptRequests.senderId, userId)
          : or(
              eq(interruptRequests.targetUserId, userId),
              eq(interruptRequests.senderId, userId),
            );

    const rows = await this.db
      .select({ id: interruptRequests.id })
      .from(interruptRequests)
      .where(and(eq(interruptRequests.workspaceId, workspaceId), dirFilter))
      .orderBy(desc(interruptRequests.createdAt));

    return this.hydrateInterrupts(
      this.db,
      rows.map((r) => r.id),
    );
  }

  async createInterrupt(input: {
    workspaceId: string;
    senderId: string;
    targetUserId: string;
    priority: InterruptRequestRecord['priority'];
    title: string;
    contextUrl: string | null;
    isOverride: boolean;
    status: 'QUEUED_FOR_DIGEST' | 'DELIVERED';
    deliveredAt: Date | null;
    activeSessionIdToIncrement: string | null;
    requestId: string;
  }): Promise<InterruptRequestRecord> {
    const createdId = await this.db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(interruptRequests)
        .values({
          workspaceId: input.workspaceId,
          senderId: input.senderId,
          targetUserId: input.targetUserId,
          priority: input.priority,
          title: input.title,
          contextUrl: input.contextUrl,
          isOverride: input.isOverride,
          status: input.status,
          deliveredAt: input.deliveredAt,
        })
        .returning();

      if (!inserted) {
        throw new DomainException({
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
          httpStatus: HttpStatus.INTERNAL_SERVER_ERROR,
        });
      }

      if (input.activeSessionIdToIncrement) {
        await tx
          .update(focusSessions)
          .set({
            usedInterrupts: sql`${focusSessions.usedInterrupts} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(focusSessions.id, input.activeSessionIdToIncrement));
      }

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.senderId,
        entityType: 'interrupt_requests',
        entityId: inserted.id,
        action: input.isOverride
          ? 'INTERRUPT_OVERRIDE_DELIVERED'
          : input.status === 'QUEUED_FOR_DIGEST'
            ? 'INTERRUPT_QUEUED_FOR_DIGEST'
            : 'INTERRUPT_DELIVERED',
        beforeState: null,
        afterState: {
          priority: inserted.priority,
          isOverride: inserted.isOverride,
          status: inserted.status,
          targetUserId: inserted.targetUserId,
        },
        requestId: input.requestId,
      });

      return inserted.id;
    });

    const [hydrated] = await this.hydrateInterrupts(this.db, [createdId]);
    if (!hydrated) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
      });
    }
    return hydrated;
  }

  async updateInterruptStatus(input: {
    workspaceId: string;
    interruptId: string;
    targetUserId: string;
    toStatus: 'ACKNOWLEDGED' | 'RESOLVED';
    requestId: string;
  }): Promise<InterruptRequestRecord> {
    await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(interruptRequests)
        .where(
          and(
            eq(interruptRequests.id, input.interruptId),
            eq(interruptRequests.workspaceId, input.workspaceId),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new DomainException({
          code: ERROR_CODES.NOT_FOUND,
          httpStatus: HttpStatus.NOT_FOUND,
        });
      }

      if (existing.targetUserId !== input.targetUserId) {
        throw new DomainException({
          code: ERROR_CODES.AUTH_FORBIDDEN_ROLE,
          httpStatus: HttpStatus.FORBIDDEN,
        });
      }

      if (!canTransitionInterruptStatus(existing.status, input.toStatus)) {
        throw new DomainException({
          code: ERROR_CODES.FIREWALL_INVALID_TRANSITION,
          httpStatus: HttpStatus.CONFLICT,
        });
      }

      await tx
        .update(interruptRequests)
        .set({
          status: input.toStatus,
          updatedAt: new Date(),
        })
        .where(eq(interruptRequests.id, existing.id));

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.targetUserId,
        entityType: 'interrupt_requests',
        entityId: existing.id,
        action: `INTERRUPT_${input.toStatus}`,
        beforeState: { status: existing.status },
        afterState: { status: input.toStatus },
        requestId: input.requestId,
      });
    });

    const [hydrated] = await this.hydrateInterrupts(this.db, [
      input.interruptId,
    ]);
    if (!hydrated) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
      });
    }
    return hydrated;
  }

  async flagAbuse(input: {
    workspaceId: string;
    interruptId: string;
    targetUserId: string;
    requestId: string;
  }): Promise<FlagAbuseResult> {
    const result = await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(interruptRequests)
        .where(
          and(
            eq(interruptRequests.id, input.interruptId),
            eq(interruptRequests.workspaceId, input.workspaceId),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new DomainException({
          code: ERROR_CODES.NOT_FOUND,
          httpStatus: HttpStatus.NOT_FOUND,
        });
      }

      if (existing.targetUserId !== input.targetUserId) {
        throw new DomainException({
          code: ERROR_CODES.AUTH_FORBIDDEN_ROLE,
          httpStatus: HttpStatus.FORBIDDEN,
        });
      }

      if (!existing.isOverride) {
        throw new DomainException({
          code: ERROR_CODES.FIREWALL_INVALID_TRANSITION,
          httpStatus: HttpStatus.CONFLICT,
        });
      }

      const now = new Date();
      const updatedRows = await tx
        .update(interruptRequests)
        .set({
          abuseFlagged: true,
          status: 'RESOLVED',
          updatedAt: now,
        })
        .where(
          and(
            eq(interruptRequests.id, existing.id),
            eq(interruptRequests.abuseFlagged, false),
          ),
        )
        .returning();

      if (updatedRows.length === 0) {
        throw new DomainException({
          code: ERROR_CODES.FIREWALL_ALREADY_FLAGGED,
          httpStatus: HttpStatus.CONFLICT,
        });
      }

      const [senderMember] = await tx
        .select()
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, input.workspaceId),
            eq(workspaceMembers.userId, existing.senderId),
          ),
        )
        .limit(1);

      const previousScore = senderMember?.trustScore ?? 100;
      const penalty = computeTrustScorePenalty(previousScore, now);

      await tx
        .update(workspaceMembers)
        .set({
          trustScore: penalty.nextTrustScore,
          overrideBlockedUntil:
            penalty.overrideBlockedUntil ??
            senderMember?.overrideBlockedUntil ??
            null,
          updatedAt: now,
        })
        .where(
          and(
            eq(workspaceMembers.workspaceId, input.workspaceId),
            eq(workspaceMembers.userId, existing.senderId),
          ),
        );

      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        actorId: input.targetUserId,
        entityType: 'interrupt_requests',
        entityId: existing.id,
        action: 'INTERRUPT_ABUSE_FLAGGED',
        beforeState: {
          abuseFlagged: false,
          senderTrustScore: previousScore,
        },
        afterState: {
          abuseFlagged: true,
          senderId: existing.senderId,
          senderTrustScore: penalty.nextTrustScore,
          overrideBlockedUntil: penalty.overrideBlockedUntil,
        },
        requestId: input.requestId,
      });

      return {
        nextTrustScore: penalty.nextTrustScore,
        overrideBlockedUntil:
          penalty.overrideBlockedUntil ??
          senderMember?.overrideBlockedUntil ??
          null,
      };
    });

    const [interrupt] = await this.hydrateInterrupts(this.db, [
      input.interruptId,
    ]);
    if (!interrupt) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
      });
    }
    return {
      interrupt,
      nextTrustScore: result.nextTrustScore,
      overrideBlockedUntil: result.overrideBlockedUntil,
    };
  }

  private async hydrateInterrupts(
    dbOrTx: Pick<DrizzleDb, 'select'>,
    ids: string[],
  ): Promise<InterruptRequestRecord[]> {
    if (ids.length === 0) return [];

    const rows = await dbOrTx
      .select()
      .from(interruptRequests)
      .where(
        sql`${interruptRequests.id} IN (${sql.join(
          ids.map((id) => sql`${id}`),
          sql`, `,
        )})`,
      )
      .orderBy(desc(interruptRequests.createdAt));

    const userIds = Array.from(
      new Set(rows.flatMap((r) => [r.senderId, r.targetUserId])),
    );

    const userRows =
      userIds.length > 0
        ? await dbOrTx
            .select({
              id: users.id,
              fullName: users.fullName,
              email: users.email,
            })
            .from(users)
            .where(
              sql`${users.id} IN (${sql.join(
                userIds.map((id) => sql`${id}`),
                sql`, `,
              )})`,
            )
        : [];

    const userMap = new Map(userRows.map((u) => [u.id, u]));

    return rows.map((row) => {
      const sender = userMap.get(row.senderId);
      const target = userMap.get(row.targetUserId);
      return {
        id: row.id,
        workspaceId: row.workspaceId,
        senderId: row.senderId,
        senderName: sender?.fullName ?? 'Unknown',
        senderEmail: sender?.email ?? '',
        targetUserId: row.targetUserId,
        targetName: target?.fullName ?? 'Unknown',
        targetEmail: target?.email ?? '',
        priority: row.priority,
        title: row.title,
        contextUrl: row.contextUrl,
        isOverride: row.isOverride,
        status: row.status,
        abuseFlagged: row.abuseFlagged,
        deliveredAt: row.deliveredAt,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    });
  }
}

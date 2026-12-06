import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '@/infrastructure/database/database.module';
import {
  auditLogs,
  users,
  workspaceMembers,
  workspacePolicies,
  workspaces,
  type WorkspaceRole,
} from '@/infrastructure/database/schema';
import type { WorkspacesRepositoryPort } from '../application/ports/workspaces.repository.port';
import type {
  WorkspaceMemberItem,
  WorkspacePolicyRecord,
  WorkspaceSummary,
} from '../domain/workspace.types';

@Injectable()
export class DrizzleWorkspacesRepository implements WorkspacesRepositoryPort {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async listWorkspacesForUser(userId: string): Promise<WorkspaceSummary[]> {
    return this.db
      .select({
        id: workspaces.id,
        slug: workspaces.slug,
        name: workspaces.name,
        role: workspaceMembers.role,
        trustScore: workspaceMembers.trustScore,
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

  async listMembersByWorkspace(
    workspaceId: string,
  ): Promise<WorkspaceMemberItem[]> {
    return this.db
      .select({
        memberId: workspaceMembers.id,
        userId: users.id,
        email: users.email,
        fullName: users.fullName,
        totpEnabled: users.totpEnabled,
        role: workspaceMembers.role,
        trustScore: workspaceMembers.trustScore,
        overrideBlockedUntil: workspaceMembers.overrideBlockedUntil,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(workspaceMembers.workspaceId, workspaceId));
  }

  async addMemberByEmail(input: {
    workspaceId: string;
    email: string;
    role: WorkspaceRole;
    actorId: string;
    requestId: string;
  }): Promise<WorkspaceMemberItem | 'USER_NOT_FOUND' | 'ALREADY_MEMBER'> {
    const [user] = await this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        totpEnabled: users.totpEnabled,
      })
      .from(users)
      .where(eq(users.email, input.email.trim().toLowerCase()))
      .limit(1);

    if (!user) return 'USER_NOT_FOUND';

    const [existing] = await this.db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, input.workspaceId),
          eq(workspaceMembers.userId, user.id),
        ),
      )
      .limit(1);

    if (existing) return 'ALREADY_MEMBER';

    const [inserted] = await this.db
      .insert(workspaceMembers)
      .values({
        workspaceId: input.workspaceId,
        userId: user.id,
        role: input.role,
        trustScore: 100,
      })
      .returning();

    if (!inserted) {
      throw new Error('Failed to insert workspace member');
    }

    await this.db.insert(auditLogs).values({
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      entityType: 'workspace_members',
      entityId: inserted.id,
      action: 'MEMBER_ADDED',
      beforeState: null,
      afterState: { email: user.email, role: input.role },
      requestId: input.requestId,
    });

    return {
      memberId: inserted.id,
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      totpEnabled: user.totpEnabled,
      role: inserted.role,
      trustScore: inserted.trustScore,
      overrideBlockedUntil: inserted.overrideBlockedUntil,
    };
  }

  async updateMemberRole(input: {
    workspaceId: string;
    memberId: string;
    role: WorkspaceRole;
    actorId: string;
    requestId: string;
  }): Promise<WorkspaceMemberItem | null> {
    const [existing] = await this.db
      .select()
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.id, input.memberId),
          eq(workspaceMembers.workspaceId, input.workspaceId),
        ),
      )
      .limit(1);
    if (!existing) return null;

    const [updated] = await this.db
      .update(workspaceMembers)
      .set({ role: input.role, updatedAt: new Date() })
      .where(eq(workspaceMembers.id, input.memberId))
      .returning();

    if (!updated) return null;

    await this.db.insert(auditLogs).values({
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      entityType: 'workspace_members',
      entityId: updated.id,
      action: 'MEMBER_ROLE_UPDATED',
      beforeState: { role: existing.role },
      afterState: { role: updated.role },
      requestId: input.requestId,
    });

    const members = await this.listMembersByWorkspace(input.workspaceId);
    return members.find((m) => m.memberId === input.memberId) ?? null;
  }

  async resetMemberTrustScore(input: {
    workspaceId: string;
    memberId: string;
    actorId: string;
    requestId: string;
  }): Promise<WorkspaceMemberItem | null> {
    const [existing] = await this.db
      .select()
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.id, input.memberId),
          eq(workspaceMembers.workspaceId, input.workspaceId),
        ),
      )
      .limit(1);
    if (!existing) return null;

    const [updated] = await this.db
      .update(workspaceMembers)
      .set({
        trustScore: 100,
        overrideBlockedUntil: null,
        updatedAt: new Date(),
      })
      .where(eq(workspaceMembers.id, input.memberId))
      .returning();

    if (!updated) return null;

    await this.db.insert(auditLogs).values({
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      entityType: 'workspace_members',
      entityId: updated.id,
      action: 'MEMBER_TRUST_SCORE_RESET',
      beforeState: {
        trustScore: existing.trustScore,
        overrideBlockedUntil: existing.overrideBlockedUntil,
      },
      afterState: { trustScore: 100, overrideBlockedUntil: null },
      requestId: input.requestId,
    });

    const members = await this.listMembersByWorkspace(input.workspaceId);
    return members.find((m) => m.memberId === input.memberId) ?? null;
  }

  async getPolicies(workspaceId: string): Promise<WorkspacePolicyRecord> {
    const [row] = await this.db
      .select()
      .from(workspacePolicies)
      .where(eq(workspacePolicies.workspaceId, workspaceId))
      .limit(1);

    if (row) return row;

    return {
      workspaceId,
      spofVerifyDays: 90,
      maxJitTtlHours: 4,
      breakGlassReviewSlaHours: 24,
      trustScoreAbusePenalty: 25,
      trustScoreLockThreshold: 50,
      trustScoreLockDays: 7,
      minRollbackPlanChars: 30,
      updatedAt: new Date(),
    };
  }

  async updatePolicies(input: {
    workspaceId: string;
    actorId: string;
    requestId: string;
    policies: Omit<WorkspacePolicyRecord, 'workspaceId' | 'updatedAt'>;
  }): Promise<WorkspacePolicyRecord> {
    const before = await this.getPolicies(input.workspaceId);
    const now = new Date();
    const [upserted] = await this.db
      .insert(workspacePolicies)
      .values({
        workspaceId: input.workspaceId,
        ...input.policies,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: workspacePolicies.workspaceId,
        set: {
          ...input.policies,
          updatedAt: now,
        },
      })
      .returning();

    if (!upserted) {
      throw new Error('Failed to upsert workspace policies');
    }

    await this.db.insert(auditLogs).values({
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      entityType: 'workspace_policies',
      entityId: input.workspaceId,
      action: 'WORKSPACE_POLICIES_UPDATED',
      beforeState: {
        spofVerifyDays: before.spofVerifyDays,
        maxJitTtlHours: before.maxJitTtlHours,
        breakGlassReviewSlaHours: before.breakGlassReviewSlaHours,
        trustScoreAbusePenalty: before.trustScoreAbusePenalty,
        trustScoreLockThreshold: before.trustScoreLockThreshold,
        trustScoreLockDays: before.trustScoreLockDays,
        minRollbackPlanChars: before.minRollbackPlanChars,
      },
      afterState: { ...input.policies },
      requestId: input.requestId,
    });

    return upserted;
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '@/infrastructure/database/database.module';
import {
  users,
  workspaceMembers,
  workspaces,
} from '@/infrastructure/database/schema';
import type { WorkspacesRepositoryPort } from '../application/ports/workspaces.repository.port';
import type {
  WorkspaceMemberItem,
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
        role: workspaceMembers.role,
        trustScore: workspaceMembers.trustScore,
        overrideBlockedUntil: workspaceMembers.overrideBlockedUntil,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(workspaceMembers.workspaceId, workspaceId));
  }
}

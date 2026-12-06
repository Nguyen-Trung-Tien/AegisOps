import type { WorkspaceRole } from '@/infrastructure/database/schema';
import type {
  WorkspaceMemberItem,
  WorkspacePolicyRecord,
  WorkspaceSummary,
} from '../../domain/workspace.types';

export const WORKSPACES_REPOSITORY_PORT = Symbol('WORKSPACES_REPOSITORY_PORT');

export interface WorkspacesRepositoryPort {
  listWorkspacesForUser(userId: string): Promise<WorkspaceSummary[]>;
  listMembersByWorkspace(workspaceId: string): Promise<WorkspaceMemberItem[]>;
  addMemberByEmail(input: {
    workspaceId: string;
    email: string;
    role: WorkspaceRole;
    actorId: string;
    requestId: string;
  }): Promise<WorkspaceMemberItem | 'USER_NOT_FOUND' | 'ALREADY_MEMBER'>;
  updateMemberRole(input: {
    workspaceId: string;
    memberId: string;
    role: WorkspaceRole;
    actorId: string;
    requestId: string;
  }): Promise<WorkspaceMemberItem | null>;
  resetMemberTrustScore(input: {
    workspaceId: string;
    memberId: string;
    actorId: string;
    requestId: string;
  }): Promise<WorkspaceMemberItem | null>;
  getPolicies(workspaceId: string): Promise<WorkspacePolicyRecord>;
  updatePolicies(input: {
    workspaceId: string;
    actorId: string;
    requestId: string;
    policies: Omit<WorkspacePolicyRecord, 'workspaceId' | 'updatedAt'>;
  }): Promise<WorkspacePolicyRecord>;
}

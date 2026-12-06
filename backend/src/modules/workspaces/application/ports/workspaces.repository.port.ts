import type {
  WorkspaceMemberItem,
  WorkspaceSummary,
} from '../../domain/workspace.types';

export const WORKSPACES_REPOSITORY_PORT = Symbol('WORKSPACES_REPOSITORY_PORT');

export interface WorkspacesRepositoryPort {
  listWorkspacesForUser(userId: string): Promise<WorkspaceSummary[]>;
  listMembersByWorkspace(workspaceId: string): Promise<WorkspaceMemberItem[]>;
}

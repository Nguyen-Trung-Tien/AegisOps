import { Inject, Injectable } from '@nestjs/common';
import {
  WORKSPACES_REPOSITORY_PORT,
  type WorkspacesRepositoryPort,
} from '../ports/workspaces.repository.port';
import type {
  WorkspaceMemberItem,
  WorkspaceSummary,
} from '../../domain/workspace.types';

@Injectable()
export class ListWorkspacesUseCase {
  constructor(
    @Inject(WORKSPACES_REPOSITORY_PORT)
    private readonly repo: WorkspacesRepositoryPort,
  ) {}

  execute(userId: string): Promise<WorkspaceSummary[]> {
    return this.repo.listWorkspacesForUser(userId);
  }
}

@Injectable()
export class ListWorkspaceMembersUseCase {
  constructor(
    @Inject(WORKSPACES_REPOSITORY_PORT)
    private readonly repo: WorkspacesRepositoryPort,
  ) {}

  execute(workspaceId: string): Promise<WorkspaceMemberItem[]> {
    return this.repo.listMembersByWorkspace(workspaceId);
  }
}

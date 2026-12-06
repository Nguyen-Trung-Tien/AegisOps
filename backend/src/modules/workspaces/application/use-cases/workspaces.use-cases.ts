import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type { WorkspaceRole } from '@/infrastructure/database/schema';
import type {
  WorkspaceMemberItem,
  WorkspacePolicyRecord,
  WorkspaceSummary,
} from '../../domain/workspace.types';
import {
  WORKSPACES_REPOSITORY_PORT,
  type WorkspacesRepositoryPort,
} from '../ports/workspaces.repository.port';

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

@Injectable()
export class AddWorkspaceMemberUseCase {
  constructor(
    @Inject(WORKSPACES_REPOSITORY_PORT)
    private readonly repo: WorkspacesRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    email: string;
    role: WorkspaceRole;
    actorId: string;
    requestId: string;
  }): Promise<WorkspaceMemberItem> {
    const result = await this.repo.addMemberByEmail(input);
    if (result === 'USER_NOT_FOUND') {
      throw new DomainException({
        httpStatus: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.USER_NOT_FOUND,
        params: { email: input.email },
      });
    }
    if (result === 'ALREADY_MEMBER') {
      throw new DomainException({
        httpStatus: HttpStatus.CONFLICT,
        code: ERROR_CODES.USER_ALREADY_WORKSPACE_MEMBER,
        params: { email: input.email },
      });
    }
    return result;
  }
}

@Injectable()
export class UpdateWorkspaceMemberRoleUseCase {
  constructor(
    @Inject(WORKSPACES_REPOSITORY_PORT)
    private readonly repo: WorkspacesRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    memberId: string;
    role: WorkspaceRole;
    actorId: string;
    requestId: string;
  }): Promise<WorkspaceMemberItem> {
    const updated = await this.repo.updateMemberRole(input);
    if (!updated) {
      throw new DomainException({
        httpStatus: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        params: { memberId: input.memberId },
      });
    }
    return updated;
  }
}

@Injectable()
export class ResetMemberTrustScoreUseCase {
  constructor(
    @Inject(WORKSPACES_REPOSITORY_PORT)
    private readonly repo: WorkspacesRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    memberId: string;
    actorId: string;
    requestId: string;
  }): Promise<WorkspaceMemberItem> {
    const updated = await this.repo.resetMemberTrustScore(input);
    if (!updated) {
      throw new DomainException({
        httpStatus: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        params: { memberId: input.memberId },
      });
    }
    return updated;
  }
}

@Injectable()
export class WorkspacePoliciesUseCases {
  constructor(
    @Inject(WORKSPACES_REPOSITORY_PORT)
    private readonly repo: WorkspacesRepositoryPort,
  ) {}

  get(workspaceId: string): Promise<WorkspacePolicyRecord> {
    return this.repo.getPolicies(workspaceId);
  }

  update(input: {
    workspaceId: string;
    actorId: string;
    requestId: string;
    policies: Omit<WorkspacePolicyRecord, 'workspaceId' | 'updatedAt'>;
  }): Promise<WorkspacePolicyRecord> {
    return this.repo.updatePolicies(input);
  }
}

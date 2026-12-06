// Example: Pragmatic Clean Architecture Use-Case Skeleton (AegisOps)
import type { Result } from '../../../common/result';

export interface ApproveCrCommand {
  workspaceId: string;
  crId: string;
  approverId: string;
  expectedVersion: number;
  requestId: string;
}

export interface ApproveCrUseCasePort {
  execute(cmd: ApproveCrCommand): Promise<Result<{ status: 'APPROVED' }>>;
}

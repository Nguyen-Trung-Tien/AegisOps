import type {
  AssetStatus,
  CrStatus,
  CrType,
} from '@/infrastructure/database/schema';
import type { PolicyGateEvaluation } from '../../domain/change-requests.logic';

export const CHANGE_REQUESTS_REPOSITORY = Symbol('CHANGE_REQUESTS_REPOSITORY');
export const JIT_REVIEW_CHECK_PORT = Symbol('JIT_REVIEW_CHECK_PORT');

export interface JitReviewCheckPort {
  hasOverdueBreakGlassReview(
    workspaceId: string,
    userId: string,
  ): Promise<boolean>;
}

export interface ChangeRequestRecord {
  id: string;
  workspaceId: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  assetStatus: AssetStatus;
  code: string;
  type: CrType;
  isRefactorOnly: boolean;
  title: string;
  prUrl: string;
  rollbackPlan: string;
  postDeployTestPlan: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  status: CrStatus;
  createdBy: string;
  approvedBy: string | null;
  pirReportUrl: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  gateEvaluation: PolicyGateEvaluation;
}

export interface FreezeWindowRecord {
  id: string;
  workspaceId: string;
  name: string;
  startAt: Date;
  endAt: Date;
  isActive: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CrAuditLogRecord {
  id: string;
  workspaceId: string;
  actorId: string | null;
  entityType: string;
  entityId: string;
  action: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  requestId: string | null;
  createdAt: Date;
}

export interface ListChangeRequestsFilter {
  status?: CrStatus;
  type?: CrType;
  assetId?: string;
  search?: string;
}

export interface CreateChangeRequestInput {
  workspaceId: string;
  assetId: string;
  type: CrType;
  isRefactorOnly: boolean;
  title: string;
  prUrl: string;
  rollbackPlan: string;
  postDeployTestPlan: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  actorId: string;
  requestId: string;
}

export interface SubmitChangeRequestInput {
  workspaceId: string;
  crId: string;
  version: number;
  actorId: string;
  requestId: string;
}

export interface ApproveChangeRequestInput {
  workspaceId: string;
  crId: string;
  version: number;
  actorId: string;
  requestId: string;
}

export interface RejectChangeRequestInput {
  workspaceId: string;
  crId: string;
  version: number;
  actorId: string;
  requestId: string;
}

export interface TransitionChangeRequestInput {
  workspaceId: string;
  crId: string;
  targetStatus: 'IN_PROGRESS' | 'DEPLOYED' | 'ROLLED_BACK' | 'CLOSED';
  version: number;
  pirReportUrl?: string;
  actorId: string;
  requestId: string;
}

export interface CreateFreezeWindowInput {
  workspaceId: string;
  name: string;
  startAt: Date;
  endAt: Date;
  isActive: boolean;
  actorId: string;
  requestId: string;
}

export interface UpdateFreezeWindowInput {
  workspaceId: string;
  freezeWindowId: string;
  name?: string;
  startAt?: Date;
  endAt?: Date;
  isActive?: boolean;
  actorId: string;
  requestId: string;
}

export interface DeleteFreezeWindowInput {
  workspaceId: string;
  freezeWindowId: string;
  actorId: string;
  requestId: string;
}

export interface ChangeRequestsRepositoryPort {
  listChangeRequests(
    workspaceId: string,
    viewerId: string,
    filter: ListChangeRequestsFilter,
  ): Promise<ChangeRequestRecord[]>;

  getChangeRequestById(
    workspaceId: string,
    crId: string,
    viewerId: string,
  ): Promise<ChangeRequestRecord | null>;

  createChangeRequest(
    input: CreateChangeRequestInput,
  ): Promise<ChangeRequestRecord>;

  submitChangeRequest(
    input: SubmitChangeRequestInput,
  ): Promise<ChangeRequestRecord>;

  approveChangeRequest(
    input: ApproveChangeRequestInput,
  ): Promise<ChangeRequestRecord>;

  rejectChangeRequest(
    input: RejectChangeRequestInput,
  ): Promise<ChangeRequestRecord>;

  transitionChangeRequest(
    input: TransitionChangeRequestInput,
  ): Promise<ChangeRequestRecord>;

  listCrAuditLogs(
    workspaceId: string,
    crId: string,
  ): Promise<CrAuditLogRecord[]>;

  listFreezeWindows(workspaceId: string): Promise<FreezeWindowRecord[]>;

  createFreezeWindow(
    input: CreateFreezeWindowInput,
  ): Promise<FreezeWindowRecord>;

  updateFreezeWindow(
    input: UpdateFreezeWindowInput,
  ): Promise<FreezeWindowRecord>;

  deleteFreezeWindow(input: DeleteFreezeWindowInput): Promise<void>;
}

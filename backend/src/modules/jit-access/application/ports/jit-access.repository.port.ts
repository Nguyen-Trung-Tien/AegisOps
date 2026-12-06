import type {
  GrantScope,
  GrantStatus,
  GrantType,
  WorkspaceRole,
} from '@/infrastructure/database/schema';

export const JIT_ACCESS_REPOSITORY = Symbol('JIT_ACCESS_REPOSITORY');

export interface JitGrantRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly userId: string;
  readonly userEmail: string;
  readonly userFullName: string;
  readonly assetId: string;
  readonly assetCode: string;
  readonly assetName: string;
  readonly crId: string | null;
  readonly crCode: string | null;
  readonly grantType: GrantType;
  readonly scope: GrantScope;
  readonly status: GrantStatus;
  readonly startsAt: Date;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
  readonly revokedBy: string | null;
  readonly breakGlassReason: string | null;
  readonly postHocReviewDueAt: Date | null;
  readonly postHocReviewedBy: string | null;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface ListJitGrantsFilter {
  readonly status?: GrantStatus;
  readonly grantType?: GrantType;
  readonly pendingReview?: boolean;
}

export interface CreateCrBoundGrantInput {
  readonly workspaceId: string;
  readonly userId: string;
  readonly assetId: string;
  readonly crId: string;
  readonly scope: GrantScope;
  readonly status: 'SCHEDULED' | 'ACTIVE';
  readonly startsAt: Date;
  readonly expiresAt: Date;
  readonly actorId: string;
  readonly requestId: string;
}

export interface CreateBreakGlassGrantInput {
  readonly workspaceId: string;
  readonly userId: string;
  readonly assetId: string;
  readonly startsAt: Date;
  readonly expiresAt: Date;
  readonly breakGlassReason: string;
  readonly postHocReviewDueAt: Date;
  readonly requestId: string;
}

export interface SecurityRecipient {
  readonly userId: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: WorkspaceRole;
}

export interface JitAccessRepositoryPort {
  listGrants(
    workspaceId: string,
    filter: ListJitGrantsFilter,
  ): Promise<JitGrantRecord[]>;
  getGrantById(
    workspaceId: string,
    grantId: string,
  ): Promise<JitGrantRecord | null>;
  createCrBoundGrant(input: CreateCrBoundGrantInput): Promise<JitGrantRecord>;
  createBreakGlassGrant(
    input: CreateBreakGlassGrantInput,
  ): Promise<JitGrantRecord>;
  getUserTotpSecret(userId: string): Promise<{
    totpEnabled: boolean;
    totpSecretEncrypted: string | null;
  } | null>;
  activateScheduledGrant(grantId: string): Promise<JitGrantRecord | null>;
  expireActiveGrant(grantId: string): Promise<JitGrantRecord | null>;
  revokeGrant(input: {
    workspaceId: string;
    grantId: string;
    actorId: string;
    requestId: string;
  }): Promise<JitGrantRecord | null>;
  revokeGrantsByCrId(input: {
    workspaceId: string;
    crId: string;
    actorId: string;
    requestId: string;
  }): Promise<JitGrantRecord[]>;
  postHocReviewBreakGlass(input: {
    workspaceId: string;
    grantId: string;
    reviewerId: string;
    requestId: string;
  }): Promise<JitGrantRecord>;
  hasOverdueBreakGlassReview(
    workspaceId: string,
    userId: string,
  ): Promise<boolean>;
  listSecurityRecipients(workspaceId: string): Promise<SecurityRecipient[]>;
}

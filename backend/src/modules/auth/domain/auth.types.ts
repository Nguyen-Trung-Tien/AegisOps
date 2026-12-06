import type { WorkspaceRole } from '@/infrastructure/database/schema';

export interface UserEntity {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly passwordHash: string;
  readonly totpEnabled: boolean;
}

export interface SessionEntity {
  readonly id: string;
  readonly userId: string;
  readonly refreshTokenHash: string;
  readonly userAgent: string | null;
  readonly ipAddress: string | null;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
  readonly createdAt?: Date;
}

export interface UserFocusPreferences {
  readonly defaultFocusDurationMin: number;
  readonly defaultInterruptLimit: number;
}

export interface WorkspaceMembershipSummary {
  readonly workspaceId: string;
  readonly workspaceSlug: string;
  readonly workspaceName: string;
  readonly role: WorkspaceRole;
  readonly trustScore: number;
  readonly overrideBlockedUntil: Date | null;
}

export interface AuthUserProfile {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly totpEnabled: boolean;
  readonly workspaces: readonly WorkspaceMembershipSummary[];
}

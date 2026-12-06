import type { WorkspaceRole } from '@/infrastructure/database/schema';

export interface WorkspaceSummary {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly role: WorkspaceRole;
  readonly trustScore: number;
}

export interface WorkspaceMemberItem {
  readonly memberId: string;
  readonly userId: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: WorkspaceRole;
  readonly trustScore: number;
  readonly overrideBlockedUntil: Date | null;
}

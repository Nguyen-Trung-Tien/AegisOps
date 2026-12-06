import type {
  PirActionItemStatus,
  PirSourceType,
  PirStatus,
} from '@/infrastructure/database/schema';

export interface PirActionItemRecord {
  readonly id: string;
  readonly pirId: string;
  readonly workspaceId: string;
  readonly title: string;
  readonly ownerId: string | null;
  readonly ownerName: string | null;
  readonly status: PirActionItemStatus;
  readonly linkedDebtId: string | null;
  readonly createdAt: Date;
}

export interface PirRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly code: string;
  readonly title: string;
  readonly sourceType: PirSourceType;
  readonly sourceId: string;
  readonly assetId: string | null;
  readonly assetCode: string | null;
  readonly status: PirStatus;
  readonly rootCause: string;
  readonly impactSummary: string;
  readonly createdBy: string;
  readonly resolvedBy: string | null;
  readonly createdAt: Date;
  readonly resolvedAt: Date | null;
  readonly updatedAt: Date;
  readonly actionItems: PirActionItemRecord[];
}

import type {
  PirSourceType,
  PirStatus,
} from '@/infrastructure/database/schema';
import type { PirRecord } from '../../domain/incidents.types';

export const INCIDENTS_REPOSITORY_PORT = Symbol('INCIDENTS_REPOSITORY_PORT');

export interface IncidentsRepositoryPort {
  list(workspaceId: string, status?: PirStatus): Promise<PirRecord[]>;
  findById(workspaceId: string, pirId: string): Promise<PirRecord | null>;
  create(input: {
    workspaceId: string;
    title: string;
    sourceType: PirSourceType;
    sourceId: string;
    assetId: string | null;
    rootCause: string;
    impactSummary: string;
    actionItems: Array<{ title: string; ownerId?: string | null }>;
    actorId: string;
    requestId: string;
  }): Promise<PirRecord>;
  update(input: {
    workspaceId: string;
    pirId: string;
    status?: PirStatus;
    rootCause?: string;
    impactSummary?: string;
    newActionItems?: Array<{ title: string; ownerId?: string | null }>;
    actorId: string;
    requestId: string;
  }): Promise<PirRecord | null>;
  convertActionItemToDebt(input: {
    workspaceId: string;
    pirId: string;
    itemId: string;
    assetId: string;
    title: string;
    description: string;
    prUrl: string;
    principalHours: string;
    interestRateWeekly: string;
    actorId: string;
    requestId: string;
  }): Promise<{ pir: PirRecord; debtId: string } | null>;
}

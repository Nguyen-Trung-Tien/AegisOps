import type { AssetCriticalityValue } from '@/modules/assets/domain/asset.logic';
import type { HandoverStatusValue } from '../../domain/handover.state-machine';

export const HANDOVERS_REPOSITORY_PORT = Symbol('HANDOVERS_REPOSITORY_PORT');

export interface HandoverItemRecord {
  id: string;
  checklistId: string;
  title: string;
  dryRunEvidenceUrl: string | null;
  verifiedAt: Date | null;
  createdAt: Date;
}

export interface HandoverRecord {
  id: string;
  workspaceId: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  assetCriticality: AssetCriticalityValue;
  fromUserId: string;
  fromUserName: string | null;
  toUserId: string;
  toUserName: string | null;
  status: HandoverStatusValue;
  receiverConfirmed: boolean;
  signedOffBy: string | null;
  completedAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  items: HandoverItemRecord[];
}

export interface HandoversRepositoryPort {
  list(workspaceId: string): Promise<HandoverRecord[]>;
  findById(
    workspaceId: string,
    handoverId: string,
  ): Promise<HandoverRecord | null>;
  create(input: {
    workspaceId: string;
    assetId: string;
    fromUserId: string;
    toUserId: string;
    actorId: string;
    requestId: string;
    items: string[];
  }): Promise<HandoverRecord>;
  attachItemEvidence(input: {
    workspaceId: string;
    handoverId: string;
    itemId: string;
    evidenceUrl: string;
    actorId: string;
    requestId: string;
  }): Promise<HandoverRecord | null>;
  confirmReceiver(input: {
    workspaceId: string;
    handoverId: string;
    actorId: string;
    requestId: string;
  }): Promise<HandoverRecord | null>;
  signOffAndCompleteAtomic(input: {
    workspaceId: string;
    handoverId: string;
    actorId: string;
    requestId: string;
  }): Promise<HandoverRecord>;
}

import type {
  AssetCriticalityValue,
  AssetStatusValue,
  AssetTypeValue,
  DependencyTypeValue,
} from '../../domain/asset.logic';

export const ASSETS_REPOSITORY_PORT = Symbol('ASSETS_REPOSITORY_PORT');

export interface AssetRecord {
  id: string;
  workspaceId: string;
  code: string;
  name: string;
  type: AssetTypeValue;
  criticality: AssetCriticalityValue;
  status: AssetStatusValue;
  debtCeilingHours: string;
  currentDebtHours: string;
  primaryOwnerId: string;
  primaryOwnerName: string | null;
  backupOwnerId: string | null;
  backupOwnerName: string | null;
  lastBackupVerifiedAt: Date | null;
  version: number;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AssetDependencyRecord {
  id: string;
  workspaceId: string;
  sourceAssetId: string;
  targetAssetId: string;
  dependencyType: DependencyTypeValue;
  createdAt: Date;
}

export interface ListAssetsFilter {
  workspaceId: string;
  search?: string;
  status?: AssetStatusValue;
  criticality?: AssetCriticalityValue;
  spofOnly?: boolean;
  page: number;
  limit: number;
}

export interface CreateAssetInput {
  workspaceId: string;
  actorId: string;
  requestId: string;
  code: string;
  name: string;
  type: AssetTypeValue;
  criticality: AssetCriticalityValue;
  debtCeilingHours: string;
  primaryOwnerId: string;
  backupOwnerId: string | null;
  lastBackupVerifiedAt: Date | null;
}

export interface UpdateAssetInput {
  workspaceId: string;
  assetId: string;
  actorId: string;
  requestId: string;
  version: number;
  name?: string;
  type?: AssetTypeValue;
  criticality?: AssetCriticalityValue;
  debtCeilingHours?: string;
  primaryOwnerId?: string;
  backupOwnerId?: string | null;
  lastBackupVerifiedAt?: Date | null;
}

export interface AssetsRepositoryPort {
  list(filter: ListAssetsFilter): Promise<{
    items: AssetRecord[];
    totalItems: number;
  }>;
  findById(workspaceId: string, assetId: string): Promise<AssetRecord | null>;
  findByCode(workspaceId: string, code: string): Promise<AssetRecord | null>;
  create(input: CreateAssetInput): Promise<AssetRecord>;
  update(input: UpdateAssetInput): Promise<AssetRecord | 'CONFLICT' | null>;
  softDelete(
    workspaceId: string,
    assetId: string,
    actorId: string,
    requestId: string,
  ): Promise<boolean>;
  listAllActiveForGraph(workspaceId: string): Promise<AssetRecord[]>;
  listDependencies(workspaceId: string): Promise<AssetDependencyRecord[]>;
  createDependency(input: {
    workspaceId: string;
    actorId: string;
    requestId: string;
    sourceAssetId: string;
    targetAssetId: string;
    dependencyType: DependencyTypeValue;
  }): Promise<AssetDependencyRecord>;
  deleteDependency(
    workspaceId: string,
    dependencyId: string,
    actorId: string,
    requestId: string,
  ): Promise<boolean>;
}

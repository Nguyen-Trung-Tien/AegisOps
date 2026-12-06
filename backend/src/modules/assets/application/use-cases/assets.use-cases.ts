import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import {
  type AssetCriticalityValue,
  type AssetStatusValue,
  type AssetTypeValue,
  type DependencyTypeValue,
  computeDebtRatioPercent,
  computeIsSpof,
  wouldCreateCycle,
} from '../../domain/asset.logic';
import {
  ASSETS_REPOSITORY_PORT,
  type AssetRecord,
  type AssetsRepositoryPort,
} from '../ports/assets.repository.port';

export interface AssetView extends AssetRecord {
  isSpof: boolean;
  debtRatioPercent: string;
}

function toAssetView(record: AssetRecord): AssetView {
  return {
    ...record,
    isSpof: computeIsSpof(
      record.criticality,
      record.backupOwnerId,
      record.lastBackupVerifiedAt,
    ),
    debtRatioPercent: computeDebtRatioPercent(
      record.currentDebtHours,
      record.debtCeilingHours,
    ),
  };
}

@Injectable()
export class ListAssetsUseCase {
  constructor(
    @Inject(ASSETS_REPOSITORY_PORT)
    private readonly repo: AssetsRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    search?: string;
    status?: AssetStatusValue;
    criticality?: AssetCriticalityValue;
    spofOnly?: boolean;
    page: number;
    limit: number;
  }) {
    const { items, totalItems } = await this.repo.list(input);
    return {
      items: items.map(toAssetView),
      totalItems,
      page: input.page,
      limit: input.limit,
    };
  }
}

@Injectable()
export class CreateAssetUseCase {
  constructor(
    @Inject(ASSETS_REPOSITORY_PORT)
    private readonly repo: AssetsRepositoryPort,
  ) {}

  async execute(input: {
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
  }): Promise<AssetView> {
    const normalizedCode = input.code.trim().toUpperCase();
    const existing = await this.repo.findByCode(
      input.workspaceId,
      normalizedCode,
    );
    if (existing) {
      throw new DomainException({
        code: ERROR_CODES.ASSET_CODE_DUPLICATE,
        httpStatus: HttpStatus.CONFLICT,
        params: { code: normalizedCode },
      });
    }

    const created = await this.repo.create({
      ...input,
      code: normalizedCode,
    });
    return toAssetView(created);
  }
}

@Injectable()
export class UpdateAssetUseCase {
  constructor(
    @Inject(ASSETS_REPOSITORY_PORT)
    private readonly repo: AssetsRepositoryPort,
  ) {}

  async execute(input: {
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
  }): Promise<AssetView> {
    const updated = await this.repo.update(input);
    if (updated === null) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
        params: { assetId: input.assetId },
      });
    }
    if (updated === 'CONFLICT') {
      throw new DomainException({
        code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
        httpStatus: HttpStatus.CONFLICT,
        params: { assetId: input.assetId, version: input.version },
      });
    }
    return toAssetView(updated);
  }
}

@Injectable()
export class DeleteAssetUseCase {
  constructor(
    @Inject(ASSETS_REPOSITORY_PORT)
    private readonly repo: AssetsRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    assetId: string;
    actorId: string;
    requestId: string;
  }): Promise<void> {
    const deleted = await this.repo.softDelete(
      input.workspaceId,
      input.assetId,
      input.actorId,
      input.requestId,
    );
    if (!deleted) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
        params: { assetId: input.assetId },
      });
    }
  }
}

@Injectable()
export class GetAssetGraphUseCase {
  constructor(
    @Inject(ASSETS_REPOSITORY_PORT)
    private readonly repo: AssetsRepositoryPort,
  ) {}

  async execute(workspaceId: string) {
    const [assets, dependencies] = await Promise.all([
      this.repo.listAllActiveForGraph(workspaceId),
      this.repo.listDependencies(workspaceId),
    ]);
    return {
      nodes: assets.map(toAssetView),
      edges: dependencies,
    };
  }
}

@Injectable()
export class CreateDependencyUseCase {
  constructor(
    @Inject(ASSETS_REPOSITORY_PORT)
    private readonly repo: AssetsRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    actorId: string;
    requestId: string;
    sourceAssetId: string;
    targetAssetId: string;
    dependencyType: DependencyTypeValue;
  }) {
    if (input.sourceAssetId === input.targetAssetId) {
      throw new DomainException({
        code: ERROR_CODES.ASSET_SELF_DEPENDENCY_FORBIDDEN,
        httpStatus: HttpStatus.BAD_REQUEST,
      });
    }

    const [source, target, existingEdges] = await Promise.all([
      this.repo.findById(input.workspaceId, input.sourceAssetId),
      this.repo.findById(input.workspaceId, input.targetAssetId),
      this.repo.listDependencies(input.workspaceId),
    ]);

    if (!source || !target) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
      });
    }

    if (wouldCreateCycle(existingEdges, input.sourceAssetId, input.targetAssetId)) {
      throw new DomainException({
        code: ERROR_CODES.ASSET_CIRCULAR_DEPENDENCY,
        httpStatus: HttpStatus.CONFLICT,
        params: {
          sourceCode: source.code,
          targetCode: target.code,
        },
      });
    }

    return this.repo.createDependency(input);
  }
}

@Injectable()
export class DeleteDependencyUseCase {
  constructor(
    @Inject(ASSETS_REPOSITORY_PORT)
    private readonly repo: AssetsRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    dependencyId: string;
    actorId: string;
    requestId: string;
  }): Promise<void> {
    const removed = await this.repo.deleteDependency(
      input.workspaceId,
      input.dependencyId,
      input.actorId,
      input.requestId,
    );
    if (!removed) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
        params: { dependencyId: input.dependencyId },
      });
    }
  }
}

@Injectable()
export class GetAssetByIdUseCase {
  constructor(
    @Inject(ASSETS_REPOSITORY_PORT)
    private readonly repo: AssetsRepositoryPort,
  ) {}

  async execute(workspaceId: string, assetId: string) {
    const asset = await this.repo.findById(workspaceId, assetId);
    if (!asset) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
        params: { assetId },
      });
    }
    return toAssetView(asset);
  }
}

@Injectable()
export class VerifyBackupAccessUseCase {
  constructor(
    @Inject(ASSETS_REPOSITORY_PORT)
    private readonly repo: AssetsRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    assetId: string;
    actorId: string;
    actorRole: string;
    requestId: string;
  }) {
    const asset = await this.repo.findById(input.workspaceId, input.assetId);
    if (!asset) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
        params: { assetId: input.assetId },
      });
    }

    const isBackupOwner = asset.backupOwnerId === input.actorId;
    const isAdmin = input.actorRole === 'ADMIN_SECURITY';
    if (!isBackupOwner && !isAdmin) {
      throw new DomainException({
        code: ERROR_CODES.ASSET_BACKUP_VERIFY_FORBIDDEN,
        httpStatus: HttpStatus.FORBIDDEN,
      });
    }

    const updated = await this.repo.update({
      workspaceId: input.workspaceId,
      assetId: input.assetId,
      actorId: input.actorId,
      requestId: input.requestId,
      version: asset.version,
      lastBackupVerifiedAt: new Date(),
    });
    if (updated === 'CONFLICT' || !updated) {
      throw new DomainException({
        code: ERROR_CODES.CONFLICT_OPTIMISTIC_LOCK,
        httpStatus: HttpStatus.CONFLICT,
      });
    }
    return toAssetView(updated);
  }
}

import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import {
  ASSETS_REPOSITORY_PORT,
  type AssetsRepositoryPort,
} from '@/modules/assets/application/ports/assets.repository.port';
import {
  STORAGE_PORT,
  type StoragePort,
} from '@/modules/storage/application/ports/storage.port';
import {
  HANDOVERS_REPOSITORY_PORT,
  type HandoverRecord,
  type HandoversRepositoryPort,
} from '../ports/handovers.repository.port';

@Injectable()
export class ListHandoversUseCase {
  constructor(
    @Inject(HANDOVERS_REPOSITORY_PORT)
    private readonly repo: HandoversRepositoryPort,
  ) {}

  async execute(workspaceId: string): Promise<HandoverRecord[]> {
    return this.repo.list(workspaceId);
  }
}

@Injectable()
export class GetHandoverByIdUseCase {
  constructor(
    @Inject(HANDOVERS_REPOSITORY_PORT)
    private readonly repo: HandoversRepositoryPort,
  ) {}

  async execute(
    workspaceId: string,
    handoverId: string,
  ): Promise<HandoverRecord> {
    const record = await this.repo.findById(workspaceId, handoverId);
    if (!record) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
        params: { handoverId },
      });
    }
    return record;
  }
}

@Injectable()
export class CreateHandoverUseCase {
  constructor(
    @Inject(HANDOVERS_REPOSITORY_PORT)
    private readonly repo: HandoversRepositoryPort,
    @Inject(ASSETS_REPOSITORY_PORT)
    private readonly assetsRepo: AssetsRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    assetId: string;
    toUserId: string;
    actorId: string;
    requestId: string;
    items?: string[];
  }): Promise<HandoverRecord> {
    const asset = await this.assetsRepo.findById(
      input.workspaceId,
      input.assetId,
    );
    if (!asset) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
        params: { assetId: input.assetId },
      });
    }

    if (asset.primaryOwnerId === input.toUserId) {
      throw new DomainException({
        code: ERROR_CODES.HANDOVER_SAME_USER_FORBIDDEN,
        httpStatus: HttpStatus.BAD_REQUEST,
      });
    }

    const defaultItems =
      input.items && input.items.length > 0
        ? input.items
        : [
            `Dry-run failover & rollback verification for ${asset.code}`,
            `On-call runbook & credential transfer check for ${asset.code}`,
          ];

    return this.repo.create({
      workspaceId: input.workspaceId,
      assetId: asset.id,
      fromUserId: asset.primaryOwnerId,
      toUserId: input.toUserId,
      actorId: input.actorId,
      requestId: input.requestId,
      items: defaultItems,
    });
  }
}

@Injectable()
export class AttachHandoverEvidenceUseCase {
  constructor(
    @Inject(HANDOVERS_REPOSITORY_PORT)
    private readonly repo: HandoversRepositoryPort,
    @Inject(STORAGE_PORT)
    private readonly storage: StoragePort,
  ) {}

  async execute(input: {
    workspaceId: string;
    handoverId: string;
    itemId: string;
    objectKey: string;
    publicUrl: string;
    actorId: string;
    requestId: string;
  }): Promise<HandoverRecord> {
    const handover = await this.repo.findById(
      input.workspaceId,
      input.handoverId,
    );
    if (!handover) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
        params: { handoverId: input.handoverId },
      });
    }

    if (
      handover.status === 'COMPLETED' ||
      handover.status === 'CANCELLED' ||
      handover.status === 'SIGNED_OFF'
    ) {
      throw new DomainException({
        code: ERROR_CODES.HANDOVER_INVALID_TRANSITION,
        httpStatus: HttpStatus.CONFLICT,
        params: { from: handover.status, to: 'DRY_RUN_SUBMITTED' },
      });
    }

    const exists = await this.storage.verifyObjectExists(
      input.workspaceId,
      input.objectKey,
    );
    if (!exists) {
      throw new DomainException({
        code: ERROR_CODES.STORAGE_EVIDENCE_NOT_FOUND,
        httpStatus: HttpStatus.BAD_REQUEST,
        params: { objectKey: input.objectKey },
      });
    }

    const updated = await this.repo.attachItemEvidence({
      workspaceId: input.workspaceId,
      handoverId: input.handoverId,
      itemId: input.itemId,
      evidenceUrl: input.publicUrl,
      actorId: input.actorId,
      requestId: input.requestId,
    });

    if (!updated) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
        params: { itemId: input.itemId },
      });
    }

    return updated;
  }
}

@Injectable()
export class ConfirmHandoverReceiverUseCase {
  constructor(
    @Inject(HANDOVERS_REPOSITORY_PORT)
    private readonly repo: HandoversRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    handoverId: string;
    actorId: string;
    requestId: string;
  }): Promise<HandoverRecord> {
    const handover = await this.repo.findById(
      input.workspaceId,
      input.handoverId,
    );
    if (!handover) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
        params: { handoverId: input.handoverId },
      });
    }

    if (handover.toUserId !== input.actorId) {
      throw new DomainException({
        code: ERROR_CODES.AUTH_FORBIDDEN_ROLE,
        httpStatus: HttpStatus.FORBIDDEN,
      });
    }

    const updated = await this.repo.confirmReceiver(input);
    if (!updated) {
      throw new DomainException({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: HttpStatus.NOT_FOUND,
      });
    }
    return updated;
  }
}

@Injectable()
export class SignOffHandoverUseCase {
  constructor(
    @Inject(HANDOVERS_REPOSITORY_PORT)
    private readonly repo: HandoversRepositoryPort,
  ) {}

  async execute(input: {
    workspaceId: string;
    handoverId: string;
    actorId: string;
    requestId: string;
  }): Promise<HandoverRecord> {
    return this.repo.signOffAndCompleteAtomic(input);
  }
}

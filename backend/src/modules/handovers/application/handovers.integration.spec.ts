import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type { AssetRecord } from '@/modules/assets/application/ports/assets.repository.port';
import type { StoragePort } from '@/modules/storage/application/ports/storage.port';
import type {
  HandoverRecord,
  HandoversRepositoryPort,
} from './ports/handovers.repository.port';
import {
  AttachHandoverEvidenceUseCase,
  ConfirmHandoverReceiverUseCase,
  SignOffHandoverUseCase,
} from './use-cases/handovers.use-cases';
import {
  assertHandoverTransition,
  assertSignOffGates,
} from '../domain/handover.state-machine';

interface AuditEntry {
  entityType: string;
  entityId: string;
  action: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
}

class InMemoryHandoverHarness implements HandoversRepositoryPort {
  public asset: AssetRecord = {
    id: 'asset-1',
    workspaceId: 'ws-1',
    code: 'PAY-CORE',
    name: 'Payment Core',
    type: 'SERVICE',
    criticality: 'CRITICAL',
    status: 'ACTIVE',
    debtCeilingHours: '40.00',
    currentDebtHours: '10.00',
    primaryOwnerId: 'user-from',
    primaryOwnerName: 'From User',
    backupOwnerId: null,
    backupOwnerName: null,
    lastBackupVerifiedAt: null,
    version: 1,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  public handover: HandoverRecord = {
    id: 'ho-1',
    workspaceId: 'ws-1',
    assetId: 'asset-1',
    assetCode: 'PAY-CORE',
    assetName: 'Payment Core',
    assetCriticality: 'CRITICAL',
    fromUserId: 'user-from',
    fromUserName: 'From User',
    toUserId: 'user-to',
    toUserName: 'To User',
    status: 'DRY_RUN_PENDING',
    receiverConfirmed: false,
    signedOffBy: null,
    completedAt: null,
    version: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    items: [
      {
        id: 'item-1',
        checklistId: 'ho-1',
        title: 'Failover dry-run',
        dryRunEvidenceUrl: null,
        verifiedAt: null,
        createdAt: new Date(),
      },
    ],
  };

  public auditLogs: AuditEntry[] = [];

  async list() {
    return [this.handover];
  }

  async findById(_wsId: string, handoverId: string) {
    return handoverId === this.handover.id ? this.handover : null;
  }

  async create() {
    return this.handover;
  }

  async attachItemEvidence(input: {
    workspaceId: string;
    handoverId: string;
    itemId: string;
    evidenceUrl: string;
    actorId: string;
    requestId: string;
  }) {
    this.handover = {
      ...this.handover,
      status: 'DRY_RUN_SUBMITTED',
      items: this.handover.items.map((item) =>
        item.id === input.itemId
          ? {
              ...item,
              dryRunEvidenceUrl: input.evidenceUrl,
              verifiedAt: new Date(),
            }
          : item,
      ),
    };
    return this.handover;
  }

  async confirmReceiver() {
    this.handover = {
      ...this.handover,
      receiverConfirmed: true,
    };
    return this.handover;
  }

  async signOffAndCompleteAtomic(input: {
    workspaceId: string;
    handoverId: string;
    actorId: string;
    requestId: string;
  }) {
    assertHandoverTransition(this.handover.status, 'SIGNED_OFF');
    assertSignOffGates({
      actorId: input.actorId,
      fromUserId: this.handover.fromUserId,
      toUserId: this.handover.toUserId,
      receiverConfirmed: this.handover.receiverConfirmed,
      assetCriticality: this.asset.criticality,
      items: this.handover.items,
    });

    const prevOwner = this.asset.primaryOwnerId;
    this.asset = {
      ...this.asset,
      primaryOwnerId: this.handover.toUserId,
      version: this.asset.version + 1,
    };
    this.handover = {
      ...this.handover,
      status: 'COMPLETED',
      signedOffBy: input.actorId,
      completedAt: new Date(),
      version: this.handover.version + 1,
    };

    this.auditLogs.push(
      {
        entityType: 'handover_checklists',
        entityId: this.handover.id,
        action: 'HANDOVER_COMPLETED',
        beforeState: { status: 'DRY_RUN_SUBMITTED' },
        afterState: { status: 'COMPLETED', signedOffBy: input.actorId },
      },
      {
        entityType: 'tech_assets',
        entityId: this.asset.id,
        action: 'ASSET_OWNER_TRANSFERRED',
        beforeState: { primaryOwnerId: prevOwner },
        afterState: { primaryOwnerId: this.handover.toUserId },
      },
    );

    return this.handover;
  }
}

describe('Handover Gate Integration Flow', () => {
  const storageStub: StoragePort = {
    createPresignedUpload: async () => ({
      uploadUrl: 'http://localhost:9000/presigned',
      objectKey: 'workspaces/ws-1/handovers/ho-1/runbook.pdf',
      publicUrl:
        'http://localhost:9000/aegisops-evidence/workspaces/ws-1/handovers/ho-1/runbook.pdf',
      expiresInSeconds: 300,
    }),
    verifyObjectExists: async () => true,
  };

  it('blocks SIGNED_OFF when CRITICAL item lacks dry_run_evidence_url', async () => {
    const harness = new InMemoryHandoverHarness();
    harness.handover.status = 'DRY_RUN_SUBMITTED';
    harness.handover.receiverConfirmed = true;

    const signOff = new SignOffHandoverUseCase(harness);

    await expect(
      signOff.execute({
        workspaceId: 'ws-1',
        handoverId: 'ho-1',
        actorId: 'user-lead',
        requestId: 'req-1',
      }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.HANDOVER_DRY_RUN_EVIDENCE_REQUIRED,
    });
  });

  it('blocks SIGNED_OFF when receiver has not confirmed', async () => {
    const harness = new InMemoryHandoverHarness();
    const attach = new AttachHandoverEvidenceUseCase(harness, storageStub);
    const signOff = new SignOffHandoverUseCase(harness);

    await attach.execute({
      workspaceId: 'ws-1',
      handoverId: 'ho-1',
      itemId: 'item-1',
      objectKey: 'workspaces/ws-1/handovers/ho-1/runbook.pdf',
      publicUrl:
        'http://localhost:9000/aegisops-evidence/workspaces/ws-1/handovers/ho-1/runbook.pdf',
      actorId: 'user-from',
      requestId: 'req-2',
    });

    await expect(
      signOff.execute({
        workspaceId: 'ws-1',
        handoverId: 'ho-1',
        actorId: 'user-lead',
        requestId: 'req-3',
      }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.HANDOVER_RECEIVER_NOT_CONFIRMED,
    });
  });

  it('atomically swaps primary_owner_id and writes audit_logs on COMPLETED', async () => {
    const harness = new InMemoryHandoverHarness();
    const attach = new AttachHandoverEvidenceUseCase(harness, storageStub);
    const confirm = new ConfirmHandoverReceiverUseCase(harness);
    const signOff = new SignOffHandoverUseCase(harness);

    await attach.execute({
      workspaceId: 'ws-1',
      handoverId: 'ho-1',
      itemId: 'item-1',
      objectKey: 'workspaces/ws-1/handovers/ho-1/runbook.pdf',
      publicUrl:
        'http://localhost:9000/aegisops-evidence/workspaces/ws-1/handovers/ho-1/runbook.pdf',
      actorId: 'user-from',
      requestId: 'req-4',
    });

    await confirm.execute({
      workspaceId: 'ws-1',
      handoverId: 'ho-1',
      actorId: 'user-to',
      requestId: 'req-5',
    });

    const completed = await signOff.execute({
      workspaceId: 'ws-1',
      handoverId: 'ho-1',
      actorId: 'user-lead',
      requestId: 'req-6',
    });

    expect(completed.status).toBe('COMPLETED');
    expect(harness.asset.primaryOwnerId).toBe('user-to');
    expect(harness.auditLogs).toHaveLength(2);
    expect(harness.auditLogs[0]?.action).toBe('HANDOVER_COMPLETED');
    expect(harness.auditLogs[1]?.action).toBe('ASSET_OWNER_TRANSFERRED');
  });

  it('enforces SoD by forbidding sender or receiver from signing off', async () => {
    const harness = new InMemoryHandoverHarness();
    harness.handover.status = 'DRY_RUN_SUBMITTED';
    harness.handover.receiverConfirmed = true;
    harness.handover.items[0]!.dryRunEvidenceUrl = 'https://minio/evidence.pdf';

    const signOff = new SignOffHandoverUseCase(harness);

    await expect(
      signOff.execute({
        workspaceId: 'ws-1',
        handoverId: 'ho-1',
        actorId: 'user-from',
        requestId: 'req-7',
      }),
    ).rejects.toBeInstanceOf(DomainException);
  });
});

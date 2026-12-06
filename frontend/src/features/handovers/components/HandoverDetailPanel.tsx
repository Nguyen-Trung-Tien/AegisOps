'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ApiClientError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import {
  CheckCircle2,
  FileCheck2,
  ShieldCheck,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  type HandoverRecord,
  uploadFileWithProgress,
  useAttachEvidence,
  useConfirmReceiver,
  usePresignUpload,
  useSignOffHandover,
} from '../api/handovers-api';

const WORKFLOW_STEPS: ReadonlyArray<HandoverRecord['status']> = [
  'INITIATED',
  'DRY_RUN_PENDING',
  'DRY_RUN_SUBMITTED',
  'SIGNED_OFF',
  'COMPLETED',
];

export function HandoverDetailPanel({
  handover,
  workspaceId,
}: {
  handover: HandoverRecord;
  workspaceId: string;
}) {
  const t = useTranslations('handovers');
  const tErrors = useTranslations('errors');
  const { user, activeWorkspace } = useAuth();

  const presign = usePresignUpload(workspaceId);
  const attachEvidence = useAttachEvidence(workspaceId);
  const confirmReceiver = useConfirmReceiver(workspaceId);
  const signOff = useSignOffHandover(workspaceId);

  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);

  const currentStepIndex = WORKFLOW_STEPS.indexOf(handover.status);
  const isCompleted = handover.status === 'COMPLETED';
  const isCritical = handover.assetCriticality === 'CRITICAL';
  const missingCriticalEvidence =
    isCritical && handover.items.some((item) => !item.dryRunEvidenceUrl);

  const isReceiver = user?.id === handover.toUserId;
  const isSodBlocked =
    user?.id === handover.fromUserId || user?.id === handover.toUserId;
  const hasSignOffRole =
    activeWorkspace?.role === 'ADMIN_SECURITY' ||
    activeWorkspace?.role === 'TECH_LEAD';

  let signOffDisabledReason: string | null = null;
  if (!hasSignOffRole) {
    signOffDisabledReason = t('tooltips.roleBlocked');
  } else if (isSodBlocked) {
    signOffDisabledReason = t('tooltips.sodBlocked');
  } else if (missingCriticalEvidence) {
    signOffDisabledReason = t('tooltips.missingEvidence');
  } else if (!handover.receiverConfirmed) {
    signOffDisabledReason = t('tooltips.missingReceiver');
  }

  const handleFileUpload = async (itemId: string, file: File) => {
    try {
      setUploadingItemId(itemId);
      setUploadProgress(0);

      const presigned = await presign.mutateAsync({
        handoverId: handover.id,
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
      });

      await uploadFileWithProgress(
        presigned.uploadUrl,
        file,
        setUploadProgress,
      );

      await attachEvidence.mutateAsync({
        handoverId: handover.id,
        itemId,
        objectKey: presigned.objectKey,
        publicUrl: presigned.publicUrl,
      });

      toast.success(t('toast.uploaded'));
    } catch (err) {
      if (err instanceof ApiClientError) {
        toast.error(tErrors(err.code as never));
      } else {
        toast.error(tErrors('INTERNAL_SERVER_ERROR'));
      }
    } finally {
      setUploadingItemId(null);
      setUploadProgress(0);
    }
  };

  const handleConfirm = async () => {
    try {
      await confirmReceiver.mutateAsync(handover.id);
      toast.success(t('toast.confirmed'));
    } catch (err) {
      if (err instanceof ApiClientError) {
        toast.error(tErrors(err.code as never));
      } else {
        toast.error(tErrors('INTERNAL_SERVER_ERROR'));
      }
    }
  };

  const handleSignOff = async () => {
    try {
      await signOff.mutateAsync(handover.id);
      toast.success(t('toast.completed'));
    } catch (err) {
      if (err instanceof ApiClientError) {
        toast.error(tErrors(err.code as never));
      } else {
        toast.error(tErrors('INTERNAL_SERVER_ERROR'));
      }
    }
  };

  return (
    <div className="space-y-6 rounded-[10px] border border-border-subtle bg-surface p-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-semibold text-text-primary">
              {handover.assetCode}
            </span>
            <Badge
              variant={
                handover.assetCriticality === 'CRITICAL'
                  ? 'danger'
                  : 'secondary'
              }
            >
              {handover.assetCriticality}
            </Badge>
          </div>
          <h2 className="mt-1 text-base font-semibold text-text-primary">
            {handover.assetName}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isCompleted && isReceiver && !handover.receiverConfirmed ? (
            <Button
              size="sm"
              variant="outline"
              onClick={handleConfirm}
              disabled={confirmReceiver.isPending}
            >
              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
              {confirmReceiver.isPending
                ? t('actions.confirming')
                : t('actions.confirmReceiver')}
            </Button>
          ) : null}

          {!isCompleted ? (
            <TooltipProvider delayDuration={100}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button
                      size="sm"
                      disabled={
                        Boolean(signOffDisabledReason) || signOff.isPending
                      }
                      onClick={handleSignOff}
                    >
                      <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                      {signOff.isPending
                        ? t('actions.signingOff')
                        : t('actions.signOff')}
                    </Button>
                  </span>
                </TooltipTrigger>
                {signOffDisabledReason ? (
                  <TooltipContent>{signOffDisabledReason}</TooltipContent>
                ) : null}
              </Tooltip>
            </TooltipProvider>
          ) : null}
        </div>
      </div>

      {/* 5-Step State Machine Stepper */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {WORKFLOW_STEPS.map((step, index) => {
          const isDone = index <= currentStepIndex;
          const isCurrent = index === currentStepIndex;
          return (
            <div
              key={step}
              className={cn(
                'flex flex-col gap-1 rounded-lg border px-3 py-2 text-xs',
                isCurrent
                  ? 'border-accent-primary bg-accent-primary/10 text-text-primary'
                  : isDone
                    ? 'border-status-active/40 bg-status-active/10 text-status-active'
                    : 'border-border-subtle bg-elevated/40 text-text-secondary',
              )}
            >
              <span className="font-mono text-[10px] opacity-75">
                0{index + 1}
              </span>
              <span className="truncate font-medium">{t(`steps.${step}`)}</span>
            </div>
          );
        })}
      </div>

      {isCompleted ? (
        <div className="flex items-center gap-2 rounded-lg border border-status-active/40 bg-status-active/10 px-4 py-3 text-xs text-status-active">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            {t('detail.completedBanner', {
              owner: handover.toUserName ?? handover.toUserId,
            })}
          </span>
        </div>
      ) : null}

      {/* Owner Metadata */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-border-subtle bg-elevated/40 p-3 text-xs">
          <p className="text-text-secondary">{t('detail.fromOwner')}</p>
          <p className="mt-1 font-medium text-text-primary">
            {handover.fromUserName ?? handover.fromUserId}
          </p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-elevated/40 p-3 text-xs">
          <p className="text-text-secondary">{t('detail.toOwner')}</p>
          <p className="mt-1 font-medium text-text-primary">
            {handover.toUserName ?? handover.toUserId}
          </p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-elevated/40 p-3 text-xs">
          <p className="text-text-secondary">{t('detail.receiverStatus')}</p>
          <p
            className={cn(
              'mt-1 flex items-center gap-1.5 font-medium',
              handover.receiverConfirmed
                ? 'text-status-active'
                : 'text-status-warning',
            )}
          >
            {handover.receiverConfirmed ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t('detail.confirmed')}
              </>
            ) : (
              <>
                <XCircle className="h-3.5 w-3.5" />
                {t('detail.pendingConfirmation')}
              </>
            )}
          </p>
        </div>
      </div>

      {/* Checklist Items + MinIO Presigned Dropzone */}
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-text-primary">
          {t('detail.checklistTitle')}
        </h3>
        {handover.items.map((item) => {
          const isUploading = uploadingItemId === item.id;
          return (
            <div
              key={item.id}
              className="rounded-lg border border-border-subtle bg-elevated/30 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-text-primary">
                  {item.title}
                </p>
                {item.dryRunEvidenceUrl ? (
                  <Badge variant="success" className="gap-1">
                    <FileCheck2 className="h-3 w-3" />
                    {t('detail.evidenceAttached')}
                  </Badge>
                ) : isCritical ? (
                  <Badge variant="danger">{t('detail.evidenceMissing')}</Badge>
                ) : null}
              </div>

              {!isCompleted && !item.dryRunEvidenceUrl ? (
                <label
                  className={cn(
                    'mt-3 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border-subtle bg-surface/60 px-4 py-4 text-center transition-colors hover:border-accent-primary',
                    isUploading && 'pointer-events-none opacity-75',
                  )}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files[0];
                    if (file) void handleFileUpload(item.id, file);
                  }}
                >
                  <UploadCloud className="h-5 w-5 text-text-secondary" />
                  <span className="mt-1.5 text-xs font-medium text-text-primary">
                    {isUploading
                      ? t('detail.uploading', { progress: uploadProgress })
                      : t('detail.dropzoneTitle')}
                  </span>
                  <span className="mt-0.5 text-[11px] text-text-secondary">
                    {t('detail.dropzoneHint')}
                  </span>
                  <input
                    type="file"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleFileUpload(item.id, file);
                    }}
                  />
                  {isUploading ? (
                    <div className="mt-2.5 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-elevated">
                      <div
                        className="h-full bg-accent-primary transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  ) : null}
                </label>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

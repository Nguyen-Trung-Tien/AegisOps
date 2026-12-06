'use client';

import { ErrorState } from '@/components/shared/ErrorState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Link } from '@/i18n/routing';
import { ApiClientError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/auth-context';
import { SPRING_SMOOTH, SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Loader2,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  useAttachEvidence,
  useConfirmReceiver,
  useHandoverDetail,
  usePresignUpload,
  useSignOffHandover,
} from '../api/handovers-api';

const STEPS = [
  'INITIATED',
  'DRY_RUN_PENDING',
  'DRY_RUN_SUBMITTED',
  'SIGNED_OFF',
  'COMPLETED',
] as const;

export function HandoverWorkspaceClient({
  handoverId,
}: {
  handoverId: string;
}) {
  const t = useTranslations('handovers');
  const tErrors = useTranslations('errors');
  const { user, activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const detailQuery = useHandoverDetail(workspaceId, handoverId);
  const presignMutation = usePresignUpload(workspaceId);
  const attachMutation = useAttachEvidence(workspaceId);
  const confirmMutation = useConfirmReceiver(workspaceId);
  const signOffMutation = useSignOffHandover(workspaceId);

  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ErrorState
        error={detailQuery.error ?? new Error('Handover not found')}
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  const handover = detailQuery.data;
  const currentStepIdx = Math.max(
    0,
    STEPS.indexOf(handover.status as (typeof STEPS)[number]),
  );
  const isCritical = handover.assetCriticality === 'CRITICAL';
  const missingCriticalEvidence =
    isCritical && handover.items.some((item) => !item.dryRunEvidenceUrl);
  const isReceiver = user?.id === handover.toUserId;
  const canSignOff =
    !missingCriticalEvidence &&
    handover.receiverConfirmed &&
    handover.status !== 'COMPLETED';

  const handleFileUpload = async (itemId: string, file: File) => {
    setUploadingItemId(itemId);
    setUploadProgress(20);
    try {
      const presigned = await presignMutation.mutateAsync({
        handoverId: handover.id,
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
      });
      setUploadProgress(55);
      await fetch(presigned.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
        },
      });
      setUploadProgress(85);
      await attachMutation.mutateAsync({
        handoverId: handover.id,
        itemId,
        objectKey: presigned.objectKey,
        publicUrl: presigned.publicUrl,
      });
      setUploadProgress(100);
      toast.success(t('workspace.evidenceUploaded'));
    } catch (err) {
      const code =
        err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors.has(code) ? tErrors(code) : code);
    } finally {
      setUploadingItemId(null);
      setUploadProgress(0);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Header + 5-step Horizontal Stepper */}
      <Card className="border-border-subtle bg-surface">
        <CardContent className="space-y-5 pt-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <Link
                href="/handovers"
                className="inline-flex items-center gap-1.5 text-xs text-text-secondary hover:text-text-primary"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t('workspace.backToList')}</span>
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-elevated px-2 py-0.5 font-mono text-xs text-accent-primary">
                  {handover.assetCode}
                </span>
                <h1 className="text-lg font-semibold">{handover.assetName}</h1>
                <Badge variant={isCritical ? 'danger' : 'outline'}>
                  {handover.assetCriticality}
                </Badge>
              </div>
              <p className="text-xs text-text-secondary">
                {handover.fromUserName ?? handover.fromUserId} →{' '}
                {handover.toUserName ?? handover.toUserId}
              </p>
            </div>
            <Badge variant="outline" className="self-start font-mono text-xs">
              {handover.status}
            </Badge>
          </div>

          {/* 5-step horizontal stepper */}
          <div className="space-y-2">
            <div className="relative h-1 w-full overflow-hidden rounded-full bg-elevated">
              <motion.div
                className="h-full origin-left rounded-full bg-accent-primary"
                initial={false}
                animate={{
                  scaleX:
                    STEPS.length > 1 ? currentStepIdx / (STEPS.length - 1) : 1,
                }}
                transition={
                  shouldReduceMotion ? { duration: 0.01 } : SPRING_SMOOTH
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {STEPS.map((step, idx) => {
                const done = idx <= currentStepIdx;
                return (
                  <div
                    key={step}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors',
                      done
                        ? 'border-accent-primary/40 bg-accent-primary/10 text-accent-primary'
                        : 'border-border-subtle bg-elevated text-text-secondary',
                    )}
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current font-mono text-[10px] tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="truncate font-medium">{step}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Checklist Items */}
      <div className="space-y-3">
        {handover.items.map((item) => (
          <Card key={item.id} className="border-border-subtle bg-surface">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <ClipboardCheck
                    className="h-4 w-4 text-accent-primary"
                    strokeWidth={1.75}
                  />
                  <span>{item.title}</span>
                </span>
                {item.dryRunEvidenceUrl ? (
                  <Badge variant="success" className="gap-1">
                    <FileCheck2 className="h-3 w-3" strokeWidth={1.75} />
                    <span>{t('workspace.evidenceAttached')}</span>
                  </Badge>
                ) : isCritical ? (
                  <Badge variant="warning">
                    {t('workspace.evidenceRequired')}
                  </Badge>
                ) : null}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {isCritical ? (
                <motion.label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverItemId(item.id);
                  }}
                  onDragLeave={() => setDragOverItemId(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverItemId(null);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleFileUpload(item.id, file);
                  }}
                  animate={
                    shouldReduceMotion
                      ? undefined
                      : { scale: dragOverItemId === item.id ? 1.01 : 1 }
                  }
                  transition={SPRING_SNAPPY}
                  className={cn(
                    'flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed p-4 text-center transition-colors',
                    dragOverItemId === item.id
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-400'
                      : 'border-border-strong bg-elevated/60 hover:border-accent-primary',
                  )}
                >
                  <UploadCloud
                    className={cn(
                      'h-5 w-5 transition-colors',
                      dragOverItemId === item.id
                        ? 'text-emerald-400'
                        : 'text-text-secondary',
                    )}
                    strokeWidth={1.75}
                  />
                  <span className="text-xs font-medium">
                    {uploadingItemId === item.id
                      ? `${t('workspace.uploading')} ${uploadProgress}%`
                      : t('workspace.dropzoneHint')}
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    disabled={uploadingItemId === item.id}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleFileUpload(item.id, file);
                    }}
                  />
                </motion.label>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Receiver Confirmation & Sticky Footer */}
      <div className="sticky bottom-0 z-10 flex flex-col justify-between gap-3 rounded-xl border border-border-subtle bg-surface/95 p-4 backdrop-blur sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant={handover.receiverConfirmed ? 'secondary' : 'outline'}
            size="sm"
            disabled={
              !isReceiver ||
              handover.receiverConfirmed ||
              confirmMutation.isPending
            }
            onClick={() =>
              confirmMutation.mutate(handover.id, {
                onSuccess: () =>
                  toast.success(t('workspace.receiverConfirmed')),
              })
            }
          >
            <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
            <span>
              {handover.receiverConfirmed
                ? t('workspace.receiverConfirmedBadge')
                : t('workspace.confirmReceiver')}
            </span>
          </Button>
        </div>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span>
                <Button
                  size="sm"
                  disabled={!canSignOff || signOffMutation.isPending}
                  onClick={() =>
                    signOffMutation.mutate(handover.id, {
                      onSuccess: () => toast.success(t('workspace.signedOff')),
                      onError: (err) => {
                        const code =
                          err instanceof ApiClientError
                            ? err.code
                            : 'INTERNAL_SERVER_ERROR';
                        toast.error(tErrors.has(code) ? tErrors(code) : code);
                      },
                    })
                  }
                >
                  {signOffMutation.isPending ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      strokeWidth={1.75}
                    />
                  ) : (
                    <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  <span>{t('workspace.signOff')}</span>
                </Button>
              </span>
            </TooltipTrigger>
            {!canSignOff ? (
              <TooltipContent>
                {missingCriticalEvidence
                  ? t('workspace.signOffBlockedEvidence')
                  : t('workspace.signOffBlockedConfirm')}
              </TooltipContent>
            ) : null}
          </Tooltip>
        </TooltipProvider>
      </div>
    </div>
  );
}

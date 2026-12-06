'use client';

import { FormModal } from '@/components/shared/FormModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AssetItem } from '@/features/assets/api/assets-api';
import { extractApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useCreateChangeRequest } from '../api/change-requests-api';
import { DryRunPolicyTerminal } from './DryRunPolicyTerminal';

const createCrFormSchema = z
  .object({
    assetId: z.string().uuid(),
    type: z.enum(['STANDARD', 'NORMAL', 'EMERGENCY']),
    isRefactorOnly: z.boolean().default(false),
    title: z.string().trim().min(3).max(200),
    prUrl: z.string().trim().url().max(1000),
    rollbackPlan: z.string().trim().max(4000),
    postDeployTestPlan: z.string().trim().max(4000),
    scheduledStart: z.string().min(1),
    scheduledEnd: z.string().min(1),
  })
  .refine(
    (data) => new Date(data.scheduledEnd) > new Date(data.scheduledStart),
    {
      message: 'End time must be after start time',
      path: ['scheduledEnd'],
    },
  );

type CreateCrFormValues = z.infer<typeof createCrFormSchema>;

function toLocalDatetimeInput(date: Date): string {
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

interface CreateCrModalProps {
  workspaceId: string;
  assets: AssetItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateCrModal({
  workspaceId,
  assets,
  open,
  onOpenChange,
}: CreateCrModalProps) {
  const t = useTranslations('changeRequests');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');

  const createCr = useCreateChangeRequest(workspaceId);
  const [frozenBlocker, setFrozenBlocker] = useState(false);

  const defaultStart = toLocalDatetimeInput(
    new Date(Date.now() + 60 * 60 * 1000),
  );
  const defaultEnd = toLocalDatetimeInput(
    new Date(Date.now() + 3 * 60 * 60 * 1000),
  );

  const form = useForm<CreateCrFormValues>({
    resolver: zodResolver(createCrFormSchema),
    defaultValues: {
      assetId: assets[0]?.id ?? '',
      type: 'NORMAL',
      isRefactorOnly: false,
      title: '',
      prUrl: '',
      rollbackPlan: '',
      postDeployTestPlan: '',
      scheduledStart: defaultStart,
      scheduledEnd: defaultEnd,
    },
  });

  useEffect(() => {
    if (open && !form.getValues('assetId') && assets[0]?.id) {
      form.setValue('assetId', assets[0].id);
    }
  }, [open, assets, form]);

  const selectedAssetId = form.watch('assetId');
  const selectedAsset = assets.find((a) => a.id === selectedAssetId);
  const crTypeValue = form.watch('type');
  const isRefactorOnlyValue = form.watch('isRefactorOnly');
  const scheduledStartValue = form.watch('scheduledStart');
  const scheduledEndValue = form.watch('scheduledEnd');
  const rollbackPlanValue = form.watch('rollbackPlan') ?? '';
  const postDeployTestPlanValue = form.watch('postDeployTestPlan') ?? '';
  const rollbackLen = rollbackPlanValue.trim().length;
  const testPlanLen = postDeployTestPlanValue.trim().length;

  useEffect(() => {
    setFrozenBlocker(
      selectedAsset?.status === 'FROZEN_FOR_REFACTOR' && !isRefactorOnlyValue,
    );
  }, [selectedAsset?.status, isRefactorOnlyValue]);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await createCr.mutateAsync({
        assetId: values.assetId,
        type: values.type,
        isRefactorOnly: values.isRefactorOnly,
        title: values.title,
        prUrl: values.prUrl,
        rollbackPlan: values.rollbackPlan,
        postDeployTestPlan: values.postDeployTestPlan,
        scheduledStart: new Date(values.scheduledStart).toISOString(),
        scheduledEnd: new Date(values.scheduledEnd).toISOString(),
      });
      toast.success(t('toast.created'));
      form.reset({
        assetId: assets[0]?.id ?? '',
        type: 'NORMAL',
        isRefactorOnly: false,
        title: '',
        prUrl: '',
        rollbackPlan: '',
        postDeployTestPlan: '',
        scheduledStart: defaultStart,
        scheduledEnd: defaultEnd,
      });
      onOpenChange(false);
    } catch (err) {
      const apiErr = extractApiError(err);
      if (apiErr.code === 'CR_BLOCKED_ASSET_FROZEN') {
        setFrozenBlocker(true);
      }
      toast.error(tErrors(apiErr.code));
    }
  });

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={t('form.title')}
      description={t('form.description')}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="cr-asset">{t('form.assetLabel')}</Label>
          <select
            id="cr-asset"
            {...form.register('assetId')}
            className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 py-1 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          >
            <option value="">{t('form.assetPlaceholder')}</option>
            {assets.map((asset) => (
              <option key={asset.id} value={asset.id}>
                {asset.code} — {asset.name} ({asset.status})
              </option>
            ))}
          </select>
        </div>

        {selectedAsset?.status === 'FROZEN_FOR_REFACTOR' ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div>
              <p className="font-semibold text-red-200">
                {t('form.frozenWarningTitle')}
              </p>
              <p className="mt-0.5 text-red-300/90">
                {t('form.frozenWarningDesc', { code: selectedAsset.code })}
              </p>
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cr-type">{t('form.typeLabel')}</Label>
            <select
              id="cr-type"
              {...form.register('type')}
              className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 py-1 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              <option value="NORMAL">{t('types.NORMAL')}</option>
              <option value="STANDARD">{t('types.STANDARD')}</option>
              <option value="EMERGENCY">{t('types.EMERGENCY')}</option>
            </select>
          </div>

          <div className="flex items-end pb-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                {...form.register('isRefactorOnly')}
                className="h-4 w-4 rounded border-border-subtle accent-accent-primary"
              />
              <span>{t('form.refactorOnlyLabel')}</span>
            </label>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="cr-title">{t('form.titleLabel')}</Label>
          <Input
            id="cr-title"
            placeholder={t('form.titlePlaceholder')}
            {...form.register('title')}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="cr-pr-url">{t('form.prUrlLabel')}</Label>
          <Input
            id="cr-pr-url"
            placeholder={t('form.prUrlPlaceholder')}
            {...form.register('prUrl')}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cr-start">{t('form.scheduledStartLabel')}</Label>
            <Input
              id="cr-start"
              type="datetime-local"
              {...form.register('scheduledStart')}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cr-end">{t('form.scheduledEndLabel')}</Label>
            <Input
              id="cr-end"
              type="datetime-local"
              {...form.register('scheduledEnd')}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="cr-rollback">{t('form.rollbackPlanLabel')}</Label>
            <span
              className={cn(
                'font-mono text-[11px] tabular-nums',
                rollbackLen >= 30 ? 'text-emerald-400' : 'text-amber-400',
              )}
            >
              {t('form.charCounter', { count: rollbackLen, min: 30 })}
            </span>
          </div>
          <textarea
            id="cr-rollback"
            rows={3}
            placeholder={t('form.rollbackPlanPlaceholder')}
            {...form.register('rollbackPlan')}
            className="w-full rounded-md border border-border-subtle bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="cr-test-plan">
              {t('form.postDeployTestPlanLabel')}
            </Label>
            <span
              className={cn(
                'font-mono text-[11px] tabular-nums',
                testPlanLen >= 30 ? 'text-emerald-400' : 'text-amber-400',
              )}
            >
              {t('form.charCounter', { count: testPlanLen, min: 30 })}
            </span>
          </div>
          <textarea
            id="cr-test-plan"
            rows={3}
            placeholder={t('form.postDeployTestPlanPlaceholder')}
            {...form.register('postDeployTestPlan')}
            className="w-full rounded-md border border-border-subtle bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          />
        </div>

        <DryRunPolicyTerminal
          workspaceId={workspaceId}
          assetId={selectedAssetId}
          assetCode={selectedAsset?.code}
          assetStatus={selectedAsset?.status}
          crType={crTypeValue}
          isRefactorOnly={isRefactorOnlyValue}
          rollbackPlan={rollbackPlanValue}
          postDeployTestPlan={postDeployTestPlanValue}
          scheduledStart={scheduledStartValue}
          scheduledEnd={scheduledEndValue}
          mode="create"
          forceFrozenBlocker={frozenBlocker}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            {tCommon('actions.cancel')}
          </Button>
          <Button type="submit" disabled={createCr.isPending}>
            {t('form.submit')}
          </Button>
        </div>
      </form>
    </FormModal>
  );
}

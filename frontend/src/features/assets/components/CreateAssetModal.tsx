'use client';

import { FormModal } from '@/components/shared/FormModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError } from '@/lib/api/client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useCreateAsset, useWorkspaceMembers } from '../api/assets-api';

const createAssetFormSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().min(2).max(160),
  type: z.enum([
    'SERVICE',
    'REPO',
    'DATABASE',
    'CLOUD_ACCOUNT',
    'SECRET_GROUP',
  ]),
  criticality: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
  debtCeilingHours: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .refine((v) => Number.parseFloat(v) > 0),
  primaryOwnerId: z.string().uuid(),
  backupOwnerId: z.string().optional(),
});

type CreateAssetFormValues = z.infer<typeof createAssetFormSchema>;

export function CreateAssetModal({
  open,
  onOpenChange,
  workspaceId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
}) {
  const t = useTranslations('assets');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');

  const { data: members = [] } = useWorkspaceMembers(workspaceId);
  const createAsset = useCreateAsset(workspaceId);

  const form = useForm<CreateAssetFormValues>({
    resolver: zodResolver(createAssetFormSchema),
    defaultValues: {
      code: '',
      name: '',
      type: 'SERVICE',
      criticality: 'HIGH',
      debtCeilingHours: '40.00',
      primaryOwnerId: '',
      backupOwnerId: '',
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await createAsset.mutateAsync({
        code: values.code.toUpperCase(),
        name: values.name,
        type: values.type,
        criticality: values.criticality,
        debtCeilingHours: values.debtCeilingHours,
        primaryOwnerId: values.primaryOwnerId,
        backupOwnerId: values.backupOwnerId ? values.backupOwnerId : null,
      });
      toast.success(t('toast.created'));
      form.reset();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        toast.error(tErrors(err.code as never));
      } else {
        toast.error(tErrors('INTERNAL_SERVER_ERROR'));
      }
    }
  });

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={t('form.createTitle')}
      description={t('form.createDescription')}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {tCommon('actions.cancel')}
          </Button>
          <Button
            type="submit"
            form="create-asset-form"
            disabled={createAsset.isPending}
          >
            {createAsset.isPending
              ? t('actions.creating')
              : t('actions.create')}
          </Button>
        </>
      }
    >
      <form id="create-asset-form" onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="asset-code">{t('form.code')}</Label>
            <Input
              id="asset-code"
              placeholder={t('form.codePlaceholder')}
              className="font-mono uppercase"
              {...form.register('code')}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="asset-ceiling">{t('form.debtCeilingHours')}</Label>
            <Input
              id="asset-ceiling"
              className="font-mono"
              {...form.register('debtCeilingHours')}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="asset-name">{t('form.name')}</Label>
          <Input
            id="asset-name"
            placeholder={t('form.namePlaceholder')}
            {...form.register('name')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="asset-type">{t('form.type')}</Label>
            <select
              id="asset-type"
              className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary"
              {...form.register('type')}
            >
              <option value="SERVICE">{t('types.SERVICE')}</option>
              <option value="REPO">{t('types.REPO')}</option>
              <option value="DATABASE">{t('types.DATABASE')}</option>
              <option value="CLOUD_ACCOUNT">{t('types.CLOUD_ACCOUNT')}</option>
              <option value="SECRET_GROUP">{t('types.SECRET_GROUP')}</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="asset-criticality">{t('form.criticality')}</Label>
            <select
              id="asset-criticality"
              className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary"
              {...form.register('criticality')}
            >
              <option value="CRITICAL">{t('criticality.CRITICAL')}</option>
              <option value="HIGH">{t('criticality.HIGH')}</option>
              <option value="MEDIUM">{t('criticality.MEDIUM')}</option>
              <option value="LOW">{t('criticality.LOW')}</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="asset-primary-owner">
              {t('form.primaryOwner')}
            </Label>
            <select
              id="asset-primary-owner"
              className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary"
              {...form.register('primaryOwnerId')}
            >
              <option value="">--</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.fullName} ({m.role})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="asset-backup-owner">{t('form.backupOwner')}</Label>
            <select
              id="asset-backup-owner"
              className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary"
              {...form.register('backupOwnerId')}
            >
              <option value="">{t('form.none')}</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.fullName} ({m.role})
                </option>
              ))}
            </select>
          </div>
        </div>
      </form>
    </FormModal>
  );
}

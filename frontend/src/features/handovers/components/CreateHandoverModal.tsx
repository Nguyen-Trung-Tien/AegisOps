'use client';

import { FormModal } from '@/components/shared/FormModal';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  useAssetsList,
  useWorkspaceMembers,
} from '@/features/assets/api/assets-api';
import { ApiClientError } from '@/lib/api/client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useCreateHandover } from '../api/handovers-api';

const createHandoverSchema = z.object({
  assetId: z.string().uuid(),
  toUserId: z.string().uuid(),
});

type CreateHandoverValues = z.infer<typeof createHandoverSchema>;

export function CreateHandoverModal({
  open,
  onOpenChange,
  workspaceId,
  initialAssetId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  initialAssetId?: string;
  onCreated?: (handoverId: string) => void;
}) {
  const t = useTranslations('handovers');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');

  const { data: assetsData } = useAssetsList({
    workspaceId,
    page: 1,
    limit: 100,
  });
  const { data: members = [] } = useWorkspaceMembers(workspaceId);
  const createHandover = useCreateHandover(workspaceId);

  const form = useForm<CreateHandoverValues>({
    resolver: zodResolver(createHandoverSchema),
    defaultValues: {
      assetId: initialAssetId ?? '',
      toUserId: '',
    },
  });

  useEffect(() => {
    if (initialAssetId) {
      form.setValue('assetId', initialAssetId);
    }
  }, [initialAssetId, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const created = await createHandover.mutateAsync(values);
      toast.success(t('toast.created'));
      form.reset();
      onOpenChange(false);
      onCreated?.(created.id);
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
      title={t('form.title')}
      description={t('form.description')}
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
            form="create-handover-form"
            disabled={createHandover.isPending}
          >
            {createHandover.isPending
              ? t('actions.creating')
              : t('actions.create')}
          </Button>
        </>
      }
    >
      <form id="create-handover-form" onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="ho-asset">{t('form.asset')}</Label>
          <select
            id="ho-asset"
            className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary"
            {...form.register('assetId')}
          >
            <option value="">--</option>
            {(assetsData?.items ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                [{a.code}] {a.name} ({a.criticality})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ho-to-user">{t('form.toUser')}</Label>
          <select
            id="ho-to-user"
            className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary"
            {...form.register('toUserId')}
          >
            <option value="">--</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.fullName} ({m.role})
              </option>
            ))}
          </select>
        </div>
      </form>
    </FormModal>
  );
}

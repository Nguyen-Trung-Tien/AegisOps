'use client';

import { FormModal } from '@/components/shared/FormModal';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ApiClientError } from '@/lib/api/client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { type AssetItem, useCreateDependency } from '../api/assets-api';

const createDepSchema = z.object({
  sourceAssetId: z.string().uuid(),
  targetAssetId: z.string().uuid(),
  dependencyType: z.enum(['HARD', 'SOFT']),
});

type CreateDepValues = z.infer<typeof createDepSchema>;

export function CreateDependencyModal({
  open,
  onOpenChange,
  workspaceId,
  assets,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  assets: AssetItem[];
}) {
  const t = useTranslations('assets');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');

  const createDep = useCreateDependency(workspaceId);

  const form = useForm<CreateDepValues>({
    resolver: zodResolver(createDepSchema),
    defaultValues: {
      sourceAssetId: '',
      targetAssetId: '',
      dependencyType: 'HARD',
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await createDep.mutateAsync(values);
      toast.success(t('toast.dependencyCreated'));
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
      title={t('dependencyForm.title')}
      description={t('dependencyForm.description')}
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
            form="create-dep-form"
            disabled={createDep.isPending}
          >
            {createDep.isPending ? t('actions.linking') : t('actions.link')}
          </Button>
        </>
      }
    >
      <form id="create-dep-form" onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="dep-source">{t('dependencyForm.sourceAsset')}</Label>
          <select
            id="dep-source"
            className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary"
            {...form.register('sourceAssetId')}
          >
            <option value="">--</option>
            {assets.map((a) => (
              <option key={a.id} value={a.id}>
                [{a.code}] {a.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="dep-target">{t('dependencyForm.targetAsset')}</Label>
          <select
            id="dep-target"
            className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary"
            {...form.register('targetAssetId')}
          >
            <option value="">--</option>
            {assets.map((a) => (
              <option key={a.id} value={a.id}>
                [{a.code}] {a.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="dep-type">{t('dependencyForm.dependencyType')}</Label>
          <select
            id="dep-type"
            className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary"
            {...form.register('dependencyType')}
          >
            <option value="HARD">{t('dependencyForm.hard')}</option>
            <option value="SOFT">{t('dependencyForm.soft')}</option>
          </select>
        </div>
      </form>
    </FormModal>
  );
}

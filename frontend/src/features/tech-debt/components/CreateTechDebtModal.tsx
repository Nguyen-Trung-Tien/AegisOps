'use client';

import { FormModal } from '@/components/shared/FormModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AssetItem } from '@/features/assets/api/assets-api';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useCreateTechDebt } from '../api/tech-debt-api';

const createDebtFormSchema = z.object({
  assetId: z.string().uuid(),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(3).max(4000),
  prUrl: z.string().trim().url().max(1000),
  principalHours: z.coerce.number().positive().max(100000),
  weeklyInterestRate: z.coerce.number().min(0).max(1),
});

type CreateDebtFormValues = z.infer<typeof createDebtFormSchema>;

interface CreateTechDebtModalProps {
  workspaceId: string;
  assets: AssetItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateTechDebtModal({
  workspaceId,
  assets,
  open,
  onOpenChange,
}: CreateTechDebtModalProps) {
  const t = useTranslations('techDebt.createModal');
  const tToasts = useTranslations('techDebt.toasts');
  const tErrors = useTranslations('errors');
  const tActions = useTranslations('actions');

  const createMutation = useCreateTechDebt(workspaceId);

  const form = useForm<CreateDebtFormValues>({
    resolver: zodResolver(createDebtFormSchema),
    defaultValues: {
      assetId: assets[0]?.id ?? '',
      title: '',
      description: '',
      prUrl: '',
      principalHours: 8,
      weeklyInterestRate: 0.1,
    },
  });

  const onSubmit = async (values: CreateDebtFormValues) => {
    try {
      await createMutation.mutateAsync({
        assetId: values.assetId,
        title: values.title,
        description: values.description,
        prUrl: values.prUrl,
        principalHours: values.principalHours,
        weeklyInterestRate: values.weeklyInterestRate,
      });
      toast.success(tToasts('created'));
      form.reset();
      onOpenChange(false);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={t('title')}
      description={t('description')}
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="debt-asset">{t('assetLabel')}</Label>
          <select
            id="debt-asset"
            {...form.register('assetId')}
            className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary"
          >
            {assets.map((asset) => (
              <option key={asset.id} value={asset.id}>
                {asset.code} — {asset.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="debt-title">{t('titleLabel')}</Label>
          <Input
            id="debt-title"
            placeholder={t('titlePlaceholder')}
            {...form.register('title')}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="debt-desc">{t('descriptionLabel')}</Label>
          <textarea
            id="debt-desc"
            rows={3}
            placeholder={t('descriptionPlaceholder')}
            {...form.register('description')}
            className="w-full rounded-md border border-border-subtle bg-elevated p-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-primary"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="debt-pr">{t('prUrlLabel')}</Label>
          <Input
            id="debt-pr"
            type="url"
            placeholder={t('prUrlPlaceholder')}
            {...form.register('prUrl')}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="debt-principal">{t('principalLabel')}</Label>
            <Input
              id="debt-principal"
              type="number"
              step="0.5"
              min="0.5"
              {...form.register('principalHours')}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="debt-rate">{t('rateLabel')}</Label>
            <Input
              id="debt-rate"
              type="number"
              step="0.01"
              min="0"
              max="1"
              {...form.register('weeklyInterestRate')}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            {tActions('cancel')}
          </Button>
          <Button type="submit" disabled={createMutation.isPending}>
            {t('submit')}
          </Button>
        </div>
      </form>
    </FormModal>
  );
}

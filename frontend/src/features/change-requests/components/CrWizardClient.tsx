'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAssetsList } from '@/features/assets/api/assets-api';
import { useTechDebtsList } from '@/features/tech-debt/api/tech-debt-api';
import { Link, useRouter } from '@/i18n/routing';
import { ApiClientError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  ArrowUpRight,
  Flame,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useCreateChangeRequest } from '../api/change-requests-api';
import { DryRunPolicyTerminal } from './DryRunPolicyTerminal';

const crSchema = z.object({
  assetId: z.string().uuid(),
  type: z.enum(['STANDARD', 'NORMAL', 'EMERGENCY']),
  title: z.string().min(5).max(200),
  prUrl: z.string().url(),
  isRefactorOnly: z.boolean(),
  rollbackPlan: z.string().min(30),
  postDeployTestPlan: z.string().min(30),
  scheduledStart: z.string().min(1),
  scheduledEnd: z.string().min(1),
});

type CrFormValues = z.infer<typeof crSchema>;

export function CrWizardClient() {
  const t = useTranslations('changeRequests');
  const tErrors = useTranslations('errors');
  const router = useRouter();
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const assetsQuery = useAssetsList({ workspaceId, page: 1, limit: 100 });
  const assets = assetsQuery.data?.items ?? [];

  const now = useMemo(() => new Date(), []);
  const defaultStart = useMemo(
    () => new Date(now.getTime() + 30 * 60 * 1000).toISOString().slice(0, 16),
    [now],
  );
  const defaultEnd = useMemo(
    () => new Date(now.getTime() + 150 * 60 * 1000).toISOString().slice(0, 16),
    [now],
  );

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CrFormValues>({
    resolver: zodResolver(crSchema),
    defaultValues: {
      assetId: '',
      type: 'NORMAL',
      title: '',
      prUrl: '',
      isRefactorOnly: false,
      rollbackPlan: '',
      postDeployTestPlan: '',
      scheduledStart: defaultStart,
      scheduledEnd: defaultEnd,
    },
  });

  const watchedAssetId = watch('assetId');
  const watchedType = watch('type');
  const watchedRefactor = watch('isRefactorOnly');
  const watchedRollback = watch('rollbackPlan');
  const watchedTestPlan = watch('postDeployTestPlan');
  const watchedStart = watch('scheduledStart');
  const watchedEnd = watch('scheduledEnd');

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === watchedAssetId) ?? null,
    [assets, watchedAssetId],
  );

  const openDebtsQuery = useTechDebtsList({
    workspaceId,
    assetId: watchedAssetId || undefined,
    status: 'OPEN',
    limit: 10,
  });
  const openDebts = watchedAssetId ? (openDebtsQuery.data?.items ?? []) : [];

  const createMutation = useCreateChangeRequest(workspaceId);

  const onSubmit = (values: CrFormValues) => {
    createMutation.mutate(
      {
        ...values,
        scheduledStart: new Date(values.scheduledStart).toISOString(),
        scheduledEnd: new Date(values.scheduledEnd).toISOString(),
      },
      {
        onSuccess: (created) => {
          toast.success(t('wizard.createdToast'));
          router.push(`/change-requests/${created.id}`);
        },
        onError: (err) => {
          const code =
            err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
          toast.error(tErrors.has(code) ? tErrors(code) : code);
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link
          href="/change-requests"
          className="inline-flex items-center gap-1.5 text-xs text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>{t('wizard.backToList')}</span>
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t('wizard.title')}
        </h1>
        <p className="text-sm text-text-secondary">{t('wizard.subtitle')}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: CR Form */}
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="min-w-0 space-y-5 lg:col-span-7"
        >
          <Card className="border-border-subtle bg-surface">
            <CardHeader>
              <CardTitle className="text-sm">
                {t('wizard.detailsCard')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cr-asset">{t('fields.asset')}</Label>
                  <select
                    id="cr-asset"
                    className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm"
                    {...register('assetId')}
                  >
                    <option value="">{t('wizard.selectAsset')}</option>
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} — {a.name} ({a.status})
                      </option>
                    ))}
                  </select>
                  {errors.assetId ? (
                    <p className="text-xs text-status-danger">
                      {errors.assetId.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cr-type">{t('fields.type')}</Label>
                  <select
                    id="cr-type"
                    className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm"
                    {...register('type')}
                  >
                    <option value="STANDARD">STANDARD</option>
                    <option value="NORMAL">NORMAL</option>
                    <option value="EMERGENCY">EMERGENCY</option>
                  </select>
                </div>
              </div>

              {selectedAsset?.status === 'FROZEN_FOR_REFACTOR' ? (
                <div className="space-y-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-red-400">
                    <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                    <span>{t('wizard.frozenBlockerTitle')}</span>
                  </div>
                  {openDebts.length > 0 ? (
                    <div className="space-y-1.5">
                      {openDebts.map((debt) => (
                        <div
                          key={debt.id}
                          className="flex items-center justify-between rounded bg-canvas/60 px-2.5 py-1.5 text-xs"
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <Flame
                              className="h-3.5 w-3.5 text-status-warning"
                              strokeWidth={1.75}
                            />
                            <span className="truncate">{debt.title}</span>
                          </span>
                          <Link
                            href="/tech-debt"
                            className="inline-flex shrink-0 items-center gap-1 font-medium text-accent-primary hover:underline"
                          >
                            <span>{t('wizard.goToPayoff')}</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="cr-title">{t('fields.title')}</Label>
                <Input
                  id="cr-title"
                  placeholder="Upgrade payment-core connection pool"
                  {...register('title')}
                />
                {errors.title ? (
                  <p className="text-xs text-status-danger">
                    {errors.title.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cr-pr">{t('fields.prUrl')}</Label>
                <Input
                  id="cr-pr"
                  placeholder="https://github.com/org/repo/pull/123"
                  {...register('prUrl')}
                />
                {errors.prUrl ? (
                  <p className="text-xs text-status-danger">
                    {errors.prUrl.message}
                  </p>
                ) : null}
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-elevated px-3 py-2.5">
                <div>
                  <p className="text-sm font-medium">
                    {t('fields.isRefactorOnly')}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {t('wizard.refactorHint')}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={watchedRefactor}
                  onChange={(e) => setValue('isRefactorOnly', e.target.checked)}
                  className="h-4 w-4 accent-indigo-500"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cr-start">{t('fields.scheduledStart')}</Label>
                  <Input
                    id="cr-start"
                    type="datetime-local"
                    {...register('scheduledStart')}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cr-end">{t('fields.scheduledEnd')}</Label>
                  <Input
                    id="cr-end"
                    type="datetime-local"
                    {...register('scheduledEnd')}
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="cr-rollback">
                    {t('fields.rollbackPlan')}
                  </Label>
                  <Badge
                    variant={
                      watchedRollback.trim().length >= 30
                        ? 'success'
                        : 'warning'
                    }
                    className="font-mono text-[10px] tabular-nums"
                  >
                    {watchedRollback.trim().length} / 30 chars
                  </Badge>
                </div>
                <textarea
                  id="cr-rollback"
                  rows={3}
                  className={cn(
                    'w-full rounded-md border border-border-subtle bg-elevated p-3 text-sm focus:outline-none focus:ring-1 focus:ring-accent-primary',
                  )}
                  {...register('rollbackPlan')}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="cr-testplan">
                    {t('fields.postDeployTestPlan')}
                  </Label>
                  <Badge
                    variant={
                      watchedTestPlan.trim().length >= 30
                        ? 'success'
                        : 'warning'
                    }
                    className="font-mono text-[10px] tabular-nums"
                  >
                    {watchedTestPlan.trim().length} / 30 chars
                  </Badge>
                </div>
                <textarea
                  id="cr-testplan"
                  rows={3}
                  className="w-full rounded-md border border-border-subtle bg-elevated p-3 text-sm focus:outline-none focus:ring-1 focus:ring-accent-primary"
                  {...register('postDeployTestPlan')}
                />
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={createMutation.isPending}
              >
                {createMutation.isPending ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    strokeWidth={1.75}
                  />
                ) : null}
                <span>{t('wizard.createDraft')}</span>
              </Button>
            </CardContent>
          </Card>
        </form>

        {/* Right 5 Cols: Sticky Dry-Run Policy Terminal */}
        <div className="min-w-0 lg:col-span-5">
          <div className="lg:sticky lg:top-4">
            <DryRunPolicyTerminal
              workspaceId={workspaceId}
              assetId={watchedAssetId}
              assetCode={selectedAsset?.code}
              assetStatus={selectedAsset?.status}
              crType={watchedType}
              isRefactorOnly={watchedRefactor}
              rollbackPlan={watchedRollback}
              postDeployTestPlan={watchedTestPlan}
              scheduledStart={
                watchedStart ? new Date(watchedStart).toISOString() : ''
              }
              scheduledEnd={
                watchedEnd ? new Date(watchedEnd).toISOString() : ''
              }
              mode="create"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

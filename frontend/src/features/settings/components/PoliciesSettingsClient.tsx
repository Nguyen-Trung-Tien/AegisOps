'use client';

import { ErrorState } from '@/components/shared/ErrorState';
import { RoleGate } from '@/components/shared/RoleGate';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiClientError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/auth-context';
import { Loader2, Sliders } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  type UpdateWorkspacePoliciesPayload,
  useUpdateWorkspacePoliciesMutation,
  useWorkspacePolicies,
} from '../api/settings-api';

export function PoliciesSettingsClient() {
  const t = useTranslations('settings');
  const tErrors = useTranslations('errors');
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const policiesQuery = useWorkspacePolicies(workspaceId);
  const updateMutation = useUpdateWorkspacePoliciesMutation(workspaceId);

  const [form, setForm] = useState<UpdateWorkspacePoliciesPayload>({
    spofVerifyDays: 90,
    maxJitTtlHours: 4,
    breakGlassReviewSlaHours: 24,
    trustScoreAbusePenalty: 25,
    trustScoreLockThreshold: 50,
    trustScoreLockDays: 7,
    minRollbackPlanChars: 30,
  });

  useEffect(() => {
    if (policiesQuery.data) {
      const { workspaceId: _w, updatedAt: _u, ...rest } = policiesQuery.data;
      setForm(rest);
    }
  }, [policiesQuery.data]);

  const fields: Array<{
    key: keyof UpdateWorkspacePoliciesPayload;
    min: number;
    max: number;
  }> = [
    { key: 'spofVerifyDays', min: 7, max: 365 },
    { key: 'maxJitTtlHours', min: 1, max: 24 },
    { key: 'breakGlassReviewSlaHours', min: 1, max: 72 },
    { key: 'trustScoreAbusePenalty', min: 5, max: 100 },
    { key: 'trustScoreLockThreshold', min: 0, max: 100 },
    { key: 'trustScoreLockDays', min: 1, max: 90 },
    { key: 'minRollbackPlanChars', min: 10, max: 500 },
  ];

  return (
    <RoleGate
      allowedRoles={['ADMIN_SECURITY']}
      fallback={<p className="text-sm text-status-danger">{t('forbidden')}</p>}
    >
      <div className="space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Sliders
              className="h-5 w-5 text-accent-primary"
              strokeWidth={1.75}
            />
            <span>{t('policies.title')}</span>
          </h1>
          <p className="text-sm text-text-secondary">
            {t('policies.subtitle')}
          </p>
        </div>

        <Card className="border-border-subtle bg-surface">
          <CardHeader>
            <CardTitle className="text-sm">{t('policies.cardTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            {policiesQuery.isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : policiesQuery.isError ? (
              <ErrorState
                error={policiesQuery.error}
                onRetry={() => void policiesQuery.refetch()}
              />
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateMutation.mutate(form, {
                    onSuccess: () => toast.success(t('policies.savedToast')),
                    onError: (err) => {
                      const code =
                        err instanceof ApiClientError
                          ? err.code
                          : 'INTERNAL_SERVER_ERROR';
                      toast.error(tErrors.has(code) ? tErrors(code) : code);
                    },
                  });
                }}
                className="grid gap-4 sm:grid-cols-2"
              >
                {fields.map((f) => (
                  <div key={f.key} className="space-y-1.5">
                    <Label htmlFor={f.key}>
                      {t(`policies.fields.${f.key}`)}
                    </Label>
                    <Input
                      id={f.key}
                      type="number"
                      min={f.min}
                      max={f.max}
                      value={form[f.key]}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          [f.key]: Number(e.target.value) || 0,
                        }))
                      }
                      className="font-mono tabular-nums"
                    />
                  </div>
                ))}

                <div className="sm:col-span-2">
                  <Button type="submit" disabled={updateMutation.isPending}>
                    {updateMutation.isPending ? (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        strokeWidth={1.75}
                      />
                    ) : null}
                    <span>{t('policies.save')}</span>
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </RoleGate>
  );
}

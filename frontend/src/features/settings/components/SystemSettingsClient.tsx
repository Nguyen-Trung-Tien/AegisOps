'use client';

import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { RoleGate } from '@/components/shared/RoleGate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiClientError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/auth-context';
import { Database, Flame, Play, ServerCog } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  useSystemHealth,
  useTriggerCompoundingJobMutation,
} from '../api/settings-api';

export function SystemSettingsClient() {
  const t = useTranslations('settings');
  const tErrors = useTranslations('errors');
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';
  const healthQuery = useSystemHealth();
  const jobMutation = useTriggerCompoundingJobMutation(workspaceId);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const pgStatus = healthQuery.data?.details?.postgres?.status ?? 'unknown';
  const redisStatus = healthQuery.data?.details?.redis?.status ?? 'unknown';

  return (
    <RoleGate
      allowedRoles={['ADMIN_SECURITY']}
      fallback={<p className="text-sm text-status-danger">{t('forbidden')}</p>}
    >
      <div className="space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <ServerCog
              className="h-5 w-5 text-accent-primary"
              strokeWidth={1.75}
            />
            <span>{t('system.title')}</span>
          </h1>
          <p className="text-sm text-text-secondary">{t('system.subtitle')}</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Card className="border-border-subtle bg-surface">
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <Database
                    className="h-4 w-4 text-accent-primary"
                    strokeWidth={1.75}
                  />
                  <span>PostgreSQL 17</span>
                </span>
                {healthQuery.isLoading ? (
                  <Skeleton className="h-5 w-16" />
                ) : (
                  <Badge variant={pgStatus === 'up' ? 'success' : 'danger'}>
                    {pgStatus.toUpperCase()}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-text-secondary">
              {t('system.pgDesc')}
            </CardContent>
          </Card>

          <Card className="border-border-subtle bg-surface">
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <ServerCog
                    className="h-4 w-4 text-accent-primary"
                    strokeWidth={1.75}
                  />
                  <span>Redis / Valkey</span>
                </span>
                {healthQuery.isLoading ? (
                  <Skeleton className="h-5 w-16" />
                ) : (
                  <Badge variant={redisStatus === 'up' ? 'success' : 'danger'}>
                    {redisStatus.toUpperCase()}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-text-secondary">
              {t('system.redisDesc')}
            </CardContent>
          </Card>
        </div>

        <Card className="border-border-subtle bg-surface">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Flame
                className="h-4 w-4 text-status-warning"
                strokeWidth={1.75}
              />
              <span>{t('system.jobsTitle')}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <p className="text-sm text-text-secondary">
              {t('system.compoundingDesc')}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmOpen(true)}
            >
              <Play className="h-4 w-4" strokeWidth={1.75} />
              <span>{t('system.triggerCompounding')}</span>
            </Button>
          </CardContent>
        </Card>

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={t('system.confirmTitle')}
          description={t('system.confirmDesc')}
          isLoading={jobMutation.isPending}
          onConfirm={() => {
            jobMutation.mutate(undefined, {
              onSuccess: () => {
                setConfirmOpen(false);
                toast.success(t('system.jobTriggeredToast'));
              },
              onError: (err) => {
                const code =
                  err instanceof ApiClientError
                    ? err.code
                    : 'INTERNAL_SERVER_ERROR';
                toast.error(tErrors.has(code) ? tErrors(code) : code);
              },
            });
          }}
        />
      </div>
    </RoleGate>
  );
}

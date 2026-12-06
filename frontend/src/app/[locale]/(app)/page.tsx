'use client';

import { DataTable } from '@/components/shared/DataTable';
import { ErrorState } from '@/components/shared/ErrorState';
import { RoleGate } from '@/components/shared/RoleGate';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useAuth } from '@/lib/auth/auth-context';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';

type MemberItem = components['schemas']['WorkspaceMembersResponseDto'][number];

export default function DashboardPage() {
  const t = useTranslations('dashboard');
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId;

  const membersQuery = useQuery({
    queryKey: ['workspace-members', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      if (!workspaceId) {
        return [];
      }
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/members',
        {
          params: { path: { workspaceId } },
        },
      );
      if (error || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<MemberItem[]>;
      return envelope.data ?? [];
    },
  });

  const columns: ColumnDef<MemberItem>[] = [
    {
      accessorKey: 'fullName',
      header: t('columns.name'),
      cell: ({ row }) => (
        <span className="font-medium text-text-primary">
          {row.original.fullName}
        </span>
      ),
    },
    {
      accessorKey: 'email',
      header: t('columns.email'),
      cell: ({ row }) => (
        <span className="font-mono text-xs text-text-secondary">
          {row.original.email}
        </span>
      ),
    },
    {
      accessorKey: 'role',
      header: t('columns.role'),
      cell: ({ row }) => (
        <Badge variant="default">{t(`roles.${row.original.role}`)}</Badge>
      ),
    },
    {
      accessorKey: 'trustScore',
      header: t('columns.trustScore'),
      cell: ({ row }) => (
        <span className="font-mono text-xs tabular-nums">
          {row.original.trustScore}/100
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t('title')}
          </h1>
          <p className="text-sm text-text-secondary">{t('subtitle')}</p>
        </div>

        <RoleGate allowedRoles={['ADMIN_SECURITY']}>
          <Badge variant="success">
            <ShieldCheck className="mr-1 h-3.5 w-3.5" />
            {t('roles.ADMIN_SECURITY')}
          </Badge>
        </RoleGate>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-text-secondary">
              {t('activeWorkspace')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-lg font-semibold">
              {activeWorkspace?.workspaceName ?? '-'}
            </div>
            <p className="font-mono text-xs text-text-secondary">
              {activeWorkspace?.workspaceSlug ?? '-'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-text-secondary">
              {t('currentRole')}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-accent-primary" />
            <span className="font-mono text-sm font-semibold">
              {activeWorkspace?.role ?? '-'}
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-text-secondary">
              {t('trustScore')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-mono text-2xl font-semibold tabular-nums">
              {activeWorkspace?.trustScore ?? 100}
            </div>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-text-secondary" />
          <h2 className="text-base font-semibold">{t('membersTitle')}</h2>
        </div>

        {membersQuery.isError ? (
          <ErrorState
            error={membersQuery.error}
            onRetry={() => void membersQuery.refetch()}
          />
        ) : (
          <DataTable
            columns={columns}
            data={membersQuery.data ?? []}
            isLoading={membersQuery.isLoading}
            emptyTitle={t('membersEmptyTitle')}
            emptyDescription={t('membersEmptyDesc')}
          />
        )}
      </section>
    </div>
  );
}

'use client';

import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { ErrorState } from '@/components/shared/ErrorState';
import { FormModal } from '@/components/shared/FormModal';
import { RoleGate } from '@/components/shared/RoleGate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkspaceMembers } from '@/features/assets/api/assets-api';
import { ApiClientError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/auth-context';
import { RotateCcw, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  useAddMemberMutation,
  useResetTrustScoreMutation,
  useUpdateMemberRoleMutation,
} from '../api/settings-api';

const ROLES = ['ADMIN_SECURITY', 'TECH_LEAD', 'DEVELOPER', 'QA_PM'] as const;

export function TeamSettingsClient() {
  const t = useTranslations('settings');
  const tErrors = useTranslations('errors');
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const membersQuery = useWorkspaceMembers(workspaceId);
  const addMutation = useAddMemberMutation(workspaceId);
  const roleMutation = useUpdateMemberRoleMutation(workspaceId);
  const resetMutation = useResetTrustScoreMutation(workspaceId);

  const [addOpen, setAddOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<(typeof ROLES)[number]>('DEVELOPER');
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);

  const handleError = (err: unknown) => {
    const code =
      err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
    toast.error(tErrors.has(code) ? tErrors(code) : code);
  };

  return (
    <RoleGate
      allowedRoles={['ADMIN_SECURITY']}
      fallback={<p className="text-sm text-status-danger">{t('forbidden')}</p>}
    >
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <Users
                className="h-5 w-5 text-accent-primary"
                strokeWidth={1.75}
              />
              <span>{t('team.title')}</span>
            </h1>
            <p className="text-sm text-text-secondary">{t('team.subtitle')}</p>
          </div>
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <UserPlus className="h-4 w-4" strokeWidth={1.75} />
            <span>{t('team.addMember')}</span>
          </Button>
        </div>

        <Card className="border-border-subtle bg-surface">
          <CardContent className="pt-6">
            {membersQuery.isLoading ? (
              <Skeleton className="h-48 w-full" />
            ) : membersQuery.isError ? (
              <ErrorState
                error={membersQuery.error}
                onRetry={() => void membersQuery.refetch()}
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border-subtle">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border-subtle bg-elevated text-xs text-text-secondary">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">
                        {t('team.columns.name')}
                      </th>
                      <th className="px-4 py-2.5 font-medium">
                        {t('team.columns.email')}
                      </th>
                      <th className="px-4 py-2.5 font-medium">
                        {t('team.columns.role')}
                      </th>
                      <th className="px-4 py-2.5 font-medium">
                        {t('team.columns.trustScore')}
                      </th>
                      <th className="px-4 py-2.5 font-medium">
                        {t('team.columns.twoFa')}
                      </th>
                      <th className="px-4 py-2.5 text-right font-medium">
                        {t('team.columns.actions')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {(membersQuery.data ?? []).map((member) => (
                      <tr
                        key={member.memberId}
                        className="hover:bg-elevated/50"
                      >
                        <td className="px-4 py-3 font-medium">
                          {member.fullName}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-text-secondary">
                          {member.email}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={member.role}
                            onChange={(e) =>
                              roleMutation.mutate(
                                {
                                  memberId: member.memberId,
                                  role: e.target
                                    .value as (typeof ROLES)[number],
                                },
                                {
                                  onSuccess: () =>
                                    toast.success(t('team.roleUpdated')),
                                  onError: handleError,
                                },
                              )
                            }
                            className="h-8 rounded border border-border-subtle bg-elevated px-2 font-mono text-xs"
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              member.trustScore < 50
                                ? 'danger'
                                : member.trustScore < 80
                                  ? 'warning'
                                  : 'success'
                            }
                            className="font-mono tabular-nums"
                          >
                            {member.trustScore}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              member.totpEnabled ? 'success' : 'secondary'
                            }
                            className="gap-1"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            <span>{member.totpEnabled ? '2FA ON' : 'OFF'}</span>
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setResetTargetId(member.memberId)}
                          >
                            <RotateCcw
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                            />
                            <span>{t('team.resetTrust')}</span>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <FormModal
          open={addOpen}
          onOpenChange={setAddOpen}
          title={t('team.addMember')}
          description={t('team.addMemberDesc')}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addMutation.mutate(
                { email: newEmail, role: newRole },
                {
                  onSuccess: () => {
                    toast.success(t('team.memberAdded'));
                    setAddOpen(false);
                    setNewEmail('');
                  },
                  onError: handleError,
                },
              );
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>{t('team.columns.email')}</Label>
              <Input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="engineer@aegisops.local"
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t('team.columns.role')}</Label>
              <select
                value={newRole}
                onChange={(e) =>
                  setNewRole(e.target.value as (typeof ROLES)[number])
                }
                className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddOpen(false)}
              >
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={addMutation.isPending}>
                {t('team.addMember')}
              </Button>
            </div>
          </form>
        </FormModal>

        <ConfirmDialog
          open={Boolean(resetTargetId)}
          onOpenChange={(open) => !open && setResetTargetId(null)}
          title={t('team.resetTrustTitle')}
          description={t('team.resetTrustDesc')}
          isLoading={resetMutation.isPending}
          onConfirm={() => {
            if (!resetTargetId) return;
            resetMutation.mutate(resetTargetId, {
              onSuccess: () => {
                setResetTargetId(null);
                toast.success(t('team.trustResetToast'));
              },
              onError: handleError,
            });
          }}
        />
      </div>
    </RoleGate>
  );
}

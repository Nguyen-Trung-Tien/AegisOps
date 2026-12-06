'use client';

import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { type WorkspaceRole, useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { UserCog } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

type LoginResponse = components['schemas']['LoginResponseDto'];

const SEED_ACCOUNTS: ReadonlyArray<{
  role: WorkspaceRole;
  shortLabel: string;
  email: string;
}> = [
  {
    role: 'ADMIN_SECURITY',
    shortLabel: 'ADMIN',
    email: 'admin@aegisops.local',
  },
  { role: 'TECH_LEAD', shortLabel: 'LEAD', email: 'techlead@aegisops.local' },
  { role: 'DEVELOPER', shortLabel: 'DEV', email: 'dev@aegisops.local' },
  { role: 'QA_PM', shortLabel: 'QA/PM', email: 'qapm@aegisops.local' },
];

interface DevRoleSwitcherProps {
  collapsed?: boolean;
}

export function DevRoleSwitcher({ collapsed = false }: DevRoleSwitcherProps) {
  const t = useTranslations('devSwitcher');
  const tErrors = useTranslations('errors');
  const { activeWorkspace, setSessionUser } = useAuth();
  const queryClient = useQueryClient();

  const switchMutation = useMutation({
    mutationFn: async (email: string) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/auth/dev-switch',
        {
          body: { email },
        },
      );
      if (error || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<LoginResponse>;
      return envelope.data;
    },
    onSuccess: (payload) => {
      setSessionUser(payload.accessToken, payload.user);
      void queryClient.invalidateQueries();
      toast.success(
        t('switched', {
          name: payload.user.fullName,
          role: payload.user.workspaces[0]?.role ?? '',
        }),
      );
    },
    onError: (err) => {
      const apiErr = extractApiError(err);
      toast.error(
        tErrors.has(apiErr.code)
          ? tErrors(apiErr.code)
          : tErrors('INTERNAL_SERVER_ERROR'),
      );
    },
  });

  if (process.env.NODE_ENV !== 'development') {
    return null;
  }

  if (collapsed) {
    return null;
  }

  return (
    <div className="rounded-lg border border-dashed border-border-strong bg-elevated/60 p-2">
      <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
        <UserCog className="h-3 w-3 text-accent-primary" />
        <span>{t('title')}</span>
      </div>
      <div className="grid grid-cols-2 gap-1">
        {SEED_ACCOUNTS.map((acc) => {
          const isCurrent = activeWorkspace?.role === acc.role;
          return (
            <button
              key={acc.role}
              type="button"
              disabled={switchMutation.isPending || isCurrent}
              onClick={() => switchMutation.mutate(acc.email)}
              className={cn(
                'cursor-pointer rounded border px-1.5 py-1 font-mono text-[10px] font-medium transition-colors disabled:cursor-default',
                isCurrent
                  ? 'border-accent-primary/50 bg-accent-primary/15 text-accent-primary'
                  : 'border-border-subtle bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary',
              )}
              title={acc.email}
            >
              {acc.shortLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}

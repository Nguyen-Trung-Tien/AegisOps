'use client';

import { ErrorState } from '@/components/shared/ErrorState';
import { useWorkspaceEvents } from '@/lib/api/use-workspace-events';
import { useAuth } from '@/lib/auth/auth-context';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import {
  useInterruptsList,
  useMemberFocusStatuses,
  useMyFocusStatus,
} from '../api/firewall-api';
import { FocusCard } from './FocusCard';
import { IncomingInterruptsList } from './IncomingInterruptsList';
import { SendInterruptForm } from './SendInterruptForm';

export function FirewallDashboard() {
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';

  const [direction, setDirection] = useQueryState(
    'tab',
    parseAsStringLiteral(['incoming', 'outgoing']).withDefault('incoming'),
  );

  useWorkspaceEvents(workspaceId);

  const focusQuery = useMyFocusStatus(workspaceId);
  const membersQuery = useMemberFocusStatuses(workspaceId);
  const interruptsQuery = useInterruptsList(workspaceId, direction);

  if (focusQuery.isError || interruptsQuery.isError) {
    return (
      <ErrorState
        error={focusQuery.error ?? interruptsQuery.error}
        onRetry={() => {
          void focusQuery.refetch();
          void interruptsQuery.refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <FocusCard workspaceId={workspaceId} focusStatus={focusQuery.data} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <SendInterruptForm
            workspaceId={workspaceId}
            members={membersQuery.data ?? []}
            myTrustScore={focusQuery.data?.trustScore ?? 100}
            myOverrideBlockedUntil={
              focusQuery.data?.overrideBlockedUntil ?? null
            }
          />
        </div>

        <div className="lg:col-span-7">
          <IncomingInterruptsList
            workspaceId={workspaceId}
            items={interruptsQuery.data?.items ?? []}
            direction={direction}
            onDirectionChange={(next) => void setDirection(next)}
          />
        </div>
      </div>
    </div>
  );
}

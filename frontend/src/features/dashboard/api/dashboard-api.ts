'use client';

import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useQuery } from '@tanstack/react-query';

export type DashboardSummary =
  components['schemas']['DashboardSummaryResponseDto']['data'];
export type PendingCrSummary = DashboardSummary['pendingCrs'][number];
export type SpofAlertSummary = DashboardSummary['spofAlerts'][number];

export const dashboardKeys = {
  summary: (workspaceId: string) =>
    ['dashboard', 'summary', workspaceId] as const,
};

export function useDashboardSummary(workspaceId: string | undefined) {
  return useQuery({
    queryKey: dashboardKeys.summary(workspaceId ?? ''),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      if (!workspaceId) {
        throw new Error('Missing workspaceId');
      }
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/dashboard/summary',
        {
          params: { path: { workspaceId } },
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<DashboardSummary>;
      return envelope.data;
    },
  });
}

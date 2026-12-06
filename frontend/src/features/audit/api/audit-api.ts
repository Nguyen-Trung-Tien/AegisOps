'use client';

import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useQuery } from '@tanstack/react-query';

export type AuditLogsListData =
  components['schemas']['AuditLogsListResponseDto']['data'];
export type AuditLogItem = AuditLogsListData['items'][number];

export interface AuditLogsFilterParams {
  workspaceId: string | undefined;
  page?: number;
  limit?: number;
  actorId?: string;
  action?: string;
  entityType?: string;
  from?: string;
  to?: string;
}

export const auditKeys = {
  list: (params: AuditLogsFilterParams) => ['audit-logs', params] as const,
};

export function useAuditLogs(params: AuditLogsFilterParams) {
  return useQuery({
    queryKey: auditKeys.list(params),
    enabled: Boolean(params.workspaceId),
    queryFn: async () => {
      if (!params.workspaceId) {
        throw new Error('Missing workspaceId');
      }
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/audit-logs',
        {
          params: {
            path: { workspaceId: params.workspaceId },
            query: {
              page: params.page ?? 1,
              limit: params.limit ?? 20,
              ...(params.actorId ? { actorId: params.actorId } : {}),
              ...(params.action ? { action: params.action } : {}),
              ...(params.entityType ? { entityType: params.entityType } : {}),
              ...(params.from ? { from: params.from } : {}),
              ...(params.to ? { to: params.to } : {}),
            },
          },
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<AuditLogsListData>;
      return envelope.data;
    },
  });
}

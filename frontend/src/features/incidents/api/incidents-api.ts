'use client';

import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type PirItem = components['schemas']['PirItemResponseDto'];
export type CreatePirPayload = components['schemas']['CreatePirDto'];
export type UpdatePirPayload = components['schemas']['UpdatePirDto'];
export type ConvertPirToDebtPayload =
  components['schemas']['ConvertPirActionToDebtDto'];

export const incidentsKeys = {
  all: ['incidents'] as const,
  list: (workspaceId: string, status?: string) =>
    ['incidents', 'list', workspaceId, status ?? 'ALL'] as const,
};

export function useIncidentsList(
  workspaceId: string,
  status?: 'OPEN' | 'IN_REVIEW' | 'RESOLVED',
) {
  return useQuery<PirItem[]>({
    queryKey: incidentsKeys.list(workspaceId, status),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/incidents',
        {
          params: {
            path: { workspaceId },
            query: { status },
          },
        },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return (data as unknown as ApiEnvelope<PirItem[]>).data;
    },
  });
}

export function useCreatePirMutation(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreatePirPayload) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/incidents',
        { params: { path: { workspaceId } }, body },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return (data as unknown as ApiEnvelope<PirItem>).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: incidentsKeys.all });
    },
  });
}

export function useUpdatePirMutation(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      pirId,
      ...body
    }: { pirId: string } & UpdatePirPayload) => {
      const { data, error, response } = await apiClient.PATCH(
        '/api/v1/workspaces/{workspaceId}/incidents/{pirId}',
        { params: { path: { workspaceId, pirId } }, body },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return (data as unknown as ApiEnvelope<PirItem>).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: incidentsKeys.all });
    },
  });
}

export function useConvertPirActionToDebtMutation(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      pirId,
      itemId,
      ...body
    }: { pirId: string; itemId: string } & ConvertPirToDebtPayload) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/incidents/{pirId}/action-items/{itemId}/convert-to-debt',
        { params: { path: { workspaceId, pirId, itemId } }, body },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: incidentsKeys.all });
      void qc.invalidateQueries({ queryKey: ['tech-debts'] });
    },
  });
}

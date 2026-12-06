'use client';

import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type ChangeRequestItem =
  components['schemas']['ChangeRequestListResponseDto']['data'][number];
export type CrAuditLogItem =
  components['schemas']['CrAuditLogListResponseDto']['data'][number];
export type FreezeWindowItem =
  components['schemas']['FreezeWindowListResponseDto']['data'][number];
export type CreateChangeRequestPayload =
  components['schemas']['CreateChangeRequestDto'];
export type TransitionChangeRequestPayload =
  components['schemas']['TransitionChangeRequestDto'];
export type CreateFreezeWindowPayload =
  components['schemas']['CreateFreezeWindowDto'];
export type UpdateFreezeWindowPayload =
  components['schemas']['UpdateFreezeWindowDto'];

export interface ChangeRequestsQueryParams {
  workspaceId: string;
  status?: ChangeRequestItem['status'];
  type?: ChangeRequestItem['type'];
  assetId?: string;
  search?: string;
}

export const changeRequestKeys = {
  all: ['change-requests'] as const,
  list: (params: ChangeRequestsQueryParams) =>
    ['change-requests', 'list', params] as const,
  detail: (workspaceId: string, crId: string) =>
    ['change-requests', 'detail', workspaceId, crId] as const,
  auditLogs: (workspaceId: string, crId: string) =>
    ['change-requests', 'audit-logs', workspaceId, crId] as const,
  freezeWindows: (workspaceId: string) =>
    ['freeze-windows', workspaceId] as const,
};

export function useChangeRequestsList(params: ChangeRequestsQueryParams) {
  return useQuery<ChangeRequestItem[]>({
    queryKey: changeRequestKeys.list(params),
    enabled: Boolean(params.workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/change-requests',
        {
          params: {
            path: { workspaceId: params.workspaceId },
            query: {
              status: params.status,
              type: params.type,
              assetId: params.assetId,
              search: params.search,
            },
          },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as ApiEnvelope<ChangeRequestItem[]>).data;
    },
  });
}

export function useChangeRequestDetail(
  workspaceId: string | undefined,
  crId: string | undefined,
) {
  return useQuery<ChangeRequestItem>({
    queryKey: changeRequestKeys.detail(workspaceId ?? '', crId ?? ''),
    enabled: Boolean(workspaceId && crId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/change-requests/{crId}',
        {
          params: {
            path: { workspaceId: workspaceId ?? '', crId: crId ?? '' },
          },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as ApiEnvelope<ChangeRequestItem>).data;
    },
  });
}

export function useCrAuditLogs(workspaceId: string, crId: string | null) {
  return useQuery<CrAuditLogItem[]>({
    queryKey: changeRequestKeys.auditLogs(workspaceId, crId ?? ''),
    enabled: Boolean(workspaceId && crId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/change-requests/{crId}/audit-logs',
        {
          params: {
            path: { workspaceId, crId: crId ?? '' },
          },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as ApiEnvelope<CrAuditLogItem[]>).data;
    },
  });
}

export function useCreateChangeRequest(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation<ChangeRequestItem, unknown, CreateChangeRequestPayload>({
    mutationFn: async (body) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/change-requests',
        {
          params: { path: { workspaceId } },
          body,
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as ApiEnvelope<ChangeRequestItem>).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: changeRequestKeys.all });
    },
  });
}

export function useSubmitChangeRequest(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation<
    ChangeRequestItem,
    unknown,
    { crId: string; version: number }
  >({
    mutationFn: async ({ crId, version }) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/change-requests/{crId}/submit',
        {
          params: { path: { workspaceId, crId } },
          body: { version },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as ApiEnvelope<ChangeRequestItem>).data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: changeRequestKeys.all });
      void qc.invalidateQueries({
        queryKey: changeRequestKeys.auditLogs(workspaceId, vars.crId),
      });
    },
  });
}

export function useApproveChangeRequest(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation<
    ChangeRequestItem,
    unknown,
    { crId: string; version: number }
  >({
    mutationFn: async ({ crId, version }) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/change-requests/{crId}/approve',
        {
          params: { path: { workspaceId, crId } },
          body: { version },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as ApiEnvelope<ChangeRequestItem>).data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: changeRequestKeys.all });
      void qc.invalidateQueries({
        queryKey: changeRequestKeys.auditLogs(workspaceId, vars.crId),
      });
    },
  });
}

export function useRejectChangeRequest(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation<
    ChangeRequestItem,
    unknown,
    { crId: string; version: number }
  >({
    mutationFn: async ({ crId, version }) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/change-requests/{crId}/reject',
        {
          params: { path: { workspaceId, crId } },
          body: { version },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as ApiEnvelope<ChangeRequestItem>).data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: changeRequestKeys.all });
      void qc.invalidateQueries({
        queryKey: changeRequestKeys.auditLogs(workspaceId, vars.crId),
      });
    },
  });
}

export function useTransitionChangeRequest(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation<
    ChangeRequestItem,
    unknown,
    { crId: string } & TransitionChangeRequestPayload
  >({
    mutationFn: async ({ crId, ...body }) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/change-requests/{crId}/transition',
        {
          params: { path: { workspaceId, crId } },
          body,
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as ApiEnvelope<ChangeRequestItem>).data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: changeRequestKeys.all });
      void qc.invalidateQueries({
        queryKey: changeRequestKeys.auditLogs(workspaceId, vars.crId),
      });
    },
  });
}

export function useFreezeWindowsList(workspaceId: string) {
  return useQuery<FreezeWindowItem[]>({
    queryKey: changeRequestKeys.freezeWindows(workspaceId),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/freeze-windows',
        {
          params: { path: { workspaceId } },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as ApiEnvelope<FreezeWindowItem[]>).data;
    },
  });
}

export function useCreateFreezeWindow(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation<FreezeWindowItem, unknown, CreateFreezeWindowPayload>({
    mutationFn: async (body) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/freeze-windows',
        {
          params: { path: { workspaceId } },
          body,
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as ApiEnvelope<FreezeWindowItem>).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: changeRequestKeys.freezeWindows(workspaceId),
      });
      void qc.invalidateQueries({ queryKey: changeRequestKeys.all });
    },
  });
}

export function useUpdateFreezeWindow(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation<
    FreezeWindowItem,
    unknown,
    { freezeWindowId: string } & UpdateFreezeWindowPayload
  >({
    mutationFn: async ({ freezeWindowId, ...body }) => {
      const { data, error, response } = await apiClient.PATCH(
        '/api/v1/workspaces/{workspaceId}/freeze-windows/{freezeWindowId}',
        {
          params: { path: { workspaceId, freezeWindowId } },
          body,
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as ApiEnvelope<FreezeWindowItem>).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: changeRequestKeys.freezeWindows(workspaceId),
      });
      void qc.invalidateQueries({ queryKey: changeRequestKeys.all });
    },
  });
}

export function useDeleteFreezeWindow(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation<void, unknown, string>({
    mutationFn: async (freezeWindowId) => {
      const { error, response } = await apiClient.DELETE(
        '/api/v1/workspaces/{workspaceId}/freeze-windows/{freezeWindowId}',
        {
          params: { path: { workspaceId, freezeWindowId } },
        },
      );
      if (!response.ok) {
        throw extractApiError(error, response.status);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: changeRequestKeys.freezeWindows(workspaceId),
      });
      void qc.invalidateQueries({ queryKey: changeRequestKeys.all });
    },
  });
}

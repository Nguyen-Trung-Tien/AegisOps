'use client';

import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type AssetItem = components['schemas']['AssetItemResponseDto'];
export type AssetListResponse = components['schemas']['AssetListResponseDto'];
export type AssetGraphResponse = components['schemas']['AssetGraphResponseDto'];
export type AssetDependency =
  components['schemas']['AssetDependencyResponseDto'];
export type CreateAssetPayload = components['schemas']['CreateAssetDto'];
export type CreateDependencyPayload =
  components['schemas']['CreateDependencyDto'];
export type WorkspaceMember =
  components['schemas']['WorkspaceMembersResponseDto'][number];

export interface AssetsQueryParams {
  workspaceId: string;
  search?: string;
  status?: AssetItem['status'];
  criticality?: AssetItem['criticality'];
  spofOnly?: boolean;
  page?: number;
  limit?: number;
}

export const assetsKeys = {
  all: ['assets'] as const,
  list: (params: AssetsQueryParams) => ['assets', 'list', params] as const,
  detail: (workspaceId: string, assetId: string) =>
    ['assets', 'detail', workspaceId, assetId] as const,
  graph: (workspaceId: string) => ['assets', 'graph', workspaceId] as const,
  members: (workspaceId: string) =>
    ['workspaces', workspaceId, 'members'] as const,
};

export function useWorkspaceMembers(workspaceId: string | undefined) {
  return useQuery<WorkspaceMember[]>({
    queryKey: assetsKeys.members(workspaceId ?? ''),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/members',
        { params: { path: { workspaceId: workspaceId ?? '' } } },
      );
      if (error || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<WorkspaceMember[]>;
      return envelope.data;
    },
  });
}

export function useAssetsList(params: AssetsQueryParams) {
  return useQuery<AssetListResponse>({
    queryKey: assetsKeys.list(params),
    enabled: Boolean(params.workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/assets',
        {
          params: {
            path: { workspaceId: params.workspaceId },
            query: {
              search: params.search || undefined,
              status: params.status || undefined,
              criticality: params.criticality || undefined,
              spofOnly: params.spofOnly ? 'true' : undefined,
              page: params.page ?? 1,
              limit: params.limit ?? 20,
            },
          },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<AssetListResponse>;
      return envelope.data;
    },
  });
}

export function useAssetGraph(workspaceId: string | undefined) {
  return useQuery<AssetGraphResponse>({
    queryKey: assetsKeys.graph(workspaceId ?? ''),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/assets/graph',
        {
          params: { path: { workspaceId: workspaceId ?? '' } },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<AssetGraphResponse>;
      return envelope.data;
    },
  });
}

export function useCreateAsset(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateAssetPayload) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/assets',
        {
          params: { path: { workspaceId } },
          body,
        },
      );
      if (error || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<AssetItem>;
      return envelope.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: assetsKeys.all });
    },
  });
}

export function useAssetDetail(
  workspaceId: string | undefined,
  assetId: string | undefined,
) {
  return useQuery<AssetItem>({
    queryKey: assetsKeys.detail(workspaceId ?? '', assetId ?? ''),
    enabled: Boolean(workspaceId && assetId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/assets/{assetId}',
        {
          params: {
            path: {
              workspaceId: workspaceId ?? '',
              assetId: assetId ?? '',
            },
          },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as unknown as ApiEnvelope<AssetItem>).data;
    },
  });
}

export function useVerifyBackupAccess(workspaceId: string, assetId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/assets/{assetId}/verify-backup-access',
        {
          params: { path: { workspaceId, assetId } },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as unknown as ApiEnvelope<AssetItem>).data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: assetsKeys.all });
    },
  });
}

export function useCreateDependency(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateDependencyPayload) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/assets/dependencies',
        {
          params: { path: { workspaceId } },
          body,
        },
      );
      if (error || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<AssetDependency>;
      return envelope.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: assetsKeys.all });
    },
  });
}

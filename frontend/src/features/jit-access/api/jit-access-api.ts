'use client';

import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type JitGrantItem = components['schemas']['JitGrantSingleResponseDto'];
export type BreakGlassPayload = components['schemas']['BreakGlassRequestDto'];
export type TotpSetupResult = components['schemas']['TotpSetupResponseDto'];

export const jitGrantKeys = {
  all: (workspaceId: string) => ['jit-grants', workspaceId] as const,
  list: (
    workspaceId: string,
    filter?: {
      status?: JitGrantItem['status'];
      grantType?: JitGrantItem['grantType'];
      pendingReview?: boolean;
    },
  ) => ['jit-grants', workspaceId, 'list', filter ?? {}] as const,
};

export function useJitGrantsList(
  workspaceId: string,
  filter?: {
    status?: JitGrantItem['status'];
    grantType?: JitGrantItem['grantType'];
    pendingReview?: boolean;
  },
) {
  return useQuery({
    queryKey: jitGrantKeys.list(workspaceId, filter),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/jit-grants',
        {
          params: {
            path: { workspaceId },
            query: filter,
          },
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<JitGrantItem[]>;
      return envelope.data;
    },
  });
}

export function useActivateBreakGlassMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: BreakGlassPayload) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/jit-grants/break-glass',
        {
          params: { path: { workspaceId } },
          body,
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<JitGrantItem>;
      return envelope.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: jitGrantKeys.all(workspaceId),
      });
    },
  });
}

export function useRevokeJitGrantMutation(
  workspaceId: string,
  onErrorCallback?: (error: unknown) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (grantId: string) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/jit-grants/{grantId}/revoke',
        {
          params: { path: { workspaceId, grantId } },
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<JitGrantItem>;
      return envelope.data;
    },
    onMutate: async (grantId: string) => {
      await queryClient.cancelQueries({
        queryKey: jitGrantKeys.all(workspaceId),
      });

      const previousSnapshots = queryClient.getQueriesData<JitGrantItem[]>({
        queryKey: jitGrantKeys.all(workspaceId),
      });

      queryClient.setQueriesData<JitGrantItem[]>(
        { queryKey: jitGrantKeys.all(workspaceId) },
        (old) =>
          old?.map((item) =>
            item.id === grantId
              ? {
                  ...item,
                  status: 'REVOKED',
                  revokedAt: new Date().toISOString(),
                }
              : item,
          ),
      );

      return { previousSnapshots };
    },
    onError: (err, _grantId, context) => {
      if (context?.previousSnapshots) {
        for (const [key, snapshot] of context.previousSnapshots) {
          queryClient.setQueryData(key, snapshot);
        }
      }
      onErrorCallback?.(err);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: jitGrantKeys.all(workspaceId),
      });
    },
  });
}

export function usePostHocReviewMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (grantId: string) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/jit-grants/{grantId}/post-hoc-review',
        {
          params: { path: { workspaceId, grantId } },
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<JitGrantItem>;
      return envelope.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: jitGrantKeys.all(workspaceId),
      });
    },
  });
}

export function useTotpSetupMutation() {
  return useMutation({
    mutationFn: async () => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/auth/totp/setup',
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<TotpSetupResult>;
      return envelope.data;
    },
  });
}

export function useTotpVerifyMutation() {
  return useMutation({
    mutationFn: async (totpCode: string) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/auth/totp/verify',
        { body: { totpCode } },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<{ totpEnabled: boolean }>;
      return envelope.data;
    },
  });
}

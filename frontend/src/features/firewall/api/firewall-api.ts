'use client';

import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type MyFocusStatus = components['schemas']['MyFocusStatusResponseDto'];
export type MemberFocusStatus = components['schemas']['MemberFocusStatusDto'];
export type StartFocusPayload = components['schemas']['StartFocusSessionDto'];
export type EndFocusResult = components['schemas']['EndFocusResponseDto'];
export type InterruptItem = components['schemas']['InterruptRequestItemDto'];
export type ListInterruptsResult =
  components['schemas']['ListInterruptsResponseDto'];
export type CreateInterruptPayload =
  components['schemas']['CreateInterruptDto'];
export type FlagAbuseResult = components['schemas']['FlagAbuseResponseDto'];

export const firewallKeys = {
  all: (workspaceId: string) => ['firewall', workspaceId] as const,
  focusMe: (workspaceId: string) =>
    ['firewall', workspaceId, 'focus-me'] as const,
  members: (workspaceId: string) =>
    ['firewall', workspaceId, 'members'] as const,
  interrupts: (
    workspaceId: string,
    direction: 'incoming' | 'outgoing' | 'all' = 'all',
  ) => ['firewall', workspaceId, 'interrupts', direction] as const,
};

export function useMyFocusStatus(workspaceId: string) {
  return useQuery({
    queryKey: firewallKeys.focusMe(workspaceId),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/firewall/focus/me',
        {
          params: { path: { workspaceId } },
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<MyFocusStatus>;
      return envelope.data;
    },
  });
}

export function useMemberFocusStatuses(workspaceId: string) {
  return useQuery({
    queryKey: firewallKeys.members(workspaceId),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/firewall/focus/members',
        {
          params: { path: { workspaceId } },
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<MemberFocusStatus[]>;
      return envelope.data;
    },
  });
}

export function useStartFocusMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: StartFocusPayload) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/firewall/focus/start',
        {
          params: { path: { workspaceId } },
          body,
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: firewallKeys.all(workspaceId),
      });
    },
  });
}

export function useEndFocusMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/firewall/focus/end',
        {
          params: { path: { workspaceId } },
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<EndFocusResult>;
      return envelope.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: firewallKeys.all(workspaceId),
      });
    },
  });
}

export function useInterruptsList(
  workspaceId: string,
  direction: 'incoming' | 'outgoing' | 'all' = 'all',
) {
  return useQuery({
    queryKey: firewallKeys.interrupts(workspaceId, direction),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/firewall/interrupts',
        {
          params: {
            path: { workspaceId },
            query: { direction },
          },
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<ListInterruptsResult>;
      return envelope.data;
    },
  });
}

export function useCreateInterruptMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateInterruptPayload) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/firewall/interrupts',
        {
          params: { path: { workspaceId } },
          body,
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<InterruptItem>;
      return envelope.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: firewallKeys.all(workspaceId),
      });
    },
  });
}

export function useAcknowledgeInterruptMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/firewall/interrupts/{id}/acknowledge',
        {
          params: { path: { workspaceId, id } },
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<InterruptItem>;
      return envelope.data;
    },
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({
        queryKey: firewallKeys.all(workspaceId),
      });

      const previousSnapshots = queryClient.getQueriesData<InterruptItem[]>({
        queryKey: firewallKeys.all(workspaceId),
      });

      queryClient.setQueriesData<InterruptItem[]>(
        { queryKey: firewallKeys.all(workspaceId) },
        (old) =>
          old?.map((item) =>
            item.id === id ? { ...item, status: 'ACKNOWLEDGED' } : item,
          ),
      );

      return { previousSnapshots };
    },
    onError: (_err, _id, context) => {
      if (context?.previousSnapshots) {
        for (const [queryKey, data] of context.previousSnapshots) {
          queryClient.setQueryData(queryKey, data);
        }
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: firewallKeys.all(workspaceId),
      });
    },
  });
}

export function useResolveInterruptMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/firewall/interrupts/{id}/resolve',
        {
          params: { path: { workspaceId, id } },
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<InterruptItem>;
      return envelope.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: firewallKeys.all(workspaceId),
      });
    },
  });
}

export function useFlagAbuseMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/firewall/interrupts/{id}/flag-abuse',
        {
          params: { path: { workspaceId, id } },
        },
      );
      if (error || !response.ok) {
        throw extractApiError(error, (response as Response).status);
      }
      const envelope = data as unknown as ApiEnvelope<FlagAbuseResult>;
      return envelope.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: firewallKeys.all(workspaceId),
      });
    },
  });
}

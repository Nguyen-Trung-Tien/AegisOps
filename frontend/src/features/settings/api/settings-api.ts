'use client';

import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type WorkspaceMember =
  components['schemas']['WorkspaceMembersResponseDto'][number];
export type WorkspacePolicies =
  components['schemas']['WorkspacePoliciesResponseDto'];
export type UpdateWorkspacePoliciesPayload =
  components['schemas']['UpdateWorkspacePoliciesDto'];

export const settingsKeys = {
  members: (workspaceId: string) =>
    ['workspaces', workspaceId, 'members'] as const,
  policies: (workspaceId: string) =>
    ['workspaces', workspaceId, 'policies'] as const,
  health: ['system', 'health'] as const,
};

export function useAddMemberMutation(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      email: string;
      role: 'ADMIN_SECURITY' | 'TECH_LEAD' | 'DEVELOPER' | 'QA_PM';
    }) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/members',
        { params: { path: { workspaceId } }, body },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return (data as unknown as ApiEnvelope<WorkspaceMember>).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: settingsKeys.members(workspaceId),
      });
    },
  });
}

export function useUpdateMemberRoleMutation(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      memberId,
      role,
    }: {
      memberId: string;
      role: 'ADMIN_SECURITY' | 'TECH_LEAD' | 'DEVELOPER' | 'QA_PM';
    }) => {
      const { data, error, response } = await apiClient.PATCH(
        '/api/v1/workspaces/{workspaceId}/members/{memberId}/role',
        { params: { path: { workspaceId, memberId } }, body: { role } },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return (data as unknown as ApiEnvelope<WorkspaceMember>).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: settingsKeys.members(workspaceId),
      });
    },
  });
}

export function useResetTrustScoreMutation(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (memberId: string) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/members/{memberId}/reset-trust-score',
        { params: { path: { workspaceId, memberId } } },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return (data as unknown as ApiEnvelope<WorkspaceMember>).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: settingsKeys.members(workspaceId),
      });
    },
  });
}

export function useWorkspacePolicies(workspaceId: string) {
  return useQuery<WorkspacePolicies>({
    queryKey: settingsKeys.policies(workspaceId),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/policies',
        { params: { path: { workspaceId } } },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return (data as unknown as ApiEnvelope<WorkspacePolicies>).data;
    },
  });
}

export function useUpdateWorkspacePoliciesMutation(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateWorkspacePoliciesPayload) => {
      const { data, error, response } = await apiClient.PATCH(
        '/api/v1/workspaces/{workspaceId}/policies',
        { params: { path: { workspaceId } }, body },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return (data as unknown as ApiEnvelope<WorkspacePolicies>).data;
    },
    onSuccess: (updated) => {
      qc.setQueryData(settingsKeys.policies(workspaceId), updated);
    },
  });
}

export function useSystemHealth() {
  return useQuery({
    queryKey: settingsKeys.health,
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/health', {});
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return data as {
        status?: string;
        details?: Record<string, { status?: string }>;
      };
    },
  });
}

export function useTriggerCompoundingJobMutation(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/admin/jobs/run-compounding',
        {
          params: { header: { 'x-workspace-id': workspaceId } },
          body: {},
        },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tech-debts'] });
      void qc.invalidateQueries({ queryKey: ['assets'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

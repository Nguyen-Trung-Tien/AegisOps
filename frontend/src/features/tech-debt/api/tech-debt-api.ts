'use client';

import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type TechDebtItem =
  components['schemas']['TechDebtListResponseDto']['data']['items'][number];
export type TechDebtListData =
  components['schemas']['TechDebtListResponseDto']['data'];
export type DebtInterestLog =
  components['schemas']['DebtInterestLogsResponseDto']['data'][number];
export type CreateTechDebtPayload = components['schemas']['CreateTechDebtDto'];
export type SubmitPayoffPrPayload = components['schemas']['SubmitPayoffPrDto'];
export type ApprovePayoffPayload = components['schemas']['ApprovePayoffDto'];
export type WaiveTechDebtPayload = components['schemas']['WaiveTechDebtDto'];
export type RunCompoundingData =
  components['schemas']['RunCompoundingResponseDto']['data'];

export interface TechDebtsQueryParams {
  workspaceId: string;
  assetId?: string;
  status?: TechDebtItem['status'];
  search?: string;
  page?: number;
  limit?: number;
}

export const techDebtKeys = {
  all: ['tech-debt'] as const,
  list: (params: TechDebtsQueryParams) =>
    ['tech-debt', 'list', params] as const,
  interestLogs: (workspaceId: string, debtId: string) =>
    ['tech-debt', 'interest-logs', workspaceId, debtId] as const,
};

export function useTechDebtsList(params: TechDebtsQueryParams) {
  return useQuery<TechDebtListData>({
    queryKey: techDebtKeys.list(params),
    enabled: Boolean(params.workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/tech-debts',
        {
          params: {
            path: { workspaceId: params.workspaceId },
            query: {
              assetId: params.assetId || undefined,
              status: params.status || undefined,
              search: params.search || undefined,
              page: params.page ?? 1,
              limit: params.limit ?? 50,
            },
          },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<TechDebtListData>;
      return envelope.data;
    },
  });
}

export function useInterestLogs(
  workspaceId: string | undefined,
  debtId: string | undefined,
) {
  return useQuery<DebtInterestLog[]>({
    queryKey: techDebtKeys.interestLogs(workspaceId ?? '', debtId ?? ''),
    enabled: Boolean(workspaceId && debtId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/tech-debts/{debtId}/interest-logs',
        {
          params: {
            path: {
              workspaceId: workspaceId ?? '',
              debtId: debtId ?? '',
            },
          },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<DebtInterestLog[]>;
      return envelope.data;
    },
  });
}

export function useCreateTechDebt(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation<TechDebtItem, unknown, CreateTechDebtPayload>({
    mutationFn: async (body) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/tech-debts',
        {
          params: { path: { workspaceId } },
          body,
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<TechDebtItem>;
      return envelope.data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: techDebtKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['assets'] }),
      ]);
    },
  });
}

export function useSubmitPayoffPr(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation<
    TechDebtItem,
    unknown,
    { debtId: string; body: SubmitPayoffPrPayload }
  >({
    mutationFn: async ({ debtId, body }) => {
      const { data, error, response } = await apiClient.PATCH(
        '/api/v1/workspaces/{workspaceId}/tech-debts/{debtId}/payoff',
        {
          params: { path: { workspaceId, debtId } },
          body,
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<TechDebtItem>;
      return envelope.data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: techDebtKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['assets'] }),
      ]);
    },
  });
}

export function useApprovePayoff(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation<
    TechDebtItem,
    unknown,
    { debtId: string; body: ApprovePayoffPayload }
  >({
    mutationFn: async ({ debtId, body }) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/tech-debts/{debtId}/approve-payoff',
        {
          params: { path: { workspaceId, debtId } },
          body,
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<TechDebtItem>;
      return envelope.data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: techDebtKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['assets'] }),
      ]);
    },
  });
}

export function useWaiveTechDebt(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation<
    TechDebtItem,
    unknown,
    { debtId: string; body: WaiveTechDebtPayload }
  >({
    mutationFn: async ({ debtId, body }) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/tech-debts/{debtId}/waive',
        {
          params: { path: { workspaceId, debtId } },
          body,
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<TechDebtItem>;
      return envelope.data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: techDebtKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['assets'] }),
      ]);
    },
  });
}

export function useRunCompounding(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation<RunCompoundingData, unknown, { weekIndex?: number }>({
    mutationFn: async (body) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/admin/jobs/run-compounding',
        {
          params: {
            header: { 'x-workspace-id': workspaceId },
          },
          body,
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<RunCompoundingData>;
      return envelope.data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: techDebtKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['assets'] }),
      ]);
    },
  });
}

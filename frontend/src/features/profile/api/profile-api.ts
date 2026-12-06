'use client';

import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type SessionItem =
  components['schemas']['SessionListResponseDto'][number];
export type FocusPreferences = components['schemas']['FocusPreferencesDto'];
export type TotpSetupPayload = components['schemas']['TotpSetupResponseDto'];

export const profileKeys = {
  sessions: ['auth', 'sessions'] as const,
  preferences: ['auth', 'preferences'] as const,
};

export function useActiveSessions() {
  return useQuery({
    queryKey: profileKeys.sessions,
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/auth/sessions',
        {},
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return (data as unknown as ApiEnvelope<SessionItem[]>).data;
    },
  });
}

export function useRevokeSessionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (sessionId: string) => {
      const { data, error, response } = await apiClient.DELETE(
        '/api/v1/auth/sessions/{sessionId}',
        { params: { path: { sessionId } } },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return data;
    },
    onMutate: async (sessionId) => {
      await qc.cancelQueries({ queryKey: profileKeys.sessions });
      const prev = qc.getQueryData<SessionItem[]>(profileKeys.sessions);
      qc.setQueryData<SessionItem[]>(profileKeys.sessions, (old) =>
        (old ?? []).filter((s) => s.id !== sessionId),
      );
      return { prev };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(profileKeys.sessions, ctx.prev);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: profileKeys.sessions });
    },
  });
}

export function useSetupTotpMutation() {
  return useMutation({
    mutationFn: async () => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/auth/totp/setup',
        {},
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return (data as unknown as ApiEnvelope<TotpSetupPayload>).data;
    },
  });
}

export function useVerifyTotpMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (totpCode: string) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/auth/totp/verify',
        { body: { totpCode } },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}

export function useFocusPreferences() {
  return useQuery({
    queryKey: profileKeys.preferences,
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/auth/preferences',
        {},
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return (data as unknown as ApiEnvelope<FocusPreferences>).data;
    },
  });
}

export function useUpdateFocusPreferencesMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: FocusPreferences) => {
      const { data, error, response } = await apiClient.PATCH(
        '/api/v1/auth/preferences',
        { body },
      );
      if (!response.ok || !data) throw extractApiError(error, response.status);
      return (data as unknown as ApiEnvelope<FocusPreferences>).data;
    },
    onSuccess: (updated) => {
      qc.setQueryData(profileKeys.preferences, updated);
    },
  });
}

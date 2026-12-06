'use client';

import { type ApiEnvelope, apiClient, extractApiError } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type HandoverRecord = components['schemas']['HandoverResponseDto'];
export type CreateHandoverPayload = components['schemas']['CreateHandoverDto'];
export type PresignUploadResponse =
  components['schemas']['PresignUploadResponseDto'];

export const handoversKeys = {
  all: ['handovers'] as const,
  list: (workspaceId: string) => ['handovers', 'list', workspaceId] as const,
  detail: (workspaceId: string, handoverId: string) =>
    ['handovers', 'detail', workspaceId, handoverId] as const,
};

export function useHandoversList(workspaceId: string | undefined) {
  return useQuery<HandoverRecord[]>({
    queryKey: handoversKeys.list(workspaceId ?? ''),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/handovers',
        { params: { path: { workspaceId: workspaceId ?? '' } } },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<HandoverRecord[]>;
      return envelope.data;
    },
  });
}

export function useHandoverDetail(
  workspaceId: string | undefined,
  handoverId: string | undefined,
) {
  return useQuery<HandoverRecord>({
    queryKey: handoversKeys.detail(workspaceId ?? '', handoverId ?? ''),
    enabled: Boolean(workspaceId && handoverId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/handovers/{handoverId}',
        {
          params: {
            path: {
              workspaceId: workspaceId ?? '',
              handoverId: handoverId ?? '',
            },
          },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      return (data as unknown as ApiEnvelope<HandoverRecord>).data;
    },
  });
}

export function useCreateHandover(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateHandoverPayload) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/handovers',
        {
          params: { path: { workspaceId } },
          body,
        },
      );
      if (error || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<HandoverRecord>;
      return envelope.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: handoversKeys.all });
    },
  });
}

export function usePresignUpload(workspaceId: string) {
  return useMutation({
    mutationFn: async (body: {
      handoverId: string;
      fileName: string;
      contentType: string;
    }) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/storage/presign-upload',
        {
          params: { path: { workspaceId } },
          body,
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<PresignUploadResponse>;
      return envelope.data;
    },
  });
}

export function uploadFileWithProgress(
  uploadUrl: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader(
      'Content-Type',
      file.type || 'application/octet-stream',
    );
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`Upload failed with status ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during MinIO upload'));
    xhr.send(file);
  });
}

export function useAttachEvidence(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      handoverId: string;
      itemId: string;
      objectKey: string;
      publicUrl: string;
    }) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/handovers/{handoverId}/items/{itemId}/evidence',
        {
          params: {
            path: {
              workspaceId,
              handoverId: input.handoverId,
              itemId: input.itemId,
            },
          },
          body: {
            objectKey: input.objectKey,
            publicUrl: input.publicUrl,
          },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<HandoverRecord>;
      return envelope.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: handoversKeys.all });
    },
  });
}

export function useConfirmReceiver(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (handoverId: string) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/handovers/{handoverId}/confirm',
        {
          params: { path: { workspaceId, handoverId } },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<HandoverRecord>;
      return envelope.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: handoversKeys.all });
    },
  });
}

export function useSignOffHandover(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (handoverId: string) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/workspaces/{workspaceId}/handovers/{handoverId}/sign-off',
        {
          params: { path: { workspaceId, handoverId } },
        },
      );
      if (!response.ok || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<HandoverRecord>;
      return envelope.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: handoversKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['assets'] });
    },
  });
}

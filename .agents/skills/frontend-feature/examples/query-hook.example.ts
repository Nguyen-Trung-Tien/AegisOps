// Example: TanStack Query Hook with openapi-fetch (Zero useEffect)
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';

export function useTechAssets(workspaceId: string, status?: string) {
  return useQuery({
    queryKey: ['workspaces', workspaceId, 'assets', { status }],
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/api/v1/workspaces/{workspaceId}/assets',
        { params: { path: { workspaceId }, query: { status } } },
      );
      if (error) throw error;
      return data;
    },
    enabled: Boolean(workspaceId),
  });
}

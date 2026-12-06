'use client';

import { usePathname, useRouter } from '@/i18n/routing';
import {
  type ApiEnvelope,
  apiClient,
  extractApiError,
  getAccessToken,
  setAccessToken,
  setOnUnauthorized,
} from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
} from 'react';

export type AuthUser = components['schemas']['MeResponseDto'];
export type WorkspaceRole = AuthUser['workspaces'][number]['role'];

interface AuthContextValue {
  user: AuthUser | null;
  activeWorkspace: AuthUser['workspaces'][number] | null;
  isLoading: boolean;
  logout: () => Promise<void>;
  setSessionUser: (accessToken: string, user: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AUTH_ME_QUERY_KEY = ['auth', 'me'] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  useEffect(() => {
    setOnUnauthorized(() => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, null);
      if (pathname !== '/login') {
        router.replace('/login');
      }
    });
    return () => setOnUnauthorized(null);
  }, [pathname, queryClient, router]);

  const { data: user = null, isLoading } = useQuery<AuthUser | null>({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: async () => {
      // On initial page load, attempt silent refresh if no access token in memory
      if (!getAccessToken()) {
        const refreshRes = await apiClient.POST('/api/v1/auth/refresh');
        if (refreshRes.error || !refreshRes.data) {
          return null;
        }
        const refreshEnv = refreshRes.data as unknown as ApiEnvelope<{
          accessToken: string;
        }>;
        if (!refreshEnv.data?.accessToken) {
          return null;
        }
        setAccessToken(refreshEnv.data.accessToken);
      }

      const { data, response } = await apiClient.GET('/api/v1/auth/me');
      if (!response.ok || !data) {
        if (response.status === 401) {
          return null;
        }
        throw extractApiError(null, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<AuthUser>;
      return envelope.data ?? null;
    },
    retry: false,
  });

  const setSessionUser = useCallback(
    (accessToken: string, nextUser: AuthUser) => {
      setAccessToken(accessToken);
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, nextUser);
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await apiClient.POST('/api/v1/auth/logout');
    } finally {
      setAccessToken(null);
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, null);
      queryClient.clear();
      router.replace('/login');
    }
  }, [queryClient, router]);

  const activeWorkspace = user?.workspaces[0] ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        activeWorkspace,
        isLoading,
        logout,
        setSessionUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

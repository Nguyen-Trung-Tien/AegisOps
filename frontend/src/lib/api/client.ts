import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from './schema';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

let accessTokenMemory: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessTokenMemory = token;
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

export function setOnUnauthorized(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta: {
    requestId: string;
    timestamp: string;
  };
  error: {
    code: string;
    params?: Record<string, string | number | boolean>;
    details?: Record<string, unknown>;
  } | null;
}

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly params?: Record<string, string | number | boolean>;

  constructor(
    code: string,
    status: number,
    params?: Record<string, string | number | boolean>,
  ) {
    super(code);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.params = params;
  }
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        setAccessToken(null);
        onUnauthorizedHandler?.();
        return null;
      }
      const json = (await response.json()) as ApiEnvelope<{
        accessToken: string;
      }>;
      const newToken = json.data?.accessToken ?? null;
      setAccessToken(newToken);
      return newToken;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

const authMiddleware: Middleware = {
  async onRequest({ request }) {
    if (accessTokenMemory) {
      request.headers.set('Authorization', `Bearer ${accessTokenMemory}`);
    }
    return request;
  },
  async onResponse({ request, response }) {
    const url = request.url;
    const isAuthEndpoint =
      url.includes('/api/v1/auth/login') ||
      url.includes('/api/v1/auth/refresh');

    if (response.status === 401 && !isAuthEndpoint) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        const retryRequest = new Request(request, {
          headers: new Headers(request.headers),
        });
        retryRequest.headers.set('Authorization', `Bearer ${newToken}`);
        return fetch(retryRequest);
      }
    }
    return response;
  },
};

export const apiClient = createClient<paths>({
  baseUrl: API_BASE_URL,
  credentials: 'include',
});

apiClient.use(authMiddleware);

export function extractApiError(error: unknown, status = 500): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }
  if (typeof error === 'object' && error !== null && 'error' in error) {
    const envelope = error as ApiEnvelope<null>;
    if (envelope.error?.code) {
      return new ApiClientError(
        envelope.error.code,
        status,
        envelope.error.params,
      );
    }
  }
  return new ApiClientError('INTERNAL_SERVER_ERROR', status);
}

import { useAppStore } from '@/src/store/app-store';
import type { ApiError, ApiPaginatedResponse, ApiSuccessResponse } from '@/src/types/api';

import { getConfiguredApiUrl } from '@/src/config/api';
import { BACKEND_ALLOWED } from '@/src/config/backend';
import { clearSessionData } from '@/src/services/session-data';

/** Resolve on each call so URL flips (e.g. remove :8000) take effect without a full Metro restart. */
export function getApiBaseUrl(): string {
  return getConfiguredApiUrl();
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface RequestOptions<TBody = unknown> {
  method?: HttpMethod;
  body?: TBody;
  headers?: Record<string, string>;
  skipAuth?: boolean;
  accountId?: string;
  signal?: AbortSignal;
  _retried?: boolean;
}

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = useAppStore.getState().refreshToken;
  if (!refreshToken) return null;

  if (!refreshInFlight) {
    refreshInFlight = fetch(`${getApiBaseUrl()}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
      .then(async (res) => {
        // Only a 401 means the token was rejected; outages must not log the user out.
        if (res.status === 401) {
          useAppStore.getState().clearSession();
          clearSessionData();
          return null;
        }
        const json = (await res.json()) as {
          data?: { accessToken?: string; refreshToken?: string };
        };
        if (res.ok && json.data?.accessToken) {
          if (json.data.refreshToken) {
            useAppStore.getState().setTokens(json.data.accessToken, json.data.refreshToken);
          } else {
            useAppStore.getState().setAuthToken(json.data.accessToken);
          }
          return json.data.accessToken;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        refreshInFlight = null;
      });
  }

  return refreshInFlight;
}

async function request<TResponse, TBody = unknown>(
  path: string,
  options: RequestOptions<TBody> = {}
): Promise<TResponse> {
  if (!BACKEND_ALLOWED) {
    throw new Error(
      `[API] Network call blocked while BACKEND_ALLOWED is false (${options.method ?? 'GET'} ${path})`
    );
  }

  const { method = 'GET', body, headers = {}, skipAuth = false, _retried = false } = options;
  if (options.accountId && options.accountId !== useAppStore.getState().user?._id) throw new Error("Account changed");
  const token = useAppStore.getState().authToken;
  const url = `${getApiBaseUrl()}${path}`;

  let res: Response;
  try {
    res = await fetch(url, {
      signal: options.signal,
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(!skipAuth && token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    if (__DEV__) {
      console.warn('[API] Network request failed', { method, url, error });
    }
    throw error;
  }

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  if (res.status === 401 && !skipAuth && !_retried) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return request<TResponse, TBody>(path, { ...options, _retried: true });
    }
  }

  if (!res.ok) {
    const payload = json as { message?: string; code?: string; errors?: unknown[] } | null;
    const error: ApiError = {
      message: payload?.message ?? `Request failed with status ${res.status}`,
      status: res.status,
      code: payload?.code,
      errors: payload?.errors,
    };
    if (__DEV__) {
      const expected = res.status < 500 || error.code === 'TRANSCRIPTION_NOT_CONFIGURED' || error.code === 'TRANSCRIPTION_SERVICE_UNAVAILABLE' || error.code === 'ASK_MAP_UNAVAILABLE';
      (expected ? console.log : console.error)('[API] request failed', {
        method,
        url,
        status: res.status,
        message: error.message,
        code: error.code,
        errors: error.errors,
      });
    }
    throw error;
  }

  return json as TResponse;
}

export const api = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<ApiSuccessResponse<T>>(path, { method: 'GET', ...options }),

  getPaginated: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<ApiPaginatedResponse<T>>(path, { method: 'GET', ...options }),

  post: <T, B = unknown>(
    path: string,
    body: B,
    options?: Omit<RequestOptions<B>, 'method' | 'body'>
  ) => request<ApiSuccessResponse<T>, B>(path, { method: 'POST', body, ...options }),

  put: <T, B = unknown>(
    path: string,
    body: B,
    options?: Omit<RequestOptions<B>, 'method' | 'body'>
  ) => request<ApiSuccessResponse<T>, B>(path, { method: 'PUT', body, ...options }),

  patch: <T, B = unknown>(
    path: string,
    body: B,
    options?: Omit<RequestOptions<B>, 'method' | 'body'>
  ) => request<ApiSuccessResponse<T>, B>(path, { method: 'PATCH', body, ...options }),

  delete: <T, B = unknown>(
    path: string,
    body?: B,
    options?: Omit<RequestOptions<B>, 'method' | 'body'>
  ) => request<ApiSuccessResponse<T>, B>(path, { method: 'DELETE', body, ...options }),
};

export function buildQueryString(
  params: Record<string, string | number | boolean | undefined | null>
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function unwrap<T>(response: ApiSuccessResponse<T>): T {
  return response.data;
}

export function unwrapPaginated<T>(response: ApiPaginatedResponse<T>) {
  return { data: response.data, pagination: response.pagination };
}

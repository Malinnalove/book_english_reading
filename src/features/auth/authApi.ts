import type { AuthErrorResponse, AuthMeResponse, AuthSuccessResponse } from './types';

interface AuthRequestOptions {
  method?: 'GET' | 'POST';
  body?: Record<string, unknown>;
  token?: string;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL?.trim() || '').replace(/\/+$/, '');

function requireApiBaseUrl(): string {
  if (!API_BASE_URL) {
    throw new Error('Missing VITE_API_BASE_URL');
  }
  return API_BASE_URL;
}

async function request<T>(path: string, options: AuthRequestOptions = {}): Promise<T> {
  const baseUrl = requireApiBaseUrl();
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  let payload: T | AuthErrorResponse | null = null;
  try {
    payload = (await response.json()) as T | AuthErrorResponse;
  } catch {
    // Ignore JSON parse failure for non-JSON responses.
  }

  if (!response.ok) {
    const message = (payload as AuthErrorResponse | null)?.message || `Request failed: ${response.status}`;
    throw new Error(message);
  }

  if (!payload) {
    throw new Error('Empty response');
  }

  return payload as T;
}

export function registerByEmail(email: string, password: string, name?: string): Promise<AuthSuccessResponse> {
  return request<AuthSuccessResponse>('/api/auth/register', {
    method: 'POST',
    body: { email, password, name },
  });
}

export function loginByEmail(email: string, password: string): Promise<AuthSuccessResponse> {
  return request<AuthSuccessResponse>('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

export function getCurrentUser(token: string): Promise<AuthMeResponse> {
  return request<AuthMeResponse>('/api/auth/me', {
    method: 'GET',
    token,
  });
}

export function logoutCurrentUser(token: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
    token,
  });
}

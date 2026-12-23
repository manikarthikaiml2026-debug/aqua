import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

function resolveDefaultBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl) return envUrl.replace(/\/+$/, '');

  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host) return `http://${host}:5000/api/v1`;
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:5000/api/v1';
  }
  return 'http://localhost:5000/api/v1';
}

export const API_BASE_URL = resolveDefaultBaseUrl();

let inMemoryAccessToken: string | null = null;
let inMemoryRefreshToken: string | null = null;

export function setAuthTokens(accessToken: string | null, refreshToken: string | null) {
  inMemoryAccessToken = accessToken;
  inMemoryRefreshToken = refreshToken;
}

export function getRefreshToken(): string | null {
  return inMemoryRefreshToken;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const REQUEST_TIMEOUT_MS = 12000;

async function rawFetch<T>(path: string, init: RequestInit = {}, retryOn401 = true): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };

  if (inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError(408, 'Request timed out. Please check your connection.', 'TIMEOUT');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }

  if (res.status === 401 && retryOn401 && inMemoryRefreshToken && !path.startsWith('/auth/')) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      return rawFetch<T>(path, init, false);
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    const message = json?.error?.message || `Request failed (${res.status})`;
    const code = json?.error?.code || 'API_ERROR';
    throw new ApiError(res.status, message, code);
  }

  return json as T;
}

async function tryRefreshToken(): Promise<boolean> {
  if (!inMemoryRefreshToken) return false;
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: inMemoryRefreshToken }),
    });
    const json = await res.json();
    if (!res.ok || !json?.data?.accessToken) return false;

    inMemoryAccessToken = json.data.accessToken;
    inMemoryRefreshToken = json.data.refreshToken;
    await AsyncStorage.setItem(
      'aquaprice:auth',
      JSON.stringify({
        user: json.data.user,
        accessToken: json.data.accessToken,
        refreshToken: json.data.refreshToken,
      })
    );
    return true;
  } catch {
    return false;
  }
}

export const apiClient = {
  get: <T>(path: string) => rawFetch<T>(path, { method: 'GET' }),
  post: <T>(path: string, body?: unknown) =>
    rawFetch<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    rawFetch<T>(path, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    rawFetch<T>(path, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => rawFetch<T>(path, { method: 'DELETE' }),
};

export async function readCache<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(`aquaprice:cache:${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function writeCache<T>(key: string, value: T): Promise<void> {
  try {
    await AsyncStorage.setItem(`aquaprice:cache:${key}`, JSON.stringify(value));
  } catch {
    // Ignore cache write error
  }
}

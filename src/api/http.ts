import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from './schema';
import type { Me } from '../types/api';
import { ApiError, unwrap, type ErrorBody } from './errors';

export const API_ORIGIN = import.meta.env.VITE_API_URL ?? '';

/**
 * HTTP infrastructure: the typed OpenAPI client, the in-memory access token, silent refresh, uploads and
 * authenticated downloads. Pages never use this directly; they go through src/services.
 *
 * The access token lives only in memory (never localStorage) so injected scripts can't read it from
 * storage. The long-lived refresh token is an httpOnly cookie the browser sends to /api/v1/auth only.
 */
let accessToken: string | null = null;
export const getAccessToken = () => accessToken;
export const setAccessToken = (t: string | null) => {
  accessToken = t;
};

type SessionListener = (session: SessionPayload | null) => void;
const listeners = new Set<SessionListener>();
export const onSessionChange = (fn: SessionListener) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export interface SessionPayload {
  accessToken: string;
  mfaSetupRequired: boolean;
  user: Me;
}


let refreshing: Promise<SessionPayload | null> | null = null;

/** Exchange the refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshSession(): Promise<SessionPayload | null> {
  refreshing ??= fetch(`${API_ORIGIN}/api/v1/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-Client': 'web' },
    body: '{}',
  })
    .then(async (r) => {
      if (!r.ok) return null;
      const s = (await r.json()) as SessionPayload;
      setAccessToken(s.accessToken);
      listeners.forEach((l) => l(s));
      return s;
    })
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

const auth: Middleware = {
  onRequest({ request }) {
    request.headers.set('X-Client', 'web');
    if (accessToken && !request.headers.has('Authorization')) request.headers.set('Authorization', `Bearer ${accessToken}`);
    return request;
  },
};

/** Retries once after a silent refresh when the access token has expired. */
const fetchWithRefresh: typeof fetch = async (input, init) => {
  const req = new Request(input, { ...init, credentials: 'include' });
  const retry = req.clone();
  const res = await fetch(req);
  if (res.status !== 401 || req.url.includes('/auth/')) return res;
  const session = await refreshSession();
  if (!session) {
    setAccessToken(null);
    listeners.forEach((l) => l(null));
    return res;
  }
  retry.headers.set('Authorization', `Bearer ${session.accessToken}`);
  return fetch(retry);
};

export const api = createClient<paths>({ baseUrl: API_ORIGIN, fetch: fetchWithRefresh });
api.use(auth);

/** Multipart uploads (voice notes, photos, rosters) bypass openapi-fetch's JSON body handling. */
export async function upload<T>(path: string, form: FormData): Promise<T> {
  const res = await fetchWithRefresh(`${API_ORIGIN}${path}`, {
    method: 'POST',
    body: form,
    headers: { 'X-Client': 'web', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & ErrorBody;
  if (!res.ok) throw new ApiError(res.status, body.error?.code ?? 'ERROR', body.error?.message ?? 'Upload failed', body.error?.details);
  return body;
}

/** Signed, short-lived URL for a private file (voice note, photo, document). */
export async function fileUrl(attachmentId: string) {
  return unwrap(await api.GET('/api/v1/files/{id}/url', { params: { path: { id: attachmentId } } })).url;
}

/** Authenticated download saved with a file name (e.g. audit CSV). */
export async function downloadAuthenticatedFile(path: string, filename: string) {
  const res = await fetchWithRefresh(`${API_ORIGIN}${path}`, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
  if (!res.ok) throw new ApiError(res.status, 'ERROR', 'Download failed');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Authenticated binary download (e.g. prescription PDF) opened in a new tab. */
export async function openAuthenticatedFile(path: string) {
  const res = await fetchWithRefresh(`${API_ORIGIN}${path}`, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
  if (!res.ok) throw new ApiError(res.status, 'ERROR', 'Could not open file');
  const url = URL.createObjectURL(await res.blob());
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

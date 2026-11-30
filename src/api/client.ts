import createClient, { type Middleware } from 'openapi-fetch';
import type { components, paths } from './schema';

export type { paths, components };

export const API_ORIGIN = import.meta.env.VITE_API_URL ?? '';

/**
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
/** Response types are read straight from the generated OpenAPI paths, so they track the server. */
type Json<P extends keyof paths, M extends keyof paths[P], S extends number = 200> = paths[P][M] extends {
  responses: { [K in S]: { content: { 'application/json': infer T } } };
}
  ? T
  : never;
export type Me = Json<'/api/v1/me', 'get'>;
export type EncounterDetail = Json<'/api/v1/encounters/{id}', 'get'>;
export type EncounterSummary = Json<'/api/v1/encounters', 'get'>[number];
export type Message = Json<'/api/v1/encounters/{id}/messages', 'get'>[number];
export type SendResult = Json<'/api/v1/encounters/{id}/messages', 'post'>;
export type QueueItem = Json<'/api/v1/clinical/queue', 'get'>[number];
export type Summary = NonNullable<Json<'/api/v1/clinical/encounters/{id}/summary', 'get'>>;
export type Prescription = Json<'/api/v1/clinical/prescriptions', 'get'>[number];
export type Appointment = Json<'/api/v1/appointments', 'get'>[number];
export type PatientProfile = Json<'/api/v1/me/patient-profile', 'get'>;
export type CallCredentials = Json<'/api/v1/clinical/calls/{id}/join', 'post'>;
export type TriageLevel = 'RED' | 'ORANGE' | 'YELLOW' | 'GREEN';
export type Language = 'en' | 'pcm' | 'yo' | 'ha' | 'ig';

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

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string; details?: unknown };
}

/** Turn an openapi-fetch result into data or a thrown ApiError with the server's message. */
export function unwrap<T>(r: { data?: T; error?: unknown; response: Response }): T {
  if (r.error !== undefined || !r.response.ok) {
    const e = (r.error ?? {}) as ErrorBody;
    throw new ApiError(r.response.status, e.error?.code ?? 'ERROR', e.error?.message ?? 'Something went wrong. Please try again.', e.error?.details);
  }
  return r.data as T;
}

/** Field-level validation messages from a 400 response, keyed by field path. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !Array.isArray(err.details)) return {};
  const out: Record<string, string> = {};
  for (const d of err.details as { path?: string; message?: string }[]) if (d.path && d.message) out[d.path] ??= d.message;
  return out;
}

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

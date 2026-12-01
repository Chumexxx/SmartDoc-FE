/** API errors: the server's `{ error: { code, message, details } }` shape, as a thrown ApiError. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
    /** The server's request id on 500s, to quote to support. */
    public requestId?: string,
  ) {
    super(message);
  }
}

export interface ErrorBody {
  error?: { code?: string; message?: string; details?: unknown; requestId?: string };
}

/** Turn an openapi-fetch result into data or a thrown ApiError with the server's message. */
export function unwrap<T>(r: { data?: T; error?: unknown; response: Response }): T {
  if (r.error !== undefined || !r.response.ok) {
    const e = (r.error ?? {}) as ErrorBody;
    throw new ApiError(r.response.status, e.error?.code ?? 'ERROR', e.error?.message ?? 'Something went wrong. Please try again.', e.error?.details, e.error?.requestId ?? r.response.headers.get('x-request-id') ?? undefined);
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

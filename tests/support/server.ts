import { http, HttpResponse, type JsonBodyType } from 'msw';
import { setupServer } from 'msw/node';

/** The fake API. Tests add handlers for what they need; anything unexpected fails the test. */
export const server = setupServer();

export const API = 'http://api.test';
export const url = (path: string) => `${API}${path}`;

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Answer `method path` with `body` (and optionally a status). Returns the calls made, for assertions. */
export function respond(method: Method, path: string, body: JsonBodyType | ((req: { body: unknown; params: Record<string, string>; url: URL }) => JsonBodyType), status = 200) {
  const calls: { body: unknown; params: Record<string, string>; url: URL }[] = [];
  server.use(
    http[method](url(path), async ({ request, params }) => {
      const text = await request.text();
      let parsed: unknown = text;
      try {
        parsed = text ? JSON.parse(text) : undefined;
      } catch {
        /* multipart or plain text */
      }
      const call = { body: parsed, params: params as Record<string, string>, url: new URL(request.url) };
      calls.push(call);
      const out = typeof body === 'function' ? body(call) : body;
      return HttpResponse.json(out, { status });
    }),
  );
  return calls;
}

/** An API error in SmartDoc's shape. */
export const apiError = (message: string, code = 'BAD_REQUEST', details?: unknown) => ({ error: { code, message, details } });

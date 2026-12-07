import { http, HttpResponse } from 'msw';
import spec from '../fixtures/openapi.json';
import { API, server } from './server';

/**
 * Fake answers generated from the backend's own API description (tests/fixtures/openapi.json, copied by
 * `npm run api:types`). Every response has exactly the shape the real server returns, so screens can be rendered
 * with realistic data without hand-writing it, and a change to the API shows up here.
 */
type Schema = {
  type?: string | string[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  enum?: unknown[];
  anyOf?: Schema[];
  oneOf?: Schema[];
  allOf?: Schema[];
  additionalProperties?: boolean | Schema;
  format?: string;
  minimum?: number;
  const?: unknown;
  default?: unknown;
};

const NOW = new Date('2026-12-01T09:00:00Z');
let seq = 0;

function primaryType(t: Schema['type']): string | undefined {
  if (Array.isArray(t)) return t.find((x) => x !== 'null');
  return t;
}

/** A plausible value for a schema. `key` is the property name, used to pick realistic strings. */
export function sample(schema: Schema | undefined, key = '', depth = 0): unknown {
  if (!schema || depth > 8) return null;
  if (schema.const !== undefined) return schema.const;
  if (schema.allOf) return Object.assign({}, ...schema.allOf.map((s) => sample(s, key, depth + 1) as object));
  const options = schema.anyOf ?? schema.oneOf;
  if (options) return sample(options.find((o) => primaryType(o.type) !== 'null') ?? options[0], key, depth + 1);
  if (schema.enum) return schema.enum.find((v) => v !== null) ?? null;
  const type = primaryType(schema.type) ?? (schema.properties ? 'object' : undefined);
  switch (type) {
    case 'object': {
      if (schema.properties) return Object.fromEntries(Object.entries(schema.properties).map(([k, s]) => [k, sample(s, k, depth + 1)]));
      return {};
    }
    case 'array':
      return [sample(schema.items, key, depth + 1), sample(schema.items, key, depth + 1)];
    case 'integer':
    case 'number':
      return /kobo|amount|fee/i.test(key) ? 500000 : /pct|rate|share/i.test(key) ? 0.5 : Math.max(schema.minimum ?? 0, 3);
    case 'boolean':
      return /^(can|enabled|available|active|verified|remindersEnabled)/i.test(key);
    case 'string':
      return sampleString(schema, key);
    default:
      return null;
  }
}

function sampleString(schema: Schema, key: string): string {
  const k = key.toLowerCase();
  if (schema.format === 'date-time' || /at$|date|since|until|expires|due/.test(k)) return new Date(NOW.getTime() - 3_600_000).toISOString();
  if (schema.format === 'email' || k.includes('email')) return 'person@test.ng';
  if (schema.format === 'uuid' || k === 'id' || k.endsWith('id')) return `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;
  if (/url|link|href/.test(k)) return 'http://api.test/link';
  if (k.includes('phone')) return '+2348012345678';
  if (k === 'firstname') return 'Ada';
  if (k === 'lastname') return 'Eze';
  if (k.includes('name')) return 'Lagos General';
  if (k === 'reference') return 'SD-7K3QX9';
  if (k === 'slug') return 'getting-started';
  if (/body|text|message|note|summary|description|content|reply/.test(k)) return 'Sample text';
  if (k === 'title' || k === 'subject') return 'Sample title';
  return key || 'value';
}

const routes = Object.entries((spec as { paths: Record<string, Record<string, { responses: Record<string, { content?: Record<string, { schema: Schema }> }> }>> }).paths).map(([path, ops]) => ({
  path,
  re: new RegExp(`^${path.replace(/\{[^}]+\}/g, '[^/]+')}$`),
  ops,
}));

/** The generated response for `method path`, or undefined if the API has no such route. */
export function sampleResponse(method: string, pathname: string): { status: number; body: unknown } | undefined {
  const route = routes.find((r) => r.re.test(pathname));
  const op = route?.ops[method.toLowerCase()];
  if (!op) return undefined;
  const [status, res] = Object.entries(op.responses).find(([s]) => s.startsWith('2')) ?? ['200', undefined];
  const schema = res?.content?.['application/json']?.schema;
  return { status: Number(status), body: schema ? sample(schema) : {} };
}

/**
 * Answer every API request the test didn't handle itself with generated data. Requests for routes the API doesn't
 * have still fail, so a screen calling a wrong path is caught.
 */
export function useGeneratedApi() {
  server.use(
    http.all(`${API}/api/v1/*`, ({ request }) => {
      const res = sampleResponse(request.method, new URL(request.url).pathname);
      if (!res) return HttpResponse.json({ error: { code: 'NOT_FOUND', message: `No such API route: ${request.method} ${new URL(request.url).pathname}` } }, { status: 404 });
      return HttpResponse.json(res.body as never, { status: res.status });
    }),
  );
}

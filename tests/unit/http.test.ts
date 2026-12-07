import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { api, getAccessToken, onSessionChange, refreshSession, setAccessToken, upload } from '../../src/api/http';
import { ApiError } from '../../src/api/errors';
import { server, url } from '../support/server';
import { me } from '../support/factories';

const session = (token: string) => ({ accessToken: token, expiresIn: 900, mfaSetupRequired: false, user: me() });

describe('the session: silent refresh and retries', () => {
  it('concurrent refreshes share one request and store the new token', async () => {
    let calls = 0;
    server.use(http.post(url('/api/v1/auth/refresh'), () => (calls++, HttpResponse.json(session('fresh')))));
    const [a, b] = await Promise.all([refreshSession(), refreshSession()]);
    expect(calls).toBe(1);
    expect(a?.accessToken).toBe('fresh');
    expect(b).toBe(a);
    expect(getAccessToken()).toBe('fresh');
  });

  it('a failed refresh means signed out (no throw)', async () => {
    server.use(http.post(url('/api/v1/auth/refresh'), () => HttpResponse.json({}, { status: 401 })));
    expect(await refreshSession()).toBeNull();
  });

  it('sends the access token, and after a 401 refreshes once and retries with the new one', async () => {
    setAccessToken('expired');
    const seen: (string | null)[] = [];
    server.use(
      http.get(url('/api/v1/me'), ({ request }) => {
        const auth = request.headers.get('authorization');
        seen.push(auth);
        return auth === 'Bearer renewed' ? HttpResponse.json(me()) : HttpResponse.json({}, { status: 401 });
      }),
      http.post(url('/api/v1/auth/refresh'), () => HttpResponse.json(session('renewed'))),
    );
    const { data } = await api.GET('/api/v1/me');
    expect(data?.role).toBe('PATIENT');
    expect(seen).toEqual(['Bearer expired', 'Bearer renewed']);
  });

  it('when the refresh also fails, listeners hear "signed out" and the token is cleared', async () => {
    setAccessToken('expired');
    const events: unknown[] = [];
    const stop = onSessionChange((s) => events.push(s));
    server.use(
      http.get(url('/api/v1/me'), () => HttpResponse.json({}, { status: 401 })),
      http.post(url('/api/v1/auth/refresh'), () => HttpResponse.json({}, { status: 401 })),
    );
    const { response } = await api.GET('/api/v1/me');
    stop();
    expect(response.status).toBe(401);
    expect(events).toEqual([null]);
    expect(getAccessToken()).toBeNull();
  });
});

describe('uploads', () => {
  it('posts the form with the token and returns the JSON body', async () => {
    setAccessToken('tok');
    let auth: string | null = null;
    server.use(http.post(url('/api/v1/support/files'), ({ request }) => ((auth = request.headers.get('authorization')), HttpResponse.json({ id: 'f-1' }))));
    const form = new FormData();
    form.append('file', new Blob(['x']), 'a.png');
    expect(await upload<{ id: string }>('/api/v1/support/files', form)).toEqual({ id: 'f-1' });
    expect(auth).toBe('Bearer tok');
  });

  it("throws the server's message when the upload is refused", async () => {
    server.use(http.post(url('/api/v1/support/files'), () => HttpResponse.json({ error: { code: 'UPLOAD_ERROR', message: 'File is too large' } }, { status: 400 })));
    await expect(upload('/api/v1/support/files', new FormData())).rejects.toEqual(expect.objectContaining({ message: 'File is too large', code: 'UPLOAD_ERROR' }));
    await expect(upload('/api/v1/support/files', new FormData())).rejects.toBeInstanceOf(ApiError);
  });
});

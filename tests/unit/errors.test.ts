import { describe, expect, it } from 'vitest';
import { ApiError, fieldErrors, unwrap } from '../../src/api/errors';

const res = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers });

describe('unwrap: turning API results into data or a clear error', () => {
  it('returns the data of a successful response', () => {
    expect(unwrap({ data: { ok: true }, response: res(200) })).toEqual({ ok: true });
  });

  it("throws the server's code and message", () => {
    try {
      unwrap({ error: { error: { code: 'CONFLICT', message: 'Already exists', details: { a: 1 } } }, response: res(409) });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect(e).toMatchObject({ status: 409, code: 'CONFLICT', message: 'Already exists', details: { a: 1 } });
    }
  });

  it('falls back to a friendly message when the server sent none', () => {
    expect(() => unwrap({ error: {}, response: res(500) })).toThrow('Something went wrong. Please try again.');
  });

  it('keeps the request id of a server error so support can find it (body first, then header)', () => {
    const fromBody = (() => {
      try {
        unwrap({ error: { error: { code: 'INTERNAL', message: 'x', requestId: 'req-body' } }, response: res(500) });
      } catch (e) {
        return e as ApiError;
      }
    })();
    expect(fromBody?.requestId).toBe('req-body');
    const fromHeader = (() => {
      try {
        unwrap({ error: {}, response: res(500, { 'x-request-id': 'req-header' }) });
      } catch (e) {
        return e as ApiError;
      }
    })();
    expect(fromHeader?.requestId).toBe('req-header');
  });
});

describe('fieldErrors: messages to show next to form fields', () => {
  it('maps validation details by field, keeping the first message per field', () => {
    const err = new ApiError(400, 'VALIDATION_ERROR', 'Invalid', [
      { path: 'email', message: 'Enter a valid email' },
      { path: 'email', message: 'second message is ignored' },
      { path: 'password', message: 'Too short' },
    ]);
    expect(fieldErrors(err)).toEqual({ email: 'Enter a valid email', password: 'Too short' });
  });

  it('is empty for anything that is not a validation error', () => {
    expect(fieldErrors(new Error('boom'))).toEqual({});
    expect(fieldErrors(new ApiError(500, 'INTERNAL', 'x'))).toEqual({});
  });
});

import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import { confirmPassword, deleteAccountOnServer, requestDataExport } from '../account.api';
import { AccountError } from '../account.schema';

const mockInvoke = jest.fn();
const mockSignIn = jest.fn();

jest.mock('@/lib/supabase/client', () => ({
  getSupabaseClient: () => ({
    functions: { invoke: mockInvoke },
    auth: { signInWithPassword: mockSignIn },
  }),
}));

function httpError(code: string, status: number) {
  return new FunctionsHttpError(new Response(JSON.stringify({ error: code }), { status }));
}

const validExport = {
  schemaVersion: 1,
  exportedAt: '2026-11-29T12:00:00.000Z',
  about: 'A copy.',
  account: { id: 'u1', email: 'sara@example.com', createdAt: null, lastSignInAt: null },
  data: { goals: [{ id: 'g1', title: 'Run' }] },
  notIncluded: ['Your password.'],
};

beforeEach(() => jest.clearAllMocks());

describe('requestDataExport', () => {
  test('asks the export function and returns the checked document', async () => {
    mockInvoke.mockResolvedValue({ data: validExport, error: null });
    await expect(requestDataExport()).resolves.toEqual(validExport);
    expect(mockInvoke).toHaveBeenCalledWith('export-my-data');
  });

  test.each([
    ['rate_limited', 429, 'rate_limited'],
    ['too_large', 413, 'too_large'],
    ['unavailable', 503, 'unavailable'],
  ])('maps the %s answer', async (code, status, kind) => {
    mockInvoke.mockResolvedValue({ data: null, error: httpError(code, status) });
    await expect(requestDataExport()).rejects.toMatchObject({ kind });
  });

  test('a network failure is its own kind', async () => {
    mockInvoke.mockResolvedValue({
      data: null,
      error: new FunctionsFetchError(new Error('offline')),
    });
    await expect(requestDataExport()).rejects.toMatchObject({ kind: 'network' });
  });

  test('a malformed answer is treated as unavailable, never shown', async () => {
    mockInvoke.mockResolvedValue({ data: { hello: 'world' }, error: null });
    await expect(requestDataExport()).rejects.toBeInstanceOf(AccountError);
    await expect(requestDataExport()).rejects.toMatchObject({ kind: 'unavailable' });
  });
});

describe('confirmPassword', () => {
  test('signs in again with the account email and password', async () => {
    mockSignIn.mockResolvedValue({ error: null });
    await confirmPassword('sara@example.com', 'pw');
    expect(mockSignIn).toHaveBeenCalledWith({ email: 'sara@example.com', password: 'pw' });
  });

  test('a wrong password is invalid_password', async () => {
    mockSignIn.mockResolvedValue({
      error: { status: 400, code: 'invalid_credentials', name: 'AuthApiError' },
    });
    await expect(confirmPassword('a@b.c', 'bad')).rejects.toMatchObject({
      kind: 'invalid_password',
    });
  });

  test('an unreachable server is a network error', async () => {
    mockSignIn.mockResolvedValue({
      error: { status: 0, name: 'AuthRetryableFetchError', code: undefined },
    });
    await expect(confirmPassword('a@b.c', 'pw')).rejects.toMatchObject({ kind: 'network' });
  });

  test('anything else is unavailable', async () => {
    mockSignIn.mockResolvedValue({ error: { status: 500, name: 'AuthApiError' } });
    await expect(confirmPassword('a@b.c', 'pw')).rejects.toMatchObject({ kind: 'unavailable' });
  });
});

describe('deleteAccountOnServer', () => {
  test('sends only the typed email', async () => {
    mockInvoke.mockResolvedValue({ data: { deleted: true }, error: null });
    await deleteAccountOnServer('sara@example.com');
    expect(mockInvoke).toHaveBeenCalledWith('delete-account', {
      body: { confirm_email: 'sara@example.com' },
    });
  });

  test.each([
    ['reauth_required', 403],
    ['email_mismatch', 403],
  ])('maps %s', async (code, status) => {
    mockInvoke.mockResolvedValue({ data: null, error: httpError(code, status) });
    await expect(deleteAccountOnServer('x@y.z')).rejects.toMatchObject({ kind: code });
  });

  test('a server failure is unavailable', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: httpError('unavailable', 503) });
    await expect(deleteAccountOnServer('x@y.z')).rejects.toMatchObject({ kind: 'unavailable' });
  });

  test('success must be confirmed by the server; an empty answer is a failure', async () => {
    mockInvoke.mockResolvedValue({ data: {}, error: null });
    await expect(deleteAccountOnServer('x@y.z')).rejects.toMatchObject({ kind: 'unavailable' });
  });
});

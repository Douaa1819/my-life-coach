import {
  EXPORT_NOT_INCLUDED,
  EXPORT_SCHEMA_VERSION,
  EXPORT_TABLES,
  REAUTH_WINDOW_MS,
  buildExport,
  decideDeletion,
  emailsMatch,
  isRecentSignIn,
  parseDeleteRequest,
} from '../../../../supabase/functions/_shared/account-core';

const NOW = Date.parse('2026-11-29T12:00:00Z');
const account = { id: 'u1', email: 'sara@example.com', createdAt: null, lastSignInAt: null };

describe('parseDeleteRequest', () => {
  test('needs the typed email', () => {
    expect(parseDeleteRequest({ confirm_email: '  sara@example.com ' })).toEqual({
      confirmEmail: 'sara@example.com',
    });
  });

  test.each([null, undefined, 'x', 5, [], {}, { confirm_email: 5 }, { confirm_email: '   ' }])(
    'rejects %j',
    (body) => {
      expect(parseDeleteRequest(body)).toBeNull();
    },
  );

  test('rejects an absurdly long value', () => {
    expect(parseDeleteRequest({ confirm_email: 'a'.repeat(400) })).toBeNull();
  });
});

describe('emailsMatch', () => {
  test('ignores case and surrounding spaces', () => {
    expect(emailsMatch(' SARA@Example.com ', 'sara@example.com')).toBe(true);
  });
  test('a different or missing address never matches', () => {
    expect(emailsMatch('bob@example.com', 'sara@example.com')).toBe(false);
    expect(emailsMatch('sara@example.com', null)).toBe(false);
    expect(emailsMatch('', '')).toBe(false);
  });
});

describe('isRecentSignIn', () => {
  const ago = (ms: number) => new Date(NOW - ms).toISOString();

  test('accepts a sign-in inside the window', () => {
    expect(isRecentSignIn(ago(60_000), NOW)).toBe(true);
    expect(isRecentSignIn(ago(REAUTH_WINDOW_MS), NOW)).toBe(true);
  });
  test('refuses an older one', () => {
    expect(isRecentSignIn(ago(REAUTH_WINDOW_MS + 1000), NOW)).toBe(false);
    expect(isRecentSignIn(ago(3 * 86_400_000), NOW)).toBe(false);
  });
  test('refuses a missing, garbled or future time', () => {
    expect(isRecentSignIn(null, NOW)).toBe(false);
    expect(isRecentSignIn(undefined, NOW)).toBe(false);
    expect(isRecentSignIn('not a date', NOW)).toBe(false);
    expect(isRecentSignIn(ago(-10 * 60_000), NOW)).toBe(false);
  });
});

describe('decideDeletion', () => {
  const fresh = new Date(NOW - 30_000).toISOString();
  const base = {
    body: { confirm_email: 'sara@example.com' },
    accountEmail: 'sara@example.com',
    lastSignInAt: fresh,
    now: NOW,
  };

  test('allows it only with the right email and a recent sign-in', () => {
    expect(decideDeletion(base)).toEqual({ ok: true });
  });
  test('a malformed body is a 400', () => {
    expect(decideDeletion({ ...base, body: {} })).toEqual({
      ok: false,
      status: 400,
      code: 'invalid_input',
    });
  });
  test('the wrong email is refused', () => {
    expect(decideDeletion({ ...base, body: { confirm_email: 'bob@example.com' } })).toEqual({
      ok: false,
      status: 403,
      code: 'email_mismatch',
    });
  });
  test('a stale session must sign in again', () => {
    expect(
      decideDeletion({ ...base, lastSignInAt: new Date(NOW - 3_600_000).toISOString() }),
    ).toEqual({ ok: false, status: 403, code: 'reauth_required' });
  });
  test('an account without an email cannot be confirmed by typing one', () => {
    expect(decideDeletion({ ...base, accountEmail: null }).ok).toBe(false);
  });
  test('the email check comes before the sign-in check', () => {
    expect(
      decideDeletion({ ...base, body: { confirm_email: 'x@y.z' }, lastSignInAt: null }),
    ).toMatchObject({ code: 'email_mismatch' });
  });
});

describe('EXPORT_TABLES', () => {
  test('lists each personal table once and never the global rules or auth data', () => {
    const tables = EXPORT_TABLES.map((entry) => entry.table);
    expect(new Set(tables).size).toBe(tables.length);
    expect(new Set(EXPORT_TABLES.map((entry) => entry.key)).size).toBe(tables.length);
    expect(tables).not.toContain('xp_rules');
    expect(tables.some((name) => name.startsWith('auth'))).toBe(false);
    expect(tables).toEqual(
      expect.arrayContaining([
        'profiles',
        'goals',
        'tasks',
        'habits',
        'daily_checkins',
        'coach_messages',
      ]),
    );
    expect(tables).toHaveLength(18);
  });
});

describe('buildExport', () => {
  test('has a version, a time, the account and every section, even when empty', () => {
    const doc = buildExport({ account, tables: {}, now: new Date(NOW) });
    expect(doc.schemaVersion).toBe(EXPORT_SCHEMA_VERSION);
    expect(doc.exportedAt).toBe('2026-11-29T12:00:00.000Z');
    expect(doc.account).toEqual(account);
    expect(Object.keys(doc.data).sort()).toEqual(EXPORT_TABLES.map((entry) => entry.key).sort());
    for (const rows of Object.values(doc.data)) expect(rows).toEqual([]);
  });

  test('carries the rows it is given, untouched', () => {
    const goals = [{ id: 'g1', title: 'Run a 10k' }];
    const doc = buildExport({ account, tables: { goals }, now: new Date(NOW) });
    expect(doc.data.goals).toEqual(goals);
  });

  test('says plainly what is not included, and never contains a secret-looking field', () => {
    const doc = buildExport({ account, tables: {}, now: new Date(NOW) });
    expect(doc.notIncluded).toEqual(EXPORT_NOT_INCLUDED);
    expect(doc.notIncluded.join(' ')).toMatch(/password/i);
    const text = JSON.stringify(doc);
    expect(text).not.toMatch(/encrypted_password|refresh_token|access_token|service_role/i);
  });

  test('ignores a section it does not know about', () => {
    const doc = buildExport({
      account,
      tables: { goals: [], secretTable: [{ x: 1 }] } as never,
      now: new Date(NOW),
    });
    expect(doc.data).not.toHaveProperty('secretTable');
  });
});

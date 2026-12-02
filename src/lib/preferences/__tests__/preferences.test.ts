import {
  choosePreference,
  DEFAULT_PREFERENCES,
  diffPreferences,
  emptyCache,
  markSynced,
  parsePreferenceCache,
  type PreferenceCache,
  type Preferences,
  reconcilePreferences,
  sameCache,
  serializePreferenceCache,
} from '../preferences';

const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';

const prefs = (overrides: Partial<Preferences> = {}): Preferences => ({
  ...DEFAULT_PREFERENCES,
  ...overrides,
});
const cache = (owner: string | null, dirty: boolean, overrides: Partial<Preferences> = {}) =>
  ({ owner, dirty, preferences: prefs(overrides) }) satisfies PreferenceCache;

describe('defaults', () => {
  test('a new person follows the phone and sees the original Pebble', () => {
    expect(DEFAULT_PREFERENCES).toEqual({ appearance: 'system', language: null, avatar: 'pebble' });
  });
});

describe('the device copy', () => {
  test('round-trips through its stored form', () => {
    const original = cache(ALICE, true, {
      appearance: 'dark',
      language: 'ar',
      avatar: 'pebble_girl',
    });
    expect(parsePreferenceCache(serializePreferenceCache(original))).toEqual(original);
  });

  test.each([
    ['nothing stored', null],
    ['empty text', ''],
    ['text that is not JSON', 'not json'],
    ['the wrong shape', '{"hello": 1}'],
    ['an unknown appearance', JSON.stringify(cache(null, false, { appearance: 'blue' as never }))],
    ['an unknown language', JSON.stringify(cache(null, false, { language: 'de' as never }))],
    ['an unknown avatar', JSON.stringify(cache(null, false, { avatar: 'boy' as never }))],
  ])('ignores %s', (_name, raw) => {
    expect(parsePreferenceCache(raw)).toBeNull();
  });
});

describe('diffPreferences', () => {
  test('lists only what changed', () => {
    expect(diffPreferences(prefs(), prefs())).toBeNull();
    expect(diffPreferences(prefs(), prefs({ language: 'fr' }))).toEqual({ language: 'fr' });
    expect(
      diffPreferences(prefs({ language: 'fr' }), prefs({ appearance: 'dark', language: null })),
    ).toEqual({ appearance: 'dark', language: null });
  });
});

describe('reconcilePreferences', () => {
  test('signed out: uses the device copy, or the defaults', () => {
    expect(reconcilePreferences(null, null).effective).toEqual(DEFAULT_PREFERENCES);
    const saved = cache(null, false, { language: 'ar' });
    const result = reconcilePreferences(saved, null);
    expect(result.effective.language).toBe('ar');
    expect(result.push).toBeNull();
  });

  test('before the account loads, a signed-in device still uses its own copy', () => {
    const saved = cache(ALICE, false, { appearance: 'dark' });
    expect(reconcilePreferences(saved, null).effective.appearance).toBe('dark');
  });

  test('the account wins when the device copy is in step', () => {
    const result = reconcilePreferences(cache(ALICE, false, { appearance: 'light' }), {
      userId: ALICE,
      preferences: prefs({ appearance: 'dark', avatar: 'pebble_girl' }),
    });
    expect(result.effective).toEqual(prefs({ appearance: 'dark', avatar: 'pebble_girl' }));
    expect(result.cache).toEqual(
      cache(ALICE, false, { appearance: 'dark', avatar: 'pebble_girl' }),
    );
    expect(result.push).toBeNull();
  });

  test('a choice not yet saved wins and is pushed to the account', () => {
    const result = reconcilePreferences(cache(ALICE, true, { appearance: 'dark' }), {
      userId: ALICE,
      preferences: prefs(),
    });
    expect(result.effective.appearance).toBe('dark');
    expect(result.push).toEqual({ appearance: 'dark' });
    expect(result.cache.dirty).toBe(true);
  });

  test('a pending choice that the account already has stops being pending', () => {
    const result = reconcilePreferences(cache(ALICE, true, { appearance: 'dark' }), {
      userId: ALICE,
      preferences: prefs({ appearance: 'dark' }),
    });
    expect(result.push).toBeNull();
    expect(result.cache.dirty).toBe(false);
  });

  test('a language chosen before any account survives sign-up', () => {
    const result = reconcilePreferences(cache(null, false, { language: 'ar' }), {
      userId: ALICE,
      preferences: prefs(),
    });
    expect(result.effective.language).toBe('ar');
    expect(result.push).toEqual({ language: 'ar' });
    expect(result.cache).toEqual(cache(ALICE, true, { language: 'ar' }));
  });

  test('a choice made before any account only fills in untouched defaults', () => {
    const result = reconcilePreferences(cache(null, false, { language: 'fr' }), {
      userId: ALICE,
      preferences: prefs({ appearance: 'dark', avatar: 'pebble_girl' }),
    });
    expect(result.effective).toEqual(
      prefs({ appearance: 'dark', avatar: 'pebble_girl', language: 'fr' }),
    );
    expect(result.push).toEqual({ language: 'fr' });
  });

  test('nothing is pushed when the earlier choice was only the defaults', () => {
    const result = reconcilePreferences(cache(null, false), {
      userId: ALICE,
      preferences: prefs({ language: 'fr' }),
    });
    expect(result.effective.language).toBe('fr');
    expect(result.push).toBeNull();
  });

  test("another person's copy is replaced, never shown or pushed", () => {
    const result = reconcilePreferences(
      cache(ALICE, true, { appearance: 'dark', avatar: 'pebble_girl' }),
      {
        userId: BOB,
        preferences: prefs(),
      },
    );
    expect(result.effective).toEqual(DEFAULT_PREFERENCES);
    expect(result.cache).toEqual(cache(BOB, false));
    expect(result.push).toBeNull();
  });

  test('without any device copy the account is used', () => {
    const result = reconcilePreferences(null, {
      userId: ALICE,
      preferences: prefs({ language: 'ar' }),
    });
    expect(result.effective.language).toBe('ar');
    expect(result.push).toBeNull();
  });
});

describe('choosePreference and markSynced', () => {
  test('a choice made signed out is kept for the account that comes later', () => {
    const next = choosePreference(null, null, { language: 'fr' });
    expect(next).toEqual(cache(null, false, { language: 'fr' }));
  });

  test('a choice made signed in is pending until the account has it', () => {
    const next = choosePreference(cache(ALICE, false, { avatar: 'pebble_girl' }), ALICE, {
      appearance: 'dark',
    });
    expect(next).toEqual(cache(ALICE, true, { appearance: 'dark', avatar: 'pebble_girl' }));
    expect(markSynced(next).dirty).toBe(false);
  });

  test('language can go back to following the phone', () => {
    const next = choosePreference(cache(ALICE, false, { language: 'ar' }), ALICE, {
      language: null,
    });
    expect(next.preferences.language).toBeNull();
  });
});

describe('sameCache', () => {
  test('compares every field', () => {
    expect(sameCache(emptyCache(), emptyCache())).toBe(true);
    expect(sameCache(emptyCache(), cache(ALICE, false))).toBe(false);
    expect(sameCache(cache(ALICE, true), cache(ALICE, false))).toBe(false);
    expect(sameCache(cache(ALICE, false), cache(ALICE, false, { avatar: 'pebble_girl' }))).toBe(
      false,
    );
  });
});

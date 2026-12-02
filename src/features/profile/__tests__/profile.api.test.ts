import { DataAccessError } from '@/lib/supabase/data-access-error';

import { getProfile, updatePreferences } from '../profile.api';

const mockFrom = jest.fn();

jest.mock('@/lib/supabase/client', () => ({
  getSupabaseClient: () => ({ from: mockFrom }),
}));

const USER = '11111111-1111-4111-8111-111111111111';

function profileRow(overrides: Record<string, unknown> = {}) {
  return {
    id: USER,
    display_name: 'Sara',
    avatar_url: null,
    timezone: 'Europe/Paris',
    onboarding_completed: true,
    appearance: 'system',
    language: null,
    avatar: 'pebble',
    ...overrides,
  };
}

function table(result: { data: unknown; error: { code: string; message: string } | null }) {
  const query = {
    select: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue(result),
  };
  mockFrom.mockReturnValue(query);
  return query;
}

describe('profile api: preferences', () => {
  beforeEach(() => jest.clearAllMocks());

  test('reads the three preferences with the profile', async () => {
    const query = table({
      data: profileRow({ appearance: 'dark', language: 'ar', avatar: 'pebble_girl' }),
      error: null,
    });
    const profile = await getProfile(USER);

    expect(query.select.mock.calls[0]?.[0]).toContain('appearance, language, avatar');
    expect(profile.preferences).toEqual({
      appearance: 'dark',
      language: 'ar',
      avatar: 'pebble_girl',
    });
  });

  test("saves only the changed preferences, on the person's own row", async () => {
    const query = table({ data: profileRow({ appearance: 'dark' }), error: null });
    const profile = await updatePreferences(USER, { appearance: 'dark' });

    expect(mockFrom).toHaveBeenCalledWith('profiles');
    expect(query.update).toHaveBeenCalledWith({ appearance: 'dark' });
    expect(query.eq).toHaveBeenCalledWith('id', USER);
    expect(profile.preferences.appearance).toBe('dark');
  });

  test('can send "follow the phone" for the language', async () => {
    const query = table({ data: profileRow(), error: null });
    await updatePreferences(USER, { language: null });

    expect(query.update).toHaveBeenCalledWith({ language: null });
  });

  test('refuses an invalid value before it reaches the server', async () => {
    const query = table({ data: profileRow(), error: null });

    await expect(updatePreferences(USER, { appearance: 'blue' as never })).rejects.toBeInstanceOf(
      DataAccessError,
    );
    await expect(updatePreferences(USER, {})).rejects.toBeInstanceOf(DataAccessError);
    expect(query.update).not.toHaveBeenCalled();
  });

  test('turns a database refusal into a safe error', async () => {
    table({ data: null, error: { code: '23514', message: 'check violation' } });

    await expect(updatePreferences(USER, { avatar: 'pebble_girl' })).rejects.toMatchObject({
      kind: 'invalid',
      code: '23514',
    });
  });
});

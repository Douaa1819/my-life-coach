import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import { CoachError, coachErrorMessage } from '../coach.schema';
import {
  getCoachSettings,
  getLatestConversation,
  saveCoachSettings,
  sendCoachMessage,
} from '../coach.api';

const mockInvoke = jest.fn();
const mockFrom = jest.fn();

jest.mock('@/lib/supabase/client', () => ({
  getSupabaseClient: () => ({ functions: { invoke: mockInvoke }, from: mockFrom }),
}));

const ID = '11111111-1111-4111-8111-111111111111';

function httpError(code: string, status = 429) {
  return new FunctionsHttpError(new Response(JSON.stringify({ error: code }), { status }));
}

describe('sendCoachMessage', () => {
  beforeEach(() => jest.clearAllMocks());

  test('sends the message to the coach function and maps the reply', async () => {
    mockInvoke.mockResolvedValue({
      data: {
        conversation_id: ID,
        reply: 'Hello',
        suggestions: [{ id: ID, title: 'Walk', duration_minutes: 10, effort: 1 }],
      },
      error: null,
    });
    await expect(sendCoachMessage({ message: 'Hi', conversationId: null })).resolves.toEqual({
      conversationId: ID,
      reply: 'Hello',
      suggestions: [{ id: ID, title: 'Walk', durationMinutes: 10, effort: 1, status: 'proposed' }],
      safety: null,
    });
    expect(mockInvoke).toHaveBeenCalledWith('coach-chat', { body: { message: 'Hi' } });
  });

  test('continues an existing conversation', async () => {
    mockInvoke.mockResolvedValue({
      data: { conversation_id: ID, reply: 'Ok' },
      error: null,
    });
    await sendCoachMessage({ message: 'More', conversationId: ID });
    expect(mockInvoke).toHaveBeenCalledWith('coach-chat', {
      body: { message: 'More', conversation_id: ID },
    });
  });

  test('a crisis reply is passed through with its flag', async () => {
    mockInvoke.mockResolvedValue({
      data: {
        conversation_id: ID,
        reply: 'Please reach out',
        suggestions: [],
        safety: 'crisis_redirect',
      },
      error: null,
    });
    await expect(sendCoachMessage({ message: 'x', conversationId: ID })).resolves.toMatchObject({
      safety: 'crisis_redirect',
      suggestions: [],
    });
  });

  test.each([
    ['rate_limited', 'rate_limited'],
    ['quota_exceeded', 'quota_exceeded'],
    ['invalid_input', 'invalid'],
    ['unavailable', 'unavailable'],
  ])('the server code %s becomes the kind %s', async (code, kind) => {
    mockInvoke.mockResolvedValue({ data: null, error: httpError(code, 429) });
    await expect(sendCoachMessage({ message: 'x', conversationId: null })).rejects.toMatchObject({
      kind,
    });
  });

  test('no connection is a network problem', async () => {
    mockInvoke.mockResolvedValue({
      data: null,
      error: new FunctionsFetchError(new Error('offline')),
    });
    await expect(sendCoachMessage({ message: 'x', conversationId: null })).rejects.toMatchObject({
      kind: 'network',
    });
  });

  test('a reply in an unexpected shape is treated as unavailable, never shown', async () => {
    mockInvoke.mockResolvedValue({ data: { surprise: true }, error: null });
    await expect(sendCoachMessage({ message: 'x', conversationId: null })).rejects.toMatchObject({
      kind: 'unavailable',
    });
  });
});

describe('coachErrorMessage', () => {
  test('every kind is kind, and none blames the person or shows technical text', () => {
    for (const kind of [
      'rate_limited',
      'quota_exceeded',
      'unavailable',
      'network',
      'invalid',
    ] as const) {
      const message = coachErrorMessage(new CoachError(kind));
      expect(message.length).toBeGreaterThan(10);
      expect(message).not.toMatch(/error|exception|500|stack|fail/i);
    }
    expect(coachErrorMessage(new Error('boom'))).toMatch(/Nothing is wrong on your side/);
  });
});

describe('conversation and settings', () => {
  beforeEach(() => jest.clearAllMocks());

  test('no conversation yet is an empty one', async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
    };
    mockFrom.mockReturnValue(query);
    await expect(getLatestConversation()).resolves.toEqual({ conversationId: null, messages: [] });
  });

  test('a person who never opened the privacy controls shares nothing', async () => {
    mockFrom.mockReturnValue({
      select: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
    });
    await expect(getCoachSettings()).resolves.toEqual({
      shareGoals: false,
      shareHabits: false,
      shareCheckins: false,
      tone: 'gentle',
    });
  });

  test('saving settings sends only the sharing switches and the tone', async () => {
    const query = {
      upsert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({
        data: { share_goals: true, share_habits: false, share_checkins: false, tone: 'direct' },
        error: null,
      }),
    };
    mockFrom.mockReturnValue(query);
    await expect(
      saveCoachSettings({
        shareGoals: true,
        shareHabits: false,
        shareCheckins: false,
        tone: 'direct',
      }),
    ).resolves.toMatchObject({ shareGoals: true, tone: 'direct' });
    expect(query.upsert).toHaveBeenCalledWith(
      { share_goals: true, share_habits: false, share_checkins: false, tone: 'direct' },
      { onConflict: 'user_id' },
    );
  });
});

import { type Session } from '@supabase/supabase-js';

import { type AuthState, authReducer, initialAuthState } from '../auth-state';

function session(userId: string): Session {
  return {
    access_token: 'access',
    refresh_token: 'refresh',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: userId,
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: '2026-01-01T00:00:00Z',
    },
  };
}

function signedIn(userId = 'user-a'): AuthState {
  return authReducer(initialAuthState, {
    type: 'authEvent',
    event: 'INITIAL_SESSION',
    session: session(userId),
  });
}

describe('authReducer', () => {
  test('starts loading', () => {
    expect(initialAuthState.status).toBe('loading');
  });

  test('restores a stored session on start', () => {
    const state = signedIn();
    expect(state.status).toBe('signedIn');
    expect(state.session?.user.id).toBe('user-a');
    expect(state.isRecovery).toBe(false);
  });

  test('resolves to signed out without a stored session, with no notice', () => {
    const state = authReducer(initialAuthState, {
      type: 'authEvent',
      event: 'INITIAL_SESSION',
      session: null,
    });
    expect(state).toMatchObject({ status: 'signedOut', session: null, notice: null });
  });

  test('a user-initiated sign-out shows no notice', () => {
    let state = authReducer(signedIn(), { type: 'signOutRequested' });
    state = authReducer(state, { type: 'authEvent', event: 'SIGNED_OUT', session: null });
    expect(state).toMatchObject({ status: 'signedOut', notice: null, signOutRequested: false });
  });

  test('a deleted account ends with its own calm notice, never "session expired"', () => {
    let state = authReducer(signedIn('user-a'), { type: 'accountDeleted' });
    expect(state.notice).toBe('accountDeleted');
    state = authReducer(state, { type: 'authEvent', event: 'SIGNED_OUT', session: null });
    expect(state).toMatchObject({
      status: 'signedOut',
      notice: 'accountDeleted',
      signOutRequested: false,
    });
    expect(state.endedSession).toEqual({ userId: 'user-a', reason: 'signOutRequested' });
  });

  test('losing the session without asking reports it as expired', () => {
    const state = authReducer(signedIn(), {
      type: 'authEvent',
      event: 'SIGNED_OUT',
      session: null,
    });
    expect(state).toMatchObject({ status: 'signedOut', notice: 'sessionExpired' });
  });

  test('a refresh failure at start-up is reported as expired', () => {
    const state = authReducer(initialAuthState, {
      type: 'authEvent',
      event: 'SIGNED_OUT',
      session: null,
    });
    expect(state.notice).toBe('sessionExpired');
  });

  test('signing in clears the notice', () => {
    let state = authReducer(signedIn(), { type: 'authEvent', event: 'SIGNED_OUT', session: null });
    state = authReducer(state, { type: 'authEvent', event: 'SIGNED_IN', session: session('a') });
    expect(state.notice).toBeNull();
  });

  test('dismissing the notice clears it', () => {
    let state = authReducer(signedIn(), { type: 'authEvent', event: 'SIGNED_OUT', session: null });
    state = authReducer(state, { type: 'noticeDismissed' });
    expect(state.notice).toBeNull();
  });

  test('a password-recovery link enters recovery mode', () => {
    const state = authReducer(initialAuthState, {
      type: 'authEvent',
      event: 'PASSWORD_RECOVERY',
      session: session('user-a'),
    });
    expect(state).toMatchObject({ status: 'signedIn', isRecovery: true });
  });

  test('recovery survives token refreshes for the same user', () => {
    let state = authReducer(initialAuthState, {
      type: 'authEvent',
      event: 'PASSWORD_RECOVERY',
      session: session('user-a'),
    });
    state = authReducer(state, {
      type: 'authEvent',
      event: 'TOKEN_REFRESHED',
      session: session('user-a'),
    });
    expect(state.isRecovery).toBe(true);
  });

  test('recovery does not carry over to another user', () => {
    let state = authReducer(initialAuthState, {
      type: 'authEvent',
      event: 'PASSWORD_RECOVERY',
      session: session('user-a'),
    });
    state = authReducer(state, { type: 'authEvent', event: 'SIGNED_IN', session: session('b') });
    expect(state.isRecovery).toBe(false);
  });

  test('completing recovery leaves the user signed in', () => {
    let state = authReducer(initialAuthState, {
      type: 'authEvent',
      event: 'PASSWORD_RECOVERY',
      session: session('user-a'),
    });
    state = authReducer(state, { type: 'recoveryCompleted' });
    expect(state).toMatchObject({ status: 'signedIn', isRecovery: false });
  });

  describe('records which session definitively ended, so its local drafts are deleted', () => {
    test('an explicit sign-out', () => {
      let state = authReducer(signedIn('user-a'), { type: 'signOutRequested' });
      state = authReducer(state, { type: 'authEvent', event: 'SIGNED_OUT', session: null });
      expect(state.endedSession).toEqual({ userId: 'user-a', reason: 'signOutRequested' });
    });

    test('a rejected or revoked refresh token', () => {
      const state = authReducer(signedIn('user-a'), {
        type: 'authEvent',
        event: 'SIGNED_OUT',
        session: null,
      });
      expect(state.endedSession).toEqual({ userId: 'user-a', reason: 'sessionRejected' });
    });

    test('another account signing in', () => {
      const state = authReducer(signedIn('user-a'), {
        type: 'authEvent',
        event: 'SIGNED_IN',
        session: session('user-b'),
      });
      expect(state.endedSession).toEqual({ userId: 'user-a', reason: 'userChanged' });
    });

    test.each(['TOKEN_REFRESHED', 'USER_UPDATED', 'SIGNED_IN'] as const)(
      'not a %s event for the same user',
      (event) => {
        const state = authReducer(signedIn('user-a'), {
          type: 'authEvent',
          event,
          session: session('user-a'),
        });
        expect(state.endedSession).toBeNull();
      },
    );

    test('not a session-less event that is not a sign-out', () => {
      const state = authReducer(signedIn('user-a'), {
        type: 'authEvent',
        event: 'INITIAL_SESSION',
        session: null,
      });
      expect(state.endedSession).toBeNull();
    });

    test('not a start without a stored session, where no user is known', () => {
      const state = authReducer(initialAuthState, {
        type: 'authEvent',
        event: 'SIGNED_OUT',
        session: null,
      });
      expect(state.endedSession).toBeNull();
    });

    test('keeps the last ended session through later events', () => {
      let state = authReducer(signedIn('user-a'), {
        type: 'authEvent',
        event: 'SIGNED_OUT',
        session: null,
      });
      const ended = state.endedSession;
      state = authReducer(state, { type: 'authEvent', event: 'SIGNED_IN', session: session('b') });
      expect(state.endedSession).toBe(ended);
    });
  });

  test('signing out ends recovery', () => {
    let state = authReducer(initialAuthState, {
      type: 'authEvent',
      event: 'PASSWORD_RECOVERY',
      session: session('user-a'),
    });
    state = authReducer(state, { type: 'authEvent', event: 'SIGNED_OUT', session: null });
    expect(state.isRecovery).toBe(false);
  });
});

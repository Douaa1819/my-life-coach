import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import { renderWithProviders } from '@/test/render';

import { updatePassword } from '../auth.api';
import { ResetPasswordScreen } from '../screens/reset-password-screen';
import { useAuthLinkExchange } from '../use-auth-link';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

jest.mock('../auth.api', () => ({
  updatePassword: jest.fn(),
}));

jest.mock('../use-auth-link', () => ({
  useAuthLink: () => ({ kind: 'none' }),
  useAuthLinkExchange: jest.fn(),
}));

const mockCompleteRecovery = jest.fn();
const mockSignOut = jest.fn(() => Promise.resolve());
let mockAuthStatus: 'signedIn' | 'signedOut' | 'loading' = 'signedIn';

jest.mock('../auth-provider', () => ({
  useAuth: () => ({
    state: { status: mockAuthStatus, session: null, isRecovery: true },
    completeRecovery: mockCompleteRecovery,
    signOut: mockSignOut,
  }),
}));

const updatePasswordMock = jest.mocked(updatePassword);
const exchangeMock = jest.mocked(useAuthLinkExchange);

async function typePasswords(newPassword: string, confirmation: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('New password'), newPassword);
  await user.type(screen.getByLabelText('Confirm new password'), confirmation);
  return user;
}

describe('ResetPasswordScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthStatus = 'signedIn';
    exchangeMock.mockReturnValue({ status: 'success' });
  });

  test('shows both password fields and keeps the button off until the form is valid', async () => {
    await renderWithProviders(<ResetPasswordScreen />);

    expect(screen.getByText('Choose a new password')).toBeOnTheScreen();
    expect(screen.getByLabelText('New password')).toBeOnTheScreen();
    expect(screen.getByLabelText('Confirm new password')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Reset password' })).toBeDisabled();
  });

  test('has a show and hide control on each password field', async () => {
    await renderWithProviders(<ResetPasswordScreen />);
    expect(screen.getAllByRole('button', { name: 'Show password' })).toHaveLength(2);

    const user = userEvent.setup();
    await user.press(screen.getAllByRole('button', { name: 'Show password' })[0]!);
    expect(screen.getByRole('button', { name: 'Hide password' })).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: 'Show password' })).toHaveLength(1);
  });

  test('explains a password that is too short and updates the live checks', async () => {
    await renderWithProviders(<ResetPasswordScreen />);
    expect(screen.getByLabelText('At least 8 characters: not yet')).toBeOnTheScreen();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('New password'), 'abc1');

    expect(await screen.findByText('Use at least 8 characters.')).toBeOnTheScreen();
    expect(screen.getByLabelText('A letter: done')).toBeOnTheScreen();
    expect(screen.getByLabelText('A number: done')).toBeOnTheScreen();
    expect(screen.getByLabelText('At least 8 characters: not yet')).toBeOnTheScreen();
  });

  test('asks for a letter and a number', async () => {
    await renderWithProviders(<ResetPasswordScreen />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('New password'), 'abcdefghij');

    expect(
      await screen.findByText('Include at least one letter (a–z) and one number.'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('A number: not yet')).toBeOnTheScreen();
  });

  test('shows a message and stays disabled when the two passwords differ', async () => {
    await renderWithProviders(<ResetPasswordScreen />);
    await typePasswords('River-Stone-42', 'River-Stone-43');

    expect(await screen.findByText("The two passwords don't match.")).toBeOnTheScreen();
    expect(screen.getByLabelText('Both passwords match: not yet')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Reset password' })).toBeDisabled();
  });

  test('saves only the password, then shows the success screen', async () => {
    updatePasswordMock.mockResolvedValue();
    await renderWithProviders(<ResetPasswordScreen />);
    const user = await typePasswords('River-Stone-42', 'River-Stone-42');

    expect(screen.getByLabelText('Both passwords match: done')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Reset password' }));

    expect(await screen.findByText('Password updated')).toBeOnTheScreen();
    expect(updatePasswordMock.mock.calls[0]?.[0]).toEqual({ password: 'River-Stone-42' });
    expect(mockCompleteRecovery).toHaveBeenCalledTimes(1);

    await user.press(screen.getByRole('button', { name: 'Continue' }));
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  test('tells the person when the server refuses a reused password', async () => {
    updatePasswordMock.mockRejectedValue(new AuthApiError('Same password', 422, 'same_password'));
    await renderWithProviders(<ResetPasswordScreen />);
    const user = await typePasswords('River-Stone-42', 'River-Stone-42');
    await user.press(screen.getByRole('button', { name: 'Reset password' }));

    expect(
      await screen.findByText('Choose a password you have not used for this account before.'),
    ).toBeOnTheScreen();
    expect(mockCompleteRecovery).not.toHaveBeenCalled();
  });

  test('explains a network failure and keeps the typed passwords', async () => {
    updatePasswordMock.mockRejectedValue(new AuthRetryableFetchError('Failed to fetch', 0));
    await renderWithProviders(<ResetPasswordScreen />);
    const user = await typePasswords('River-Stone-42', 'River-Stone-42');
    await user.press(screen.getByRole('button', { name: 'Reset password' }));

    expect(
      await screen.findByText("We couldn't reach the server. Check your connection and try again."),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Reset password' })).toBeEnabled();
  });

  test('cancel signs out and returns to the welcome screen', async () => {
    await renderWithProviders(<ResetPasswordScreen />);
    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith('/welcome');
  });

  test('shows a loader while the link is being checked', async () => {
    exchangeMock.mockReturnValue({ status: 'pending' });
    await renderWithProviders(<ResetPasswordScreen />);

    expect(screen.getByText('Checking your link')).toBeOnTheScreen();
    expect(screen.queryByLabelText('New password')).toBeNull();
  });

  test('an expired or used link offers a new one', async () => {
    exchangeMock.mockReturnValue({ status: 'error', kind: 'linkExpired' });
    mockAuthStatus = 'signedOut';
    await renderWithProviders(<ResetPasswordScreen />);

    expect(screen.getByText('This link no longer works')).toBeOnTheScreen();
    expect(
      screen.getByText('This link has expired or was already used. Request a new one.'),
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText('New password')).toBeNull();

    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Request a new link' }));
    expect(router.replace).toHaveBeenCalledWith('/forgot-password');
    await user.press(screen.getByRole('button', { name: 'Back to sign in' }));
    expect(router.replace).toHaveBeenCalledWith('/sign-in');
  });

  test('a link opened without a session is treated as invalid', async () => {
    exchangeMock.mockReturnValue({ status: 'none' });
    mockAuthStatus = 'signedOut';
    await renderWithProviders(<ResetPasswordScreen />);

    expect(screen.getByText('This link no longer works')).toBeOnTheScreen();
  });

  test('says so when the phone is offline while opening the link', async () => {
    exchangeMock.mockReturnValue({ status: 'error', kind: 'network' });
    mockAuthStatus = 'signedOut';
    await renderWithProviders(<ResetPasswordScreen />);

    expect(screen.getByText('You seem to be offline')).toBeOnTheScreen();
    expect(
      screen.getByText("We couldn't reach the server. Check your connection and try again."),
    ).toBeOnTheScreen();
  });
});

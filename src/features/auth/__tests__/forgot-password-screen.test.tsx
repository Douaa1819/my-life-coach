import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { act, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import { renderWithProviders } from '@/test/render';

import { requestPasswordReset } from '../auth.api';
import { ForgotPasswordScreen } from '../screens/forgot-password-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

jest.mock('../auth.api', () => ({
  requestPasswordReset: jest.fn(),
}));

const requestMock = jest.mocked(requestPasswordReset);

describe('ForgotPasswordScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  function setup() {
    return userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  }

  test('asks for the email in friendly words', async () => {
    await renderWithProviders(<ForgotPasswordScreen />);

    expect(screen.getByText('Forgot your password?')).toBeOnTheScreen();
    expect(
      screen.getByText(
        "No worries. Enter your email and we'll send you a link to choose a new one.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send me a link' })).toBeOnTheScreen();
  });

  test('validates the email before asking the server', async () => {
    await renderWithProviders(<ForgotPasswordScreen />);
    const user = setup();
    await user.press(screen.getByRole('button', { name: 'Send me a link' }));

    expect(await screen.findByText('Enter your email address.')).toBeOnTheScreen();
    expect(requestMock).not.toHaveBeenCalled();
  });

  test('sends a normalized request and shows the inbox message', async () => {
    requestMock.mockResolvedValue();
    await renderWithProviders(<ForgotPasswordScreen />);
    const user = setup();
    await user.type(screen.getByLabelText('Email'), '  Sam@Example.com ');
    await user.press(screen.getByRole('button', { name: 'Send me a link' }));

    expect(await screen.findByText('Check your inbox')).toBeOnTheScreen();
    expect(requestMock.mock.calls[0]?.[0]).toEqual({ email: 'sam@example.com' });
    expect(screen.getByText(/If an account exists for sam@example.com/)).toBeOnTheScreen();
    expect(screen.getByText('The link expires after one hour and works once.')).toBeOnTheScreen();
  });

  test('"Send it again" waits 60 seconds, then asks again for the same address', async () => {
    requestMock.mockResolvedValue();
    await renderWithProviders(<ForgotPasswordScreen />);
    const user = setup();
    await user.type(screen.getByLabelText('Email'), 'sam@example.com');
    await user.press(screen.getByRole('button', { name: 'Send me a link' }));
    await screen.findByText('Check your inbox');

    expect(screen.getByRole('button', { name: 'Send it again' })).toBeDisabled();
    expect(screen.getByText('You can ask again in 60 seconds.')).toBeOnTheScreen();

    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(screen.queryByText(/You can ask again in/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Send it again' })).toBeEnabled();

    await user.press(screen.getByRole('button', { name: 'Send it again' }));
    expect(requestMock).toHaveBeenCalledTimes(2);
    expect(requestMock.mock.calls[1]?.[0]).toEqual({ email: 'sam@example.com' });
    expect(await screen.findByText('You can ask again in 60 seconds.')).toBeOnTheScreen();
  });

  test('explains a network failure and stays on the form', async () => {
    requestMock.mockRejectedValue(new AuthRetryableFetchError('Failed to fetch', 0));
    await renderWithProviders(<ForgotPasswordScreen />);
    const user = setup();
    await user.type(screen.getByLabelText('Email'), 'sam@example.com');
    await user.press(screen.getByRole('button', { name: 'Send me a link' }));

    expect(
      await screen.findByText("We couldn't reach the server. Check your connection and try again."),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Check your inbox')).toBeNull();
  });

  test('goes back to sign in', async () => {
    await renderWithProviders(<ForgotPasswordScreen />);
    const user = setup();
    await user.press(screen.getByRole('button', { name: 'Back to sign in' }));

    expect(router.replace).toHaveBeenCalledWith('/sign-in');
  });
});

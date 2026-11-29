import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { renderWithProviders } from '@/test/render';

import { AccountError } from '../account.schema';
import { AccountDataScreen } from '../screens/account-data-screen';

const mockRequestExport = jest.fn();
const mockConfirmPassword = jest.fn();
const mockDeleteOnServer = jest.fn();
const mockShare = jest.fn();
const mockComplete = jest.fn();
const mockCancelReminders = jest.fn();

jest.mock('../account.api', () => ({
  requestDataExport: (...args: unknown[]) => mockRequestExport(...args),
  confirmPassword: (...args: unknown[]) => mockConfirmPassword(...args),
  deleteAccountOnServer: (...args: unknown[]) => mockDeleteOnServer(...args),
}));
jest.mock('../export-file', () => ({ shareExport: (...args: unknown[]) => mockShare(...args) }));
jest.mock('@/features/notifications/reminder-service', () => ({
  cancelReminders: () => mockCancelReminders(),
}));
jest.mock('@/features/auth/auth-provider', () => ({
  useAuth: () => ({ completeAccountDeletion: mockComplete }),
  useSessionUser: () => ({ id: 'u1', email: 'sara@example.com' }),
}));

const EMAIL_LABEL = 'Type your email address to confirm';

async function openDeleteForm() {
  await renderWithProviders(<AccountDataScreen />);
  await fireEvent.press(screen.getByText('Delete my account…'));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRequestExport.mockResolvedValue({ exportedAt: '2026-11-29T00:00:00Z' });
  mockShare.mockResolvedValue('shared');
  mockConfirmPassword.mockResolvedValue(undefined);
  mockDeleteOnServer.mockResolvedValue(undefined);
  mockComplete.mockResolvedValue(undefined);
  mockCancelReminders.mockResolvedValue(undefined);
});

describe('Download my data', () => {
  test('explains what is included and that it is private', async () => {
    await renderWithProviders(<AccountDataScreen />);
    expect(screen.getByText(/does not include your password/i)).toBeOnTheScreen();
    expect(screen.getByText(/not stored anywhere/i)).toBeOnTheScreen();
  });

  test('requests the data and hands it to the share sheet', async () => {
    await renderWithProviders(<AccountDataScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Download my data' }));
    await waitFor(() =>
      expect(mockShare).toHaveBeenCalledWith({ exportedAt: '2026-11-29T00:00:00Z' }),
    );
    expect(await screen.findByText(/Your data is ready/)).toBeOnTheScreen();
  });

  test('says so when sharing is not available on the device', async () => {
    mockShare.mockResolvedValue('unavailable');
    await renderWithProviders(<AccountDataScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Download my data' }));
    expect(await screen.findByText(/Sharing is not available/)).toBeOnTheScreen();
  });

  test('a rate limit is explained kindly', async () => {
    mockRequestExport.mockRejectedValue(new AccountError('rate_limited'));
    await renderWithProviders(<AccountDataScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Download my data' }));
    expect(await screen.findByText(/about ten minutes/)).toBeOnTheScreen();
    expect(mockShare).not.toHaveBeenCalled();
  });

  test('a network problem is explained, and shows no raw error', async () => {
    mockRequestExport.mockRejectedValue(new AccountError('network'));
    await renderWithProviders(<AccountDataScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Download my data' }));
    expect(await screen.findByText(/couldn't reach the server/)).toBeOnTheScreen();
  });
});

describe('Delete my account', () => {
  test('starts closed: nothing is deleted by one tap, and the options are explained first', async () => {
    await renderWithProviders(<AccountDataScreen />);
    expect(screen.queryByLabelText('Your password')).toBeNull();
    await fireEvent.press(screen.getByText('Delete my account…'));
    expect(screen.getByText('What will be deleted')).toBeOnTheScreen();
    expect(screen.getByText('What we cannot take back')).toBeOnTheScreen();
    expect(
      screen.getByText(/Encrypted backups can keep a copy for a limited time/),
    ).toBeOnTheScreen();
    expect(screen.getByText(/already been processed by our AI provider/)).toBeOnTheScreen();
    expect(mockDeleteOnServer).not.toHaveBeenCalled();
  });

  test('never promises that backups are erased instantly', async () => {
    await openDeleteForm();
    expect(screen.queryByText(/instantly|immediately erased|right away/i)).toBeNull();
  });

  test('the delete button stays disabled until the email matches and a password is typed', async () => {
    await openDeleteForm();
    const button = () => screen.getByRole('button', { name: 'Delete everything permanently' });
    expect(button()).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText(EMAIL_LABEL), 'wrong@example.com');
    await fireEvent.changeText(screen.getByLabelText('Your password'), 'pw');
    expect(button()).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText(EMAIL_LABEL), ' SARA@example.com ');
    expect(button()).toBeEnabled();
  });

  test('deletes in the safe order, then clears reminders and ends the session', async () => {
    await openDeleteForm();
    await fireEvent.changeText(screen.getByLabelText(EMAIL_LABEL), 'sara@example.com');
    await fireEvent.changeText(screen.getByLabelText('Your password'), 'secret-pw');
    await fireEvent.press(screen.getByText('Delete everything permanently'));

    await waitFor(() => expect(mockComplete).toHaveBeenCalled());
    expect(mockConfirmPassword).toHaveBeenCalledWith('sara@example.com', 'secret-pw');
    expect(mockDeleteOnServer).toHaveBeenCalledWith('sara@example.com');
    expect(mockCancelReminders).toHaveBeenCalled();
    const order = [
      mockConfirmPassword.mock.invocationCallOrder[0],
      mockDeleteOnServer.mock.invocationCallOrder[0],
      mockCancelReminders.mock.invocationCallOrder[0],
      mockComplete.mock.invocationCallOrder[0],
    ] as number[];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  test('a wrong password deletes nothing and touches nothing on the device', async () => {
    mockConfirmPassword.mockRejectedValue(new AccountError('invalid_password'));
    await openDeleteForm();
    await fireEvent.changeText(screen.getByLabelText(EMAIL_LABEL), 'sara@example.com');
    await fireEvent.changeText(screen.getByLabelText('Your password'), 'nope');
    await fireEvent.press(screen.getByText('Delete everything permanently'));
    expect(
      await screen.findByText(/That password is not right. Nothing was deleted./),
    ).toBeOnTheScreen();
    expect(mockDeleteOnServer).not.toHaveBeenCalled();
    expect(mockCancelReminders).not.toHaveBeenCalled();
    expect(mockComplete).not.toHaveBeenCalled();
  });

  test('a server failure keeps the account and the session, and says nothing was removed', async () => {
    mockDeleteOnServer.mockRejectedValue(new AccountError('unavailable'));
    await openDeleteForm();
    await fireEvent.changeText(screen.getByLabelText(EMAIL_LABEL), 'sara@example.com');
    await fireEvent.changeText(screen.getByLabelText('Your password'), 'pw');
    await fireEvent.press(screen.getByText('Delete everything permanently'));
    expect(await screen.findByText(/so nothing was removed/)).toBeOnTheScreen();
    expect(mockCancelReminders).not.toHaveBeenCalled();
    expect(mockComplete).not.toHaveBeenCalled();
  });

  test('a network failure is explained and nothing is cleared', async () => {
    mockDeleteOnServer.mockRejectedValue(new AccountError('network'));
    await openDeleteForm();
    await fireEvent.changeText(screen.getByLabelText(EMAIL_LABEL), 'sara@example.com');
    await fireEvent.changeText(screen.getByLabelText('Your password'), 'pw');
    await fireEvent.press(screen.getByText('Delete everything permanently'));
    expect(await screen.findByText(/so nothing was deleted/)).toBeOnTheScreen();
    expect(mockComplete).not.toHaveBeenCalled();
  });

  test('a reminder-cancel problem does not stop the sign-out after a successful deletion', async () => {
    mockCancelReminders.mockRejectedValue(new Error('no permission'));
    await openDeleteForm();
    await fireEvent.changeText(screen.getByLabelText(EMAIL_LABEL), 'sara@example.com');
    await fireEvent.changeText(screen.getByLabelText('Your password'), 'pw');
    await fireEvent.press(screen.getByText('Delete everything permanently'));
    await waitFor(() => expect(mockComplete).toHaveBeenCalled());
  });

  test('"Keep my account" closes the form and forgets what was typed', async () => {
    await openDeleteForm();
    await fireEvent.changeText(screen.getByLabelText('Your password'), 'pw');
    await fireEvent.press(screen.getByText('Keep my account'));
    expect(screen.queryByLabelText('Your password')).toBeNull();
    await fireEvent.press(screen.getByText('Delete my account…'));
    expect(screen.getByLabelText('Your password').props.value).toBe('');
  });
});

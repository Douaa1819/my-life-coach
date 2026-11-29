import { useMutation } from '@tanstack/react-query';

import { useAuth, useSessionUser } from '@/features/auth/auth-provider';
import { cancelReminders } from '@/features/notifications/reminder-service';

import { confirmPassword, deleteAccountOnServer, requestDataExport } from './account.api';
import { AccountError, type DeleteConfirmation, emailsMatch } from './account.schema';
import { type ShareOutcome, shareExport } from './export-file';

/** Fetches the person's data and offers it through the share sheet (or a download on the web). */
export function useExportData() {
  return useMutation<ShareOutcome, Error>({
    mutationFn: async () => shareExport(await requestDataExport()),
    // The result holds personal data. It is dropped as soon as the share sheet has been used.
    gcTime: 0,
  });
}

/**
 * Permanent deletion, in the only order that is safe: check the typed email, prove it is the
 * owner with the password, delete on the server, and only then clear the device and sign out.
 * Nothing on the device is touched if the server did not confirm the deletion.
 */
export function useDeleteAccount() {
  const user = useSessionUser();
  const { completeAccountDeletion } = useAuth();

  return useMutation<void, Error, DeleteConfirmation>({
    mutationFn: async ({ email, password }) => {
      const accountEmail = user?.email;
      if (!accountEmail || !emailsMatch(email, accountEmail))
        throw new AccountError('email_mismatch');
      await confirmPassword(accountEmail, password);
      await deleteAccountOnServer(email.trim());
      try {
        await cancelReminders();
      } catch {
        // Reminders are local only; they stay quiet without an account anyway.
      }
      await completeAccountDeletion();
    },
    gcTime: 0,
  });
}

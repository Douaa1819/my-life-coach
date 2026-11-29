import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Button,
  Card,
  InlineMessage,
  PasswordField,
  Screen,
  Text,
  TextField,
} from '@/components/ui';
import { spacing } from '@/design';
import { useSessionUser } from '@/features/auth/auth-provider';

import { AccountError, type AccountErrorKind, emailsMatch } from '../account.schema';
import { useDeleteAccount, useExportData } from '../use-account';

const exportMessages: Partial<Record<AccountErrorKind, string>> = {
  network: "We couldn't reach the server. Check your connection and try again.",
  rate_limited:
    'You already downloaded a copy a moment ago. Please try again in about ten minutes.',
  too_large: 'Your data is too large to export in one go. Please contact us and we will help.',
};

const deleteMessages: Partial<Record<AccountErrorKind, string>> = {
  network:
    "We couldn't reach the server, so nothing was deleted. Check your connection and try again.",
  invalid_password: 'That password is not right. Nothing was deleted.',
  email_mismatch: 'That is not the email address of this account. Nothing was deleted.',
  reauth_required: 'For your safety, please enter your password again. Nothing was deleted.',
};

function kindOf(error: unknown): AccountErrorKind {
  return error instanceof AccountError ? error.kind : 'unavailable';
}

function ExportSection() {
  const exportData = useExportData();
  const [unavailable, setUnavailable] = useState(false);

  return (
    <Card>
      <View style={styles.section}>
        <Text variant="headline" role="heading">
          Download my data
        </Text>
        <Text variant="body" color="textSecondary">
          Get a copy of everything stored about you: your account details, goals, tasks, habits,
          check-ins, XP and coach conversations. It is one readable file (JSON). It is made only
          when you ask, is not stored anywhere, and you choose where it goes. It does not include
          your password.
        </Text>
        <Text variant="caption" color="textSecondary">
          The file contains your private notes and messages, so keep it somewhere safe.
        </Text>
        {exportData.isError && (
          <InlineMessage
            tone="danger"
            message={
              exportMessages[kindOf(exportData.error)] ??
              "We couldn't prepare your data. Please try again in a moment."
            }
          />
        )}
        {exportData.isSuccess && !unavailable && (
          <InlineMessage tone="success" message="Your data is ready. Choose where to save it." />
        )}
        {unavailable && (
          <InlineMessage
            tone="danger"
            message="Sharing is not available on this device, so the file could not be saved."
          />
        )}
        <Button
          label="Download my data"
          variant="secondary"
          fullWidth
          loading={exportData.isPending}
          onPress={() => {
            setUnavailable(false);
            exportData.mutate(undefined, {
              onSuccess: (outcome) => setUnavailable(outcome === 'unavailable'),
            });
          }}
        />
      </View>
    </Card>
  );
}

function DeleteSection() {
  const user = useSessionUser();
  const deleteAccount = useDeleteAccount();
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const ready = emailsMatch(email, user?.email) && password.length > 0;

  return (
    <Card>
      <View style={styles.section}>
        <Text variant="headline" role="heading">
          Delete my account
        </Text>
        <Text variant="body" color="textSecondary">
          This permanently deletes your account and everything in it. It cannot be undone.
        </Text>

        {!isOpen ? (
          <Button
            label="Delete my account…"
            variant="destructive"
            fullWidth
            onPress={() => setIsOpen(true)}
          />
        ) : (
          <View style={styles.section}>
            <Text variant="label">What will be deleted</Text>
            <View style={styles.list}>
              {[
                'Your sign-in (email and password) and all active sessions on every device.',
                'Your name, time zone and preferences.',
                'Your goals, plans, tasks and habits.',
                'Your check-ins, notes, weekly reviews and XP.',
                'Your coach conversations, suggestions and settings.',
              ].map((line) => (
                <Text key={line} variant="bodySmall" color="textSecondary">
                  {`•  ${line}`}
                </Text>
              ))}
            </View>
            <Text variant="label">What we cannot take back</Text>
            <View style={styles.list}>
              <Text variant="bodySmall" color="textSecondary">
                {
                  '•  Anything you wrote to the AI coach has already been processed by our AI provider, under that provider’s own terms.'
                }
              </Text>
              <Text variant="bodySmall" color="textSecondary">
                {
                  '•  Encrypted backups can keep a copy for a limited time before they expire. They are not used to restore your account.'
                }
              </Text>
            </View>
            <Text variant="caption" color="textSecondary">
              Want to keep a copy first? Use “Download my data” above. Once you delete, we cannot
              recover anything.
            </Text>

            <TextField
              label="Type your email address to confirm"
              value={email}
              onChangeText={(value) => {
                deleteAccount.reset();
                setEmail(value);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              placeholder={user?.email ?? ''}
            />
            <PasswordField
              purpose="current"
              label="Your password"
              value={password}
              onChangeText={(value) => {
                deleteAccount.reset();
                setPassword(value);
              }}
            />

            {deleteAccount.isError && (
              <InlineMessage
                tone="danger"
                message={
                  deleteMessages[kindOf(deleteAccount.error)] ??
                  "We couldn't delete your account, so nothing was removed. Please try again in a moment."
                }
              />
            )}

            <Button
              label="Delete everything permanently"
              variant="destructive"
              fullWidth
              disabled={!ready}
              loading={deleteAccount.isPending}
              onPress={() => deleteAccount.mutate({ email, password })}
            />
            <Button
              label="Keep my account"
              variant="ghost"
              fullWidth
              disabled={deleteAccount.isPending}
              onPress={() => {
                deleteAccount.reset();
                setPassword('');
                setEmail('');
                setIsOpen(false);
              }}
            />
          </View>
        )}
      </View>
    </Card>
  );
}

export function AccountDataScreen() {
  return (
    <Screen>
      <Text variant="title" role="heading">
        Your data
      </Text>
      <Text variant="body" color="textSecondary">
        It is yours. Take a copy any time, or delete it all.
      </Text>
      <ExportSection />
      <DeleteSection />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  list: {
    gap: spacing.xs,
  },
});

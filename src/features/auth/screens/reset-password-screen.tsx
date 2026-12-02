import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { Button, InlineMessage, LoadingState, PasswordField, Screen } from '@/components/ui';

import { updatePassword } from '../auth.api';
import { classifyAuthError, getAuthErrorMessage } from '../auth-errors';
import { authRedirectPaths } from '../auth-links';
import { useAuth } from '../auth-provider';
import { newPasswordSchema, PASSWORD_MISMATCH_MESSAGE } from '../auth.schema';
import { AuthFeedback } from '../components/auth-feedback';
import { AuthScreen } from '../components/auth-screen';
import { PasswordChecklist } from '../components/password-checklist';
import { passwordChecks } from '../password-checks';
import { rootHref } from '@/components/navigation/tab-routes';
import { useAuthLink, useAuthLinkExchange } from '../use-auth-link';

/**
 * Choose a new password after opening the recovery email. The link is redeemed once, the form
 * checks the password live, and the password is saved only when it is valid and confirmed.
 */
export function ResetPasswordScreen() {
  const { state, completeRecovery, signOut } = useAuth();
  const link = useAuthLink(authRedirectPaths.resetPassword);
  const exchange = useAuthLinkExchange(link);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const updateMutation = useMutation({
    mutationFn: updatePassword,
    onSuccess: completeRecovery,
  });
  const errorKind = updateMutation.error ? classifyAuthError(updateMutation.error) : null;

  const passwordResult = newPasswordSchema.safeParse(password);
  // Messages show once the person has typed something, and update as they type.
  const passwordError =
    password !== '' && !passwordResult.success
      ? passwordResult.error.issues[0]?.message
      : undefined;
  const confirmationError =
    confirmation !== '' && confirmation !== password ? PASSWORD_MISMATCH_MESSAGE : undefined;
  const canSubmit = passwordResult.success && password === confirmation;

  function submit() {
    if (!canSubmit || updateMutation.isPending) return;
    updateMutation.mutate({ password });
  }

  async function cancel() {
    await signOut();
    router.replace('/welcome');
  }

  if (updateMutation.isSuccess) {
    return (
      <AuthFeedback
        icon="verified"
        tone="primary"
        pebble="celebrate"
        title="Password updated"
        message="You are signed in with your new password."
        actionLabel="Continue"
        onAction={() => router.replace(rootHref)}
      />
    );
  }

  if (exchange.status === 'pending' || state.status === 'loading') {
    return (
      <Screen scroll={false}>
        <LoadingState label="Checking your link" />
      </Screen>
    );
  }

  if (exchange.status === 'error' || state.status !== 'signedIn') {
    const isOffline = exchange.status === 'error' && exchange.kind === 'network';
    return (
      <AuthFeedback
        icon={isOffline ? 'error' : 'key'}
        tone="danger"
        pebble="rest"
        title={isOffline ? 'You seem to be offline' : 'This link no longer works'}
        message={isOffline ? getAuthErrorMessage('network') : getAuthErrorMessage('linkExpired')}
        note={
          isOffline
            ? undefined
            : 'Links work once, for one hour, and only on the phone that asked for them.'
        }
        actionLabel="Request a new link"
        onAction={() => router.replace('/forgot-password')}
        secondaryAction={{ label: 'Back to sign in', onPress: () => router.replace('/sign-in') }}
      />
    );
  }

  return (
    <AuthScreen
      topInset
      pebble={canSubmit ? 'proud' : 'encourage'}
      title="Choose a new password"
      subtitle="Use something you have not used here before."
      footer={<Button variant="ghost" label="Cancel" onPress={() => void cancel()} />}>
      {errorKind && <InlineMessage tone="danger" message={getAuthErrorMessage(errorKind)} />}
      <PasswordField
        purpose="new"
        label="New password"
        value={password}
        onChangeText={setPassword}
        errorText={passwordError}
        returnKeyType="next"
      />
      <PasswordField
        purpose="new"
        label="Confirm new password"
        value={confirmation}
        onChangeText={setConfirmation}
        errorText={confirmationError}
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <PasswordChecklist checks={passwordChecks(password, confirmation)} />
      <Button
        label="Reset password"
        size="lg"
        fullWidth
        disabled={!canSubmit}
        loading={updateMutation.isPending}
        onPress={submit}
      />
    </AuthScreen>
  );
}

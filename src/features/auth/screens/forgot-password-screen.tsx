import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button, InlineMessage, Text, TextField } from '@/components/ui';
import { useZodForm } from '@/lib/forms/use-zod-form';

import { requestPasswordReset } from '../auth.api';
import { classifyAuthError, getAuthErrorMessage } from '../auth-errors';
import { forgotPasswordSchema } from '../auth.schema';
import { AuthScreen } from '../components/auth-screen';

/** Matches the Auth email frequency limit, so the button never offers a request that fails. */
export const RESET_RESEND_COOLDOWN_SECONDS = 60;

export function ForgotPasswordScreen() {
  const form = useZodForm(forgotPasswordSchema, { email: '' });
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const isCoolingDown = secondsLeft > 0;
  useEffect(() => {
    if (!isCoolingDown) return;
    const timer = setInterval(() => setSecondsLeft((seconds) => seconds - 1), 1000);
    return () => clearInterval(timer);
  }, [isCoolingDown]);

  const requestMutation = useMutation({
    mutationFn: requestPasswordReset,
    onSuccess: (_data, variables) => {
      setSentTo(variables.email);
      setSecondsLeft(RESET_RESEND_COOLDOWN_SECONDS);
    },
  });
  const resendMutation = useMutation({
    mutationFn: requestPasswordReset,
    onSuccess: () => setSecondsLeft(RESET_RESEND_COOLDOWN_SECONDS),
  });
  const errorKind = requestMutation.error ? classifyAuthError(requestMutation.error) : null;
  const resendErrorKind = resendMutation.error ? classifyAuthError(resendMutation.error) : null;

  function submit() {
    const input = form.validate();
    if (!input || requestMutation.isPending) return;
    requestMutation.mutate(input);
  }

  if (sentTo !== null) {
    return (
      <AuthScreen
        pebble="idle"
        title="Check your inbox"
        subtitle={`If an account exists for ${sentTo}, we sent a link to choose a new password. Open it on this phone.`}
        footer={
          <Button
            variant="ghost"
            label="Back to sign in"
            onPress={() => router.replace('/sign-in')}
          />
        }>
        <InlineMessage tone="info" message="The link expires after one hour and works once." />
        {resendErrorKind && (
          <InlineMessage tone="danger" message={getAuthErrorMessage(resendErrorKind)} />
        )}
        <Text variant="bodySmall" color="textSecondary" align="center">
          Nothing arrived? Look in your spam folder, or ask again.
        </Text>
        <Button
          variant="tonal"
          label="Send it again"
          size="lg"
          fullWidth
          disabled={secondsLeft > 0}
          loading={resendMutation.isPending}
          onPress={() => resendMutation.mutate({ email: sentTo })}
        />
        {secondsLeft > 0 && (
          <Text variant="caption" color="textSecondary" align="center">
            {`You can ask again in ${secondsLeft} seconds.`}
          </Text>
        )}
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      pebble="thinking"
      title="Forgot your password?"
      subtitle="No worries. Enter your email and we'll send you a link to choose a new one."
      footer={
        <Button
          variant="ghost"
          label="Back to sign in"
          onPress={() => router.replace('/sign-in')}
        />
      }>
      {errorKind && <InlineMessage tone="danger" message={getAuthErrorMessage(errorKind)} />}
      <TextField
        label="Email"
        value={form.values.email}
        onChangeText={(value) => form.setValue('email', value)}
        errorText={form.errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={submit}
      />
      <Button
        label="Send me a link"
        size="lg"
        fullWidth
        loading={requestMutation.isPending}
        onPress={submit}
      />
    </AuthScreen>
  );
}

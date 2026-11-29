import { SplashScreen, Stack, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { LoadingState } from '@/components/ui';
import { typography, useTheme } from '@/design';
import { getAppRedirect } from '@/features/auth/access';
import { AccountError } from '@/features/auth/components/account-error';
import { useAccess } from '@/features/auth/use-access';
import { ReminderSync } from '@/features/notifications/reminder-sync';
import { GoalReachedHost } from '@/features/celebration/goal-reached-host';

import { rootHref } from './tab-routes';

/** Past this, a slow session restore (e.g. offline token refresh) shows a loader instead. */
const SPLASH_TIMEOUT_MS = 4000;

/**
 * While the session is restored (behind the splash screen) the auth screens are
 * the open branch, so no protected screen renders before access is known.
 */
export function RootNavigator() {
  const { colors } = useTheme();
  const access = useAccess();
  const isLoading = access === 'loading';
  // A cold load of a protected URL (a refresh on a goal, a deep link) stays mounted while
  // access resolves, so the router does not redirect it to Home. The loader hides it until
  // then. Auth screens are not covered: they are the open branch while loading.
  const isAuthRoute = (useSegments() as string[])[0] === '(auth)';
  const showLoader = isLoading && !isAuthRoute;
  const isCovered = showLoader || access === 'accountError';

  useEffect(() => {
    if (!isLoading) {
      SplashScreen.hide();
      return;
    }
    const timer = setTimeout(() => SplashScreen.hide(), SPLASH_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isLoading]);

  return (
    <>
      {/* Screens under a full-screen overlay stay out of reach of screen readers. */}
      <View
        style={styles.navigator}
        importantForAccessibility={isCovered ? 'no-hide-descendants' : 'auto'}
        aria-hidden={isCovered}>
        <Stack
          screenOptions={{
            headerShadowVisible: false,
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerTitleStyle: { fontFamily: typography.headline.fontFamily },
            contentStyle: { backgroundColor: colors.background },
          }}>
          <Stack.Protected
            guard={access === 'app' || access === 'loading'}
            redirectTo={getAppRedirect(access)}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="goal" options={{ headerShown: false }} />
            <Stack.Screen name="missions" options={{ title: "Today's missions" }} />
            <Stack.Screen name="progress" options={{ title: 'Progress' }} />
            <Stack.Screen name="account-data" options={{ title: 'Your data' }} />
          </Stack.Protected>
          <Stack.Protected guard={access === 'onboarding'} redirectTo={rootHref}>
            <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          </Stack.Protected>
          <Stack.Protected
            guard={access === 'signedOut' || access === 'loading' || access === 'accountError'}
            redirectTo={rootHref}>
            <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          </Stack.Protected>
          {/* Email links land here whatever the session state. */}
          <Stack.Screen
            name="reset-password"
            options={{ headerShown: false, gestureEnabled: false }}
          />
          <Stack.Screen name="verify-email" options={{ headerShown: false }} />
          <Stack.Screen name="+not-found" options={{ title: 'Not found' }} />
        </Stack>
      </View>
      {access === 'app' && <GoalReachedHost />}
      {access === 'app' && <ReminderSync />}
      {showLoader && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
          <LoadingState label="Restoring your session" />
        </View>
      )}
      {access === 'accountError' && <AccountError />}
    </>
  );
}

const styles = StyleSheet.create({
  navigator: {
    flex: 1,
  },
});

import {
  DefaultTheme,
  type ErrorBoundaryProps,
  Stack,
  ThemeProvider,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { LoadingView } from '@/components/loading-view';
import { GlobalErrorScreen } from '@/components/global-error-screen';
import { FeedbackProvider } from '@/components/feedback-provider';
import { appScreenOrientation } from '@/config/orientation';
import { AuthProvider, useAuth } from '@/features/auth/auth-context';
import { FamilyPlusPreviewLifecycle } from '@/features/billing/use-family-plus-preview';
import { isFamilyPlusAvailable } from '@/features/billing/family-plus-environment';
import { canUseBillingTestAccount } from '@/features/billing/billing-test-account';
import { AppReleaseBlockScreen } from '@/features/app-release/app-release-block-screen';
import { useAppReleaseGate } from '@/features/app-release/use-app-release-gate';
import { AuthDeepLinkCoordinator } from '@/features/auth/auth-deep-link-coordinator';
import { FamilyContextCoordinator } from '@/features/family/family-context-coordinator';
import { CareTaskNotificationCoordinator } from '@/features/reminders/care-task-notification-coordinator';
import { FamilyPushCoordinator } from '@/features/reminders/family-push-coordinator';
import i18n from '@/i18n';
import { AppQueryClientProvider } from '@/lib/query-client';
import { NetworkStatusProvider } from '@/lib/network-status';
import { lightColors } from '@/theme';

void SplashScreen.preventAutoHideAsync();

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: lightColors.background,
    border: lightColors.border,
    card: lightColors.surface,
    notification: lightColors.primary,
    primary: lightColors.primary,
    text: lightColors.textPrimary,
  },
};

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={navigationTheme}>
        <AppQueryClientProvider>
          <NetworkStatusProvider>
            <FeedbackProvider>
              <AuthProvider>
                <FamilyPlusPreviewLifecycle />
                <RootNavigator />
              </AuthProvider>
            </FeedbackProvider>
          </NetworkStatusProvider>
        </AppQueryClientProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <GlobalErrorScreen error={error} retry={retry} />;
}

function RootNavigator() {
  const appRelease = useAppReleaseGate();
  const {
    hasPasswordRecoveryError,
    isPasswordRecovery,
    isProfileSetupPending,
    isProcessingAuthCallback,
    isRestoring,
    session,
  } = useAuth();

  useEffect(() => {
    if (!isRestoring && appRelease.status !== 'checking') {
      void SplashScreen.hideAsync();
    }
  }, [isRestoring, appRelease.status]);

  if (isRestoring || appRelease.status === 'checking') {
    return <LoadingView label={i18n.t('auth.restoringSession')} />;
  }

  if (appRelease.status === 'upgrade' || appRelease.status === 'maintenance') {
    return (
      <AppReleaseBlockScreen
        mode={appRelease.status}
        message={appRelease.message}
        recheck={appRelease.recheck}
      />
    );
  }

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          orientation: appScreenOrientation,
        }}
      >
        <Stack.Protected
          guard={Boolean(
            hasPasswordRecoveryError ||
            isPasswordRecovery ||
            isProcessingAuthCallback,
          )}
        >
          <Stack.Screen
            name="reset-password"
            options={{ gestureEnabled: false }}
          />
        </Stack.Protected>
        <Stack.Protected
          guard={Boolean(
            session &&
            !isPasswordRecovery &&
            !isProcessingAuthCallback &&
            isProfileSetupPending,
          )}
        >
          <Stack.Screen
            name="profile-setup"
            options={{ gestureEnabled: false }}
          />
        </Stack.Protected>
        <Stack.Protected
          guard={Boolean(
            session &&
            !isPasswordRecovery &&
            !isProcessingAuthCallback &&
            !isProfileSetupPending,
          )}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="create"
            options={{
              presentation: 'transparentModal',
              animation: 'fade',
              contentStyle: { backgroundColor: 'transparent' },
            }}
          />
          <Stack.Screen name="edit-profile" />
          <Stack.Screen name="account-security" />
          <Stack.Screen name="about" />
          <Stack.Screen name="privacy-policy" />
          <Stack.Screen name="terms-of-service" />
          <Stack.Screen name="join-family" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="reminders" />
          <Stack.Screen name="pets" />
          <Stack.Screen name="families" />
          <Stack.Screen name="posts" />
          <Stack.Screen name="care" />
          <Stack.Screen name="schedule" />
        </Stack.Protected>
        <Stack.Protected
          guard={Boolean(
            __DEV__ &&
            session &&
            !isPasswordRecovery &&
            !isProcessingAuthCallback &&
            !isProfileSetupPending,
          )}
        >
          <Stack.Screen name="chat-preview" />
          <Stack.Screen name="family-plus-sandbox" />
        </Stack.Protected>
        <Stack.Protected
          guard={Boolean(
            isFamilyPlusAvailable() &&
            session &&
            !isProcessingAuthCallback &&
            !isPasswordRecovery &&
            !isProfileSetupPending,
          )}
        >
          <Stack.Screen name="family-plus" />
        </Stack.Protected>
        <Stack.Protected
          guard={Boolean(
            !session &&
            !hasPasswordRecoveryError &&
            !isPasswordRecovery &&
            !isProcessingAuthCallback,
          )}
        >
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected
          guard={Boolean(
            canUseBillingTestAccount() &&
            !session &&
            !hasPasswordRecoveryError &&
            !isPasswordRecovery &&
            !isProcessingAuthCallback,
          )}
        >
          <Stack.Screen name="billing-test-account" />
        </Stack.Protected>
      </Stack>
      <AuthDeepLinkCoordinator />
      <FamilyContextCoordinator />
      <CareTaskNotificationCoordinator />
      <FamilyPushCoordinator />
      <StatusBar style="dark" />
    </>
  );
}

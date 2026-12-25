import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { homeColors as colors } from '@/theme/home-and-tabs';
import { AppText } from '@/components/app-text';
import { requireSupabase } from '@/lib/supabase/client';

import { getAuthErrorMessage } from './auth-errors';
import {
  createPasswordResetSchema,
  type PasswordResetValues,
} from './auth-schemas';
import { useAuth } from './auth-context';
import { AuthField } from './components/auth-field';
import {
  AuthBackAction,
  AuthFields,
  AuthScreen,
  AuthSubmit,
} from './components/auth-screen';
import { FormMessage } from './components/form-message';

export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const confirmRef = useRef<TextInput>(null);
  const {
    completePasswordRecovery,
    isPasswordRecovery,
    isProcessingAuthCallback,
    session,
    signOut,
  } = useAuth();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const schema = useMemo(() => createPasswordResetSchema(t), [t]);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<PasswordResetValues>({
    defaultValues: { confirmPassword: '', password: '' },
    resolver: zodResolver(schema),
  });
  const linkReady = Boolean(
    isPasswordRecovery && session && !isProcessingAuthCallback,
  );

  const leaveRecovery = async () => {
    if (isPasswordRecovery) {
      await signOut().catch(() => undefined);
      router.replace('/sign-in');
    } else if (session) {
      router.replace('/');
    } else {
      completePasswordRecovery();
      router.replace('/sign-in');
    }
  };

  const onSubmit = handleSubmit(async ({ password }) => {
    if (!linkReady) {
      setSubmitError(t('auth.resetPassword.invalidLink'));
      return;
    }

    setSubmitError(null);
    try {
      const { error } = await requireSupabase().auth.updateUser({ password });
      if (error) {
        throw error;
      }

      await signOut();
      router.replace({
        pathname: '/sign-in',
        params: { passwordReset: 'success' },
      });
    } catch (error) {
      setSubmitError(getAuthErrorMessage(error, t));
    }
  });

  const backLabel =
    session && !isPasswordRecovery
      ? t('common.back')
      : t('auth.checkEmail.backToSignIn');
  const invalid = !isProcessingAuthCallback && !linkReady;
  return (
    <AuthScreen
      account="recovery"
      footer={
        invalid ? undefined : (
          <AuthBackAction
            label={backLabel}
            onPress={() => void leaveRecovery()}
          />
        )
      }
      subtitle={linkReady ? t('auth.resetPassword.subtitle') : ''}
      title={t('auth.resetPassword.title')}
    >
      {isProcessingAuthCallback ? (
        <View style={styles.preparing}>
          <ActivityIndicator color={colors.controlText} />
          <AppText
            accessibilityLiveRegion="polite"
            variant="subheadline"
            style={styles.progressText}
          >
            {t('auth.resetPassword.preparing')}
          </AppText>
        </View>
      ) : invalid ? (
        <FormMessage account message={t('auth.resetPassword.invalidLink')} />
      ) : null}
      {linkReady && submitError ? (
        <FormMessage account message={submitError} />
      ) : null}
      {linkReady ? (
        <>
          <AuthFields>
            <Controller
              control={control}
              name="password"
              render={({ field, fieldState }) => (
                <AuthField
                  grouped
                  ref={field.ref}
                  autoComplete="new-password"
                  error={fieldState.error?.message}
                  label={t('auth.fields.password')}
                  onBlur={field.onBlur}
                  onChangeText={field.onChange}
                  onSubmitEditing={() => confirmRef.current?.focus()}
                  placeholder={t('auth.fields.passwordCreatePlaceholder')}
                  returnKeyType="next"
                  secureTextEntry
                  secureToggleLabel={t('auth.fields.togglePassword')}
                  textContentType="newPassword"
                  value={field.value}
                />
              )}
            />
            <Controller
              control={control}
              name="confirmPassword"
              render={({ field, fieldState }) => (
                <AuthField
                  grouped
                  autoComplete="new-password"
                  error={fieldState.error?.message}
                  label={t('auth.fields.confirmPassword')}
                  onBlur={field.onBlur}
                  onChangeText={field.onChange}
                  onSubmitEditing={() => void onSubmit()}
                  ref={confirmRef}
                  returnKeyType="done"
                  secureTextEntry
                  secureToggleLabel={t('auth.fields.togglePassword')}
                  textContentType="newPassword"
                  value={field.value}
                />
              )}
            />
          </AuthFields>
          <AuthSubmit
            label={t('auth.resetPassword.submit')}
            loading={isSubmitting}
            onPress={() => void onSubmit()}
          />
        </>
      ) : null}
      {invalid ? (
        <AuthSubmit label={backLabel} onPress={() => void leaveRecovery()} />
      ) : null}
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  preparing: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  progressText: { flexShrink: 1, color: colors.secondaryText },
});

import { zodResolver } from '@hookform/resolvers/zod';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert, TextInput } from 'react-native';
import { useTranslation } from 'react-i18next';

import { requireSupabase } from '@/lib/supabase/client';

import { getAuthErrorMessage } from './auth-errors';
import { createSignInSchema, type SignInValues } from './auth-schemas';
import { useAuth } from './auth-context';
import { AuthField } from './components/auth-field';
import {
  AuthScreen,
  AuthFields,
  AuthLink,
  AuthSubmit,
} from './components/auth-screen';
import { FormMessage } from './components/form-message';
import { canUseBillingTestAccount } from '@/features/billing/billing-test-account';

const reviewEntryTapCount = 7;
const reviewEntryTapWindowMs = 5000;

export default function SignInScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { passwordReset } = useLocalSearchParams<{ passwordReset?: string }>();
  const { isConfigured } = useAuth();
  const passwordRef = useRef<TextInput>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const reviewEntry = useRef({
    active: false,
    count: 0,
    startedAt: 0,
    promptOpen: false,
    generation: 0,
  });
  const schema = useMemo(() => createSignInSchema(t), [t]);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<SignInValues>({
    defaultValues: { email: '', password: '' },
    resolver: zodResolver(schema),
  });

  useFocusEffect(
    useCallback(() => {
      const entry = reviewEntry.current;
      entry.active = true;
      entry.count = 0;
      entry.promptOpen = false;
      entry.generation++;
      return () => {
        entry.active = false;
        entry.count = 0;
        entry.promptOpen = false;
        entry.generation++;
      };
    }, []),
  );

  const onBrandPress = () => {
    const entry = reviewEntry.current;
    if (
      !entry.active ||
      entry.promptOpen ||
      isSubmitting ||
      !canUseBillingTestAccount()
    )
      return;
    const now = Date.now();
    if (
      !entry.count ||
      now < entry.startedAt ||
      now - entry.startedAt > reviewEntryTapWindowMs
    ) {
      entry.count = 0;
      entry.startedAt = now;
    }
    if (++entry.count < reviewEntryTapCount) return;
    entry.count = 0;
    entry.promptOpen = true;
    const generation = entry.generation;
    const dismiss = () => {
      if (entry.generation === generation) entry.promptOpen = false;
    };
    // Discovery only: the existing isolated Auth and server admission still apply.
    Alert.alert(
      t('billingTestAccount.title'),
      t('billingTestAccount.body'),
      [
        { text: t('common.cancel'), style: 'cancel', onPress: dismiss },
        {
          text: t('common.continue'),
          onPress: () => {
            const allowed =
              entry.active &&
              entry.promptOpen &&
              entry.generation === generation &&
              canUseBillingTestAccount();
            dismiss();
            if (allowed) router.push('/billing-test-account');
          },
        },
      ],
      { cancelable: true, onDismiss: dismiss },
    );
  };

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);

    try {
      const { error } = await requireSupabase().auth.signInWithPassword({
        email: values.email.trim().toLowerCase(),
        password: values.password,
      });

      if (error) {
        throw error;
      }
    } catch (error) {
      setSubmitError(getAuthErrorMessage(error, t));
    }
  });

  return (
    <AuthScreen
      account="signIn"
      onBrandPress={onBrandPress}
      footer={
        <AuthLink
          prompt={t('auth.signIn.noAccount')}
          href="/sign-up"
          label={t('auth.signIn.createAccount')}
        />
      }
      subtitle={t('auth.tagline')}
      title={t('auth.signIn.title')}
    >
      {!isConfigured ? (
        <FormMessage account message={t('auth.errors.configuration')} />
      ) : null}
      {submitError ? <FormMessage account message={submitError} /> : null}
      {passwordReset === 'success' ? (
        <FormMessage
          account
          message={t('auth.resetPassword.successBody')}
          tone="success"
        />
      ) : null}

      <AuthFields>
        <Controller
          control={control}
          name="email"
          render={({ field, fieldState }) => (
            <AuthField
              grouped
              autoComplete="email"
              error={fieldState.error?.message}
              keyboardType="email-address"
              label={t('auth.fields.email')}
              ref={field.ref}
              onBlur={field.onBlur}
              onChangeText={field.onChange}
              onSubmitEditing={() => passwordRef.current?.focus()}
              placeholder={t('auth.fields.emailPlaceholder')}
              returnKeyType="next"
              textContentType="emailAddress"
              value={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field, fieldState }) => (
            <AuthField
              grouped
              autoComplete="current-password"
              error={fieldState.error?.message}
              label={t('auth.fields.password')}
              onBlur={field.onBlur}
              onChangeText={field.onChange}
              onSubmitEditing={() => void onSubmit()}
              placeholder={t('auth.fields.passwordPlaceholder')}
              ref={passwordRef}
              returnKeyType="done"
              secureTextEntry
              secureToggleLabel={t('auth.fields.togglePassword')}
              textContentType="password"
              value={field.value}
            />
          )}
        />
      </AuthFields>
      <AuthLink
        href="/forgot-password"
        label={t('auth.signIn.forgotPassword')}
      />
      <AuthSubmit
        disabled={!isConfigured}
        label={t('auth.signIn.submit')}
        loading={isSubmitting}
        onPress={() => void onSubmit()}
      />
    </AuthScreen>
  );
}

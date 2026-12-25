import { Link } from 'expo-router';
import { AppButton } from '@/components/app-button';
import { homeColors as colors } from '@/theme/home-and-tabs';
import { contentStyles } from '@/components/content-container';
import type { ComponentProps, PropsWithChildren, ReactNode } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { lightColors, layout, spacing } from '@/theme';

type AuthScreenProps = PropsWithChildren<{
  account?: 'signIn' | 'signUp' | 'recovery' | 'profileSetup' | 'family';
  subtitle?: string;
  title: string;
  footer?: ReactNode;
  onBrandPress?: () => void;
}>;

export function AuthScreen({
  account,
  children,
  footer,
  onBrandPress,
  subtitle,
  title,
}: AuthScreenProps) {
  const brand = account ? (
    <View style={styles.lockup}>
      <Image
        accessible={false}
        source={require('@/assets/branding/homeypaw-mark-transparent.png')}
        resizeMode="contain"
        style={styles.mark}
      />
      <AppText style={styles.wordmark}>HomeyPaw</AppText>
    </View>
  ) : (
    <AppText tone="brand" variant="headline">
      HomeyPaw
    </AppText>
  );
  return (
    <SafeAreaView style={[styles.safeArea, account && styles.canvas]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            account && styles.accountContent,
          ]}
          keyboardDismissMode={
            Platform.OS === 'ios' ? 'interactive' : 'on-drag'
          }
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.brand, account && styles.intro]}>
            {onBrandPress ? (
              <Pressable
                accessibilityLabel="HomeyPaw"
                accessibilityRole="button"
                hitSlop={12}
                onPress={onBrandPress}
                style={!account && styles.brandAction}
              >
                {brand}
              </Pressable>
            ) : (
              brand
            )}
            <AppText
              accessibilityRole="header"
              variant="largeTitle"
              style={account && styles.heading}
            >
              {title}
            </AppText>
            {subtitle ? (
              <AppText
                style={[styles.subtitle, account && styles.tagline]}
                tone="secondary"
              >
                {subtitle}
              </AppText>
            ) : null}
          </View>

          <View style={account ? styles.accountForm : styles.form}>
            {children}
          </View>
          {footer ? (
            <View style={account ? styles.accountFooter : styles.footer}>
              {footer}
            </View>
          ) : null}
          {account === 'signIn' || account === 'recovery' ? (
            <View style={styles.loginBalance} />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function AuthFields({ children }: PropsWithChildren) {
  return <View style={styles.fields}>{children}</View>;
}

export function AuthSubmit(
  props: Pick<
    ComponentProps<typeof AppButton>,
    'disabled' | 'label' | 'loading' | 'onPress'
  >,
) {
  return <AppButton {...props} style={styles.submit} />;
}

export function AuthSecondaryAction({
  disabled = false,
  label,
  onPress,
}: {
  disabled?: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.link,
        (disabled || pressed) && styles.pressed,
      ]}
    >
      <AppText variant="subheadline" style={styles.linkLabel}>
        {label}
      </AppText>
    </Pressable>
  );
}

export { AuthSecondaryAction as AuthBackAction };

export function AuthLink({
  href,
  prompt,
  label,
}: {
  href: '/sign-up' | '/sign-in' | '/forgot-password';
  prompt?: string;
  label: string;
}) {
  return (
    <View style={prompt ? styles.switchRow : styles.forgot}>
      {prompt ? (
        <AppText variant="subheadline" style={styles.prompt}>
          {prompt}
        </AppText>
      ) : null}
      <Link href={href} asChild>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={label}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
        >
          <AppText
            variant="subheadline"
            style={prompt ? styles.linkLabel : styles.recoverLabel}
          >
            {label}
          </AppText>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: colors.background },
  accountContent: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 24 },
  // Short forms yield their extra bottom space to the keyboard.
  loginBalance: { flexBasis: 0, flexGrow: 0.32, maxHeight: 70 },
  intro: { alignItems: 'center', gap: 6 },
  lockup: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginBottom: 10,
  },
  mark: { width: 48, height: 48 },
  wordmark: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    letterSpacing: -0.7,
    color: colors.text,
    flexShrink: 1,
  },
  heading: {
    color: colors.text,
    textAlign: 'center',
    fontSize: 28,
    lineHeight: 36,
  },
  tagline: {
    textAlign: 'center',
    color: colors.secondaryText,
    fontSize: 15,
    lineHeight: 22,
  },
  accountForm: { marginTop: 26, gap: 14 },
  fields: { gap: 12 },
  submit: {
    backgroundColor: colors.controlText,
    minHeight: 52,
    paddingVertical: 12,
    marginTop: 4,
  },
  accountFooter: { marginTop: 16 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    columnGap: 6,
  },
  prompt: { color: colors.secondaryText, textAlign: 'center' },
  forgot: { alignSelf: 'flex-end', marginTop: -10, marginBottom: -10 },
  link: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  linkLabel: { fontWeight: '600', color: lightColors.primaryPressed },
  recoverLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.controlSecondaryText,
  },
  pressed: { opacity: 0.6 },
  safeArea: {
    flex: 1,
    backgroundColor: lightColors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    ...contentStyles.auth,
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: layout.screenPadding,
    paddingBottom: spacing.huge,
    paddingTop: spacing.xxxl,
  },
  brand: {
    gap: spacing.sm,
  },
  brandAction: {
    alignSelf: 'flex-start',
  },
  subtitle: {
    maxWidth: 360,
  },
  form: {
    gap: spacing.lg,
    marginTop: spacing.huge,
  },
  footer: {
    alignItems: 'center',
    marginTop: spacing.xxl,
  },
});

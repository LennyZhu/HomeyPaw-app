import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Controller, type Control } from 'react-hook-form';
import {
  ActivityIndicator,
  Keyboard,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import type { SupportedLanguage } from '@/i18n';
import { homeColors } from '@/theme/home-and-tabs';

type EditorProps = {
  control: Control<{ displayName: string; locale: SupportedLanguage }>;
  onBack: () => void;
  saveLabel: string;
  onSubmit: () => Promise<void>;
  isLoading: boolean;
  onRetry: (() => void) | undefined;
  isSubmitting: boolean;
  submitError: string | null;
  avatar: ReactNode;
  chooseAvatar: () => Promise<void>;
  removeAvatar: (() => void) | undefined;
  picking: boolean;
  avatarLoading: boolean;
  avatarError: string | null;
  onRetryAvatar: (() => void) | undefined;
  permissionDenied: boolean;
};

export function ProfileEditor(props: EditorProps) {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const [avatarAttempt, setAvatarAttempt] = useState(0);
  const busy = props.isSubmitting || props.picking;
  const ready = !props.isLoading && !props.onRetry;
  const photoLabel = props.removeAvatar
    ? t('profile.edit.changePhoto')
    : t('profileSetup.addPhoto');
  const choose = () => {
    Keyboard.dismiss();
    void props.chooseAvatar();
  };
  return (
    <Screen style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.leading}>
          <IconButton
            accessibilityLabel={t('common.back')}
            icon="chevron-back"
            color={homeColors.text}
            size={26}
            style={styles.back}
            onPress={() => {
              if (!busy) props.onBack();
            }}
          />
        </View>
        <AppText accessibilityRole="header" style={styles.title}>
          {t('profile.edit.title')}
        </AppText>
        <View style={styles.trailing}>
          {ready ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={props.saveLabel}
              accessibilityState={{ disabled: busy, busy: props.isSubmitting }}
              disabled={busy}
              onPress={() => {
                Keyboard.dismiss();
                void props.onSubmit();
              }}
              style={({ pressed }) => [
                styles.save,
                (busy || pressed) && styles.dim,
              ]}
            >
              {props.isSubmitting ? (
                <ActivityIndicator color={homeColors.surface} />
              ) : (
                <AppText style={styles.saveText}>{props.saveLabel}</AppText>
              )}
            </Pressable>
          ) : null}
        </View>
      </View>
      {props.submitError ? (
        <AppText accessibilityRole="alert" style={styles.error}>
          {props.submitError}
        </AppText>
      ) : null}
      <ScrollView
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: bottom + 24 }]}
      >
        {!ready ? (
          <View style={styles.status}>
            {props.isLoading ? (
              <ActivityIndicator color={homeColors.secondaryText} />
            ) : null}
            <AppText accessibilityLiveRegion="polite" style={styles.subtitle}>
              {props.isLoading ? t('profile.loading') : t('profile.loadError')}
            </AppText>
            {!props.isLoading && props.onRetry ? (
              <Action label={t('common.retry')} onPress={props.onRetry} />
            ) : null}
          </View>
        ) : (
          <>
            <View style={styles.avatarArea}>
              <Pressable
                key={avatarAttempt}
                accessibilityRole="button"
                accessibilityLabel={photoLabel}
                disabled={busy}
                onPress={choose}
                style={({ pressed }) => pressed && styles.dim}
              >
                {props.avatar}
              </Pressable>
              <View style={styles.actions}>
                <Action
                  label={photoLabel}
                  onPress={choose}
                  disabled={busy}
                  loading={props.picking}
                />
                {props.removeAvatar ? (
                  <Action
                    label={t('profile.edit.removePhoto')}
                    onPress={props.removeAvatar}
                    disabled={busy}
                    secondary
                  />
                ) : null}
              </View>
              {props.avatarLoading ? (
                <AppText style={styles.subtitle}>
                  {t('profile.edit.avatarLoading')}
                </AppText>
              ) : null}
              {props.avatarError ? (
                <AppText accessibilityRole="alert" style={styles.error}>
                  {props.avatarError}
                </AppText>
              ) : null}
              {props.permissionDenied ? (
                <Action
                  label={t('profile.edit.openSettings')}
                  disabled={busy}
                  onPress={() => void Linking.openSettings()}
                />
              ) : props.onRetryAvatar ? (
                <Action
                  label={t('common.retry')}
                  disabled={busy}
                  onPress={() => {
                    // Reset the image's failed-source fallback even if the signed URL is unchanged.
                    setAvatarAttempt((value) => value + 1);
                    props.onRetryAvatar?.();
                  }}
                />
              ) : null}
            </View>
            <Controller
              control={props.control}
              name="displayName"
              render={({ field, fieldState }) => (
                <View style={styles.section}>
                  <AppText style={styles.label}>
                    {t('auth.fields.displayName')}
                  </AppText>
                  <View style={styles.group}>
                    <TextInput
                      ref={field.ref}
                      accessibilityLabel={t('auth.fields.displayName')}
                      autoCapitalize="words"
                      value={field.value}
                      onBlur={field.onBlur}
                      onChangeText={field.onChange}
                      placeholder={t('auth.fields.displayNamePlaceholder')}
                      placeholderTextColor={homeColors.secondaryText}
                      returnKeyType="done"
                      editable={!props.isSubmitting}
                      selectionColor={homeColors.controlText}
                      style={styles.input}
                    />
                  </View>
                  {fieldState.error ? (
                    <AppText accessibilityRole="alert" style={styles.error}>
                      {fieldState.error.message}
                    </AppText>
                  ) : null}
                </View>
              )}
            />
            <Controller
              control={props.control}
              name="locale"
              render={({ field }) => (
                <View style={styles.section}>
                  <AppText style={styles.label}>
                    {t('profile.language')}
                  </AppText>
                  <View
                    accessibilityRole="radiogroup"
                    accessibilityLabel={t('profile.language')}
                    style={styles.group}
                  >
                    {(['zh-HK', 'en'] as const).map((locale, index) => {
                      const checked = field.value === locale;
                      return (
                        <Pressable
                          key={locale}
                          accessibilityRole="radio"
                          accessibilityState={{
                            checked,
                            disabled: props.isSubmitting,
                          }}
                          disabled={props.isSubmitting}
                          onPress={() => {
                            Keyboard.dismiss();
                            field.onChange(locale);
                          }}
                          style={({ pressed }) => [
                            styles.option,
                            index > 0 && styles.divider,
                            pressed && styles.dim,
                          ]}
                        >
                          <AppText style={styles.language}>
                            {locale === 'zh-HK'
                              ? t('profile.zhHK')
                              : t('profile.english')}
                          </AppText>
                          {checked ? (
                            <Ionicons
                              accessible={false}
                              name="checkmark"
                              size={22}
                              color={homeColors.text}
                            />
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}
            />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

function Action({
  label,
  onPress,
  disabled = false,
  loading = false,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: loading, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.link,
        (pressed || disabled) && styles.dim,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={homeColors.controlText} />
      ) : (
        <AppText style={secondary ? styles.subtitle : styles.linkText}>
          {label}
        </AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  content: { paddingHorizontal: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  leading: { width: '24%', alignItems: 'flex-start' },
  trailing: { width: '24%', alignItems: 'flex-end' },
  back: { backgroundColor: 'transparent', marginLeft: -4 },
  title: {
    flex: 1,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: homeColors.text,
    textAlign: 'center',
  },
  save: {
    minHeight: 44,
    minWidth: 64,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: homeColors.controlText,
  },
  saveText: {
    fontSize: 15,
    lineHeight: 20,
    color: homeColors.surface,
    fontWeight: '600',
    textAlign: 'center',
  },

  dim: { opacity: 0.55 },
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, gap: 20 },
  status: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  avatarArea: { alignItems: 'center', gap: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  link: {
    paddingHorizontal: 12,
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
  },
  linkText: {
    fontSize: 14,
    fontWeight: '600',
    color: homeColors.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: homeColors.secondaryText,
    textAlign: 'center',
  },
  section: { gap: 7 },
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: homeColors.secondaryText,
    marginLeft: 16,
  },
  group: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  input: {
    minHeight: 54,
    fontSize: 16,
    color: homeColors.text,
    paddingHorizontal: 0,
    paddingVertical: 12,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    paddingVertical: 12,
    gap: 12,
  },
  language: { flex: 1, fontSize: 16, lineHeight: 22, color: homeColors.text },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeColors.border,
  },
  error: {
    color: homeColors.danger,
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
});

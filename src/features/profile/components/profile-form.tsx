import Ionicons from '@expo/vector-icons/Ionicons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import {
  AuthSubmit,
  AuthSecondaryAction,
} from '@/features/auth/components/auth-screen';
import { useAuth } from '@/features/auth/auth-context';
import { AuthField } from '@/features/auth/components/auth-field';
import { FormMessage } from '@/features/auth/components/form-message';
import {
  hasAvatarImagePermission,
  pickAndPrepareAvatarImage,
  type PreparedAvatarImage,
} from '@/features/media/avatar-image';
import {
  getLanguagePreference,
  saveLanguagePreference,
  resolveLanguage,
} from '@/i18n';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';
import type { ProfileUpdate } from '@/types/database';

import {
  removeProfileAvatar,
  profileAvatarKeys,
  profileAvatarBucket,
  uploadProfileAvatar,
  useProfileAvatarUrl,
} from '../profile-avatar';
import { useProfile } from '../use-profile';
import { ProfileAvatarSection, ProfileEditor } from './profile-editor';

type AvatarIssue = 'load' | 'permission' | 'prepare';

type ProfileFormProps = {
  onBack?: () => void;
  emptyAvatarActionLabel?: string;
  nicknameLabel?: string;
  onSaved: () => Promise<void> | void;
  onSecondaryAction?: () => void;
  primaryLabel: string;
  secondaryLabel?: string;
};

export function ProfileForm({
  onBack,
  emptyAvatarActionLabel,
  nicknameLabel,
  onSaved,
  onSecondaryAction,
  primaryLabel,
  secondaryLabel,
}: ProfileFormProps) {
  const { i18n, t } = useTranslation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { error, isLoading, profile, refetch, updateProfile } = useProfile();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [avatarIssue, setAvatarIssue] = useState<AvatarIssue | null>(null);
  const [selectedAvatar, setSelectedAvatar] =
    useState<PreparedAvatarImage | null>(null);
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [isPickingAvatar, setIsPickingAvatar] = useState(false);
  const avatarQuery = useProfileAvatarUrl(profile?.avatar_url ?? null);
  const schema = useMemo(
    () =>
      z.object({
        displayName: z
          .string()
          .trim()
          .min(1, t('auth.validation.displayNameRequired'))
          .max(80, t('auth.validation.displayNameTooLong')),
        locale: z.enum(['system', 'zh-HK', 'en']),
      }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<Values>({
    defaultValues: { displayName: '', locale: 'system' },
    resolver: zodResolver(schema),
  });
  const displayName = useWatch({ control, name: 'displayName' });
  const avatarName = displayName || profile?.display_name || '';

  useEffect(() => {
    if (profile) {
      reset({
        displayName: profile.display_name,
        locale: getLanguagePreference(profile.id) ?? profile.locale,
      });
    }
  }, [profile, reset]);

  useEffect(() => {
    let mounted = true;
    const refreshPermission = async () => {
      try {
        if (mounted && (await hasAvatarImagePermission())) {
          setAvatarIssue((current) =>
            current === 'permission' ? null : current,
          );
        }
      } catch {
        // The explicit picker action can retry without blocking the form.
      }
    };
    void refreshPermission();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPermission();
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  const avatarError = avatarIssue
    ? t(
        avatarIssue === 'permission'
          ? 'profile.edit.avatarPermissionDenied'
          : avatarIssue === 'prepare'
            ? 'profile.edit.avatarPrepareError'
            : 'profile.edit.avatarLoadError',
      )
    : null;

  const chooseAvatar = async () => {
    setAvatarIssue(null);
    setIsPickingAvatar(true);
    try {
      const avatar = await pickAndPrepareAvatarImage();
      if (avatar) {
        setSelectedAvatar(avatar);
        setAvatarRemoved(false);
      }
    } catch (pickerError) {
      setAvatarIssue(
        pickerError instanceof Error &&
          pickerError.message === 'PHOTO_PERMISSION_DENIED'
          ? 'permission'
          : 'prepare',
      );
    } finally {
      setIsPickingAvatar(false);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    let uploadedPath: string | null = null;
    let profileUpdated = false;

    try {
      if (!user || !profile) throw new Error('PROFILE_NOT_READY');
      const locale = resolveLanguage(values.locale);
      if (selectedAvatar) {
        uploadedPath = await uploadProfileAvatar({
          avatar: selectedAvatar,
          userId: user.id,
        });
      }

      const updates: ProfileUpdate = {};
      const nextDisplayName = values.displayName.trim();
      if (nextDisplayName !== profile.display_name) {
        updates.display_name = nextDisplayName;
      }
      if (locale !== profile.locale) {
        updates.locale = locale;
      }
      if (selectedAvatar) {
        updates.avatar_url = uploadedPath;
      } else if (avatarRemoved && profile.avatar_url) {
        updates.avatar_url = null;
      }

      if (Object.keys(updates).length > 0) {
        await updateProfile(updates);
      }
      profileUpdated = true;

      saveLanguagePreference(user.id, values.locale);
      await i18n.changeLanguage(locale);
      await onSaved();
    } catch {
      if (uploadedPath && !profileUpdated) {
        queryClient.removeQueries({
          exact: true,
          queryKey: profileAvatarKeys.signed(user?.id, uploadedPath),
        });
        await removeProfileAvatar(uploadedPath).catch(() => undefined);
      }
      setSubmitError(t('profile.edit.saveError'));
    }
  });

  const avatar = (
    <Avatar
      accessibilityLabel={
        avatarName
          ? t('profile.avatarWithName', { name: avatarName })
          : t('profile.avatar')
      }
      name={avatarName}
      onError={() => setAvatarIssue('load')}
      size={onBack ? 104 : 92}
      fallbackColors={journalAvatarColors}
      source={
        selectedAvatar
          ? { uri: selectedAvatar.uri }
          : !avatarRemoved && avatarQuery.data && profile?.avatar_url
            ? createStorageImageSource(
                profileAvatarBucket,
                profile.avatar_url,
                avatarQuery.data,
              )
            : undefined
      }
    />
  );
  const removeAvatar = () => {
    setSelectedAvatar(null);
    setAvatarRemoved(true);
    setAvatarIssue(null);
  };

  const remote = !selectedAvatar && !avatarRemoved;
  const avatarSection = (
    <ProfileAvatarSection
      emptyLabel={emptyAvatarActionLabel}
      isSubmitting={isSubmitting}
      avatar={avatar}
      chooseAvatar={chooseAvatar}
      removeAvatar={
        selectedAvatar || (remote && profile?.avatar_url)
          ? removeAvatar
          : undefined
      }
      picking={isPickingAvatar}
      avatarLoading={remote && avatarQuery.isLoading}
      avatarError={
        avatarError ??
        (remote && avatarQuery.isError
          ? t('profile.edit.avatarLoadError')
          : null)
      }
      onRetryAvatar={
        remote && (avatarIssue === 'load' || avatarQuery.isError)
          ? () => {
              setAvatarIssue(null);
              void avatarQuery.refetch();
            }
          : undefined
      }
      permissionDenied={avatarIssue === 'permission'}
    />
  );
  const languageSection = (
    <Controller
      control={control}
      name="locale"
      render={({ field }) => (
        <View style={styles.section}>
          <AppText style={styles.label}>{t('profile.language')}</AppText>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('profile.language')}
            style={styles.group}
          >
            {(['system', 'zh-HK', 'en'] as const).map((locale, index) => {
              const checked = field.value === locale;
              return (
                <Pressable
                  key={locale}
                  accessibilityRole="radio"
                  accessibilityState={{
                    checked,
                    disabled: isSubmitting,
                  }}
                  disabled={isSubmitting}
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
                    {locale === 'system'
                      ? t('profile.followSystem')
                      : locale === 'zh-HK'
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
  );

  if (onBack) {
    return (
      <ProfileEditor
        onBack={onBack}
        saveLabel={primaryLabel}
        onSubmit={onSubmit}
        control={control}
        isLoading={isLoading}
        onRetry={!profile ? refetch : undefined}
        isSubmitting={isSubmitting}
        submitError={submitError}
        picking={isPickingAvatar}
        avatarSection={avatarSection}
        languageSection={languageSection}
      />
    );
  }

  if (isLoading)
    return (
      <View
        style={styles.loading}
        accessibilityRole="progressbar"
        accessibilityLabel={t('profile.loading')}
      >
        <ActivityIndicator color={homeColors.secondaryText} />
        <AppText style={styles.status}>{t('profile.loading')}</AppText>
      </View>
    );

  const skip =
    secondaryLabel && onSecondaryAction ? (
      <AuthSecondaryAction
        disabled={isPickingAvatar || isSubmitting}
        label={secondaryLabel}
        onPress={onSecondaryAction}
      />
    ) : null;

  if (error && !profile) {
    return (
      <>
        <FormMessage account message={t('profile.loadError')} />
        <AuthSubmit label={t('common.retry')} onPress={() => void refetch()} />
        {skip}
      </>
    );
  }

  return (
    <>
      {avatarSection}
      <Controller
        control={control}
        name="displayName"
        render={({ field, fieldState }) => (
          <AuthField
            grouped
            ref={field.ref}
            editable={!isSubmitting}
            autoCapitalize="words"
            error={fieldState.error?.message}
            label={nicknameLabel ?? t('auth.fields.displayName')}
            onBlur={field.onBlur}
            onChangeText={field.onChange}
            returnKeyType="done"
            value={field.value}
          />
        )}
      />
      {languageSection}
      {submitError ? <FormMessage account message={submitError} /> : null}
      <AuthSubmit
        disabled={isPickingAvatar}
        label={primaryLabel}
        loading={isSubmitting}
        onPress={() => {
          Keyboard.dismiss();
          void onSubmit();
        }}
      />
      {skip}
    </>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center', gap: 10, paddingVertical: 24 },
  status: { color: homeColors.secondaryText, textAlign: 'center' },
  dim: { opacity: 0.55 },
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
});

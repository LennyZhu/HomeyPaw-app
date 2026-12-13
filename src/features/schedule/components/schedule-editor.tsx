import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode, Ref } from 'react';
import {
  ActivityIndicator,
  useWindowDimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { PetAvatar } from '@/features/pets/components/pet-avatar';
import { checkInAppearance } from '@/features/care/check-in-appearance';
import {
  homeColors as colors,
  journalAvatarColors,
} from '@/theme/home-and-tabs';

type ActionProps = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  tone?: 'save' | 'link' | 'danger' | 'add';
  accessibilityLabel?: string;
};

export function EditorAction({
  label,
  onPress,
  loading = false,
  disabled = false,
  tone = 'link',
  accessibilityLabel,
}: ActionProps) {
  const primary = tone === 'save' || tone === 'add';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View
        style={[
          styles.actionBody,
          primary && styles.primary,
          tone === 'add' && styles.add,
        ]}
      >
        {loading ? (
          <ActivityIndicator
            color={primary ? colors.surface : colors.secondaryText}
          />
        ) : (
          <AppText
            {...(tone === 'save' ? { maxFontSizeMultiplier: 1.5 } : {})}
            style={[
              styles.actionText,
              primary && styles.onPrimary,
              tone === 'danger' && styles.error,
            ]}
          >
            {label}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}

type EditorProps = {
  title: string;
  pet?: { name: string; avatar_path: string | null } | null;
  children: ReactNode;
  onSave?: () => void;
  onBack?: () => void;
  scrollRef?: Ref<ScrollView>;
  disabled?: boolean;
  loading?: boolean;
  error?: string | null;
  saveLabel?: string;
};

export function ScheduleEditor({
  title,
  pet,
  children,
  onSave,
  onBack,
  scrollRef,
  disabled = false,
  loading = false,
  error,
  saveLabel,
}: EditorProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  return (
    <Screen modal style={styles.screen} contentContainerStyle={styles.frame}>
      <View style={styles.header}>
        <View style={[styles.side, fontScale > 1.35 && styles.wideSide]}>
          <IconButton
            icon="chevron-back"
            accessibilityLabel={t('common.back')}
            color={colors.text}
            size={24}
            style={styles.back}
            onPress={onBack ?? (() => router.back())}
          />
        </View>
        <AppText
          accessibilityRole="header"
          maxFontSizeMultiplier={1.5}
          style={styles.title}
        >
          {title}
        </AppText>
        <View
          style={[
            styles.side,
            fontScale > 1.35 && styles.wideSide,
            styles.trailing,
          ]}
        >
          {onSave ? (
            <EditorAction
              tone="save"
              label={t('common.save')}
              accessibilityLabel={saveLabel ?? t('common.save')}
              disabled={disabled}
              loading={loading}
              onPress={onSave}
            />
          ) : null}
        </View>
      </View>
      {error ? (
        <AppText accessibilityRole="alert" style={styles.errorMessage}>
          {error}
        </AppText>
      ) : null}
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}
      >
        {pet ? (
          <View style={styles.pet}>
            <PetAvatar
              accessibilityLabel={pet.name}
              avatarPath={pet.avatar_path}
              name={pet.name}
              fallbackColors={journalAvatarColors}
              size={44}
            />
            <AppText style={styles.petName}>{pet.name}</AppText>
          </View>
        ) : null}
        {children}
      </ScrollView>
    </Screen>
  );
}

export function EditorSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <AppText accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </AppText>
        {action}
      </View>
      <View style={editorStyles.group}>{children}</View>
    </View>
  );
}

export function ScheduleNote({
  value,
  onChange,
}: {
  value: string;
  onChange: (text: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <EditorSection title={t('schedule.form.note')}>
      <TextInput
        accessibilityLabel={t('schedule.form.note')}
        maxLength={300}
        multiline
        onChangeText={onChange}
        placeholder={t('schedule.form.notePlaceholder')}
        placeholderTextColor={colors.secondaryText}
        style={styles.input}
        textAlignVertical="top"
        value={value}
      />
    </EditorSection>
  );
}

export function ScheduleDateRow({
  label,
  value,
  expanded,
}: {
  label: string;
  value: string;
  expanded?: boolean;
}) {
  return (
    <View style={styles.date}>
      <Ionicons
        accessible={false}
        name="calendar-outline"
        size={20}
        color={colors.controlSecondaryText}
      />
      <AppText style={styles.label}>{label}</AppText>
      <AppText style={styles.dateValue}>{value}</AppText>
      {expanded !== undefined ? (
        <Ionicons
          accessible={false}
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={colors.secondaryText}
        />
      ) : null}
    </View>
  );
}

export function EditorStatus({
  message,
  retry,
}: {
  message: string;
  retry?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.status}>
      {retry ? null : <ActivityIndicator color={colors.secondaryText} />}
      <AppText style={retry ? styles.error : styles.label}>{message}</AppText>
      {retry ? (
        <EditorAction label={t('common.retry')} onPress={retry} />
      ) : null}
    </View>
  );
}

export const editorStyles = StyleSheet.create({
  group: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    overflow: 'hidden',
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  centered: { alignItems: 'center', padding: 12, gap: 4 },
  message: {
    color: colors.secondaryText,
    textAlign: 'center',
    fontSize: 15,
    lineHeight: 21,
    padding: 12,
  },
});
const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background },
  frame: { paddingHorizontal: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  side: { width: '25%', alignItems: 'flex-start' },
  wideSide: { width: '29%' },
  trailing: { alignItems: 'flex-end' },
  back: { backgroundColor: 'transparent' },
  title: {
    flex: 1,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    textAlign: 'center',
    color: colors.text,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 36,
    gap: 18,
  },
  pet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 4,
  },
  petName: {
    flex: 1,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '600',
    color: colors.text,
  },
  action: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    maxWidth: '100%',
  },
  actionBody: {
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 34,
  },
  primary: {
    backgroundColor: colors.controlText,
    borderRadius: 22,
    paddingHorizontal: 12,
  },
  add: { backgroundColor: checkInAppearance.walk.ink, minHeight: 44 },
  actionText: {
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 21,
    color: checkInAppearance.walk.ink,
    textAlign: 'center',
  },
  onPrimary: { color: colors.surface },
  pressed: { opacity: 0.65 },
  disabled: { opacity: 0.38 },
  error: { color: colors.danger },
  errorMessage: {
    color: colors.danger,
    paddingHorizontal: 18,
    paddingBottom: 8,
    fontSize: 15,
  },
  section: { gap: 6 },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    columnGap: 10,
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  input: {
    minHeight: 88,
    maxHeight: 200,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: colors.text,
    fontSize: 16,
    lineHeight: 23,
  },
  date: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  label: {
    color: colors.secondaryText,
    fontSize: 15,
    lineHeight: 21,
    flexShrink: 1,
  },
  dateValue: {
    flex: 1,
    textAlign: 'right',
    fontWeight: '500',
    color: colors.text,
    fontSize: 16,
    lineHeight: 22,
  },
  status: { padding: 16, gap: 8, alignItems: 'center' },
});

import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { PetAvatar } from '@/features/pets/components/pet-avatar';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';

import type { checkInAppearance } from '../check-in-appearance';

export function CareEditor({
  title,
  children,
}: PropsWithChildren<{ title: string }>) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Screen
      modal
      style={styles.screen}
      contentContainerStyle={styles.container}
    >
      <View style={styles.header}>
        <IconButton
          accessibilityLabel={t('common.back')}
          icon="chevron-back"
          size={24}
          color={homeColors.text}
          style={styles.back}
          onPress={() => router.back()}
        />
        <AppText accessibilityRole="header" style={styles.title}>
          {title}
        </AppText>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {children}
      </ScrollView>
    </Screen>
  );
}

export function CareEditorPet({
  pet,
  onSwitch,
}: {
  pet: { name: string; avatar_path: string | null };
  onSwitch?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const switchable = Boolean(onSwitch);
  return (
    <Pressable
      accessible
      accessibilityRole={switchable ? 'button' : 'text'}
      accessibilityLabel={
        switchable ? `${pet.name}, ${t('care.form.changePet')}` : pet.name
      }
      disabled={!switchable}
      onPress={onSwitch}
      style={({ pressed }) => [styles.petSelector, pressed && styles.pressed]}
    >
      <PetAvatar
        name={pet.name}
        avatarPath={pet.avatar_path}
        size={52}
        accessibilityLabel={pet.name}
        fallbackColors={journalAvatarColors}
      />
      <View style={styles.petCopy}>
        <AppText style={styles.forPet}>{t('care.form.forPet')}</AppText>
        <View style={styles.petRow}>
          <AppText style={styles.name}>{pet.name}</AppText>
          {switchable ? (
            <Ionicons
              name="chevron-down"
              size={17}
              color={homeColors.controlText}
            />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export function CareActivityHeader({
  appearance,
  label,
  hint,
}: {
  appearance: (typeof checkInAppearance)[keyof typeof checkInAppearance] | null;
  label: string;
  hint?: string;
}) {
  return (
    <View style={styles.activity}>
      <MaterialCommunityIcons
        name={appearance?.icon ?? 'heart-outline'}
        size={26}
        color={appearance?.ink ?? homeColors.controlSecondaryText}
        accessible={false}
      />
      <AppText
        accessibilityRole="header"
        accessibilityHint={hint}
        style={styles.activityTitle}
      >
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  container: { paddingHorizontal: 0 },
  content: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
    gap: 16,
  },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingRight: 52,
  },
  back: { backgroundColor: 'transparent' },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: homeColors.text,
  },
  petSelector: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  petCopy: { flex: 1, gap: 2 },
  petRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  forPet: { fontSize: 13, lineHeight: 18, color: homeColors.secondaryText },
  name: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '600',
    color: homeColors.text,
    flexShrink: 1,
  },
  activity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: homeColors.border,
  },
  activityTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: homeColors.text,
    flexShrink: 1,
  },
  pressed: { opacity: 0.62 },
});

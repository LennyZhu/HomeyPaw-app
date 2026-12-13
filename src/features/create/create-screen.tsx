import {
  contentStyles,
  useContentLayout,
} from '@/components/content-container';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { type Href, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { careTypes, healthObservationTypes } from '@/features/care/care-types';
import { checkInAppearance } from '@/features/care/check-in-appearance';
import { useCurrentPet } from '@/features/pets/use-current-pet';
import { PetAvatar } from '@/features/pets/components/pet-avatar';
import { spacing } from '@/theme';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';

type Appearance = (typeof checkInAppearance)[keyof typeof checkInAppearance];

export default function CreateScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const petsState = useCurrentPet();
  const pet = petsState.currentPet;
  const { fontScale, width } = useContentLayout();
  const stacked = fontScale > 1.3 || width < 340;
  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const open = (href: Href) => router.replace(href);
  return (
    <Pressable accessible={false} onPress={close} style={styles.overlay}>
      <SafeAreaView edges={['bottom']} style={styles.sheetSafeArea}>
        <Pressable
          accessibilityViewIsModal
          onAccessibilityEscape={close}
          accessible={false}
          onPress={(event) => event.stopPropagation()}
          style={[styles.sheet, styles.careSheet]}
        >
          <View style={styles.handle} />
          <View style={styles.headingRow}>
            {pet ? (
              <PetAvatar
                accessibilityLabel={pet.name}
                name={pet.name}
                avatarPath={pet.avatar_path}
                size={44}
                fallbackColors={journalAvatarColors}
              />
            ) : null}
            <View style={styles.headingCopy}>
              <AppText
                accessibilityRole="header"
                style={styles.headingTitle}
                variant="title1"
              >
                {t('care.home.add')}
              </AppText>
              {pet ? (
                <AppText numberOfLines={1} style={styles.petName}>
                  {pet.name}
                </AppText>
              ) : null}
            </View>
            <Pressable
              accessibilityLabel={t('common.close')}
              accessibilityRole="button"
              onPress={close}
              style={styles.headerAction}
            >
              <Ionicons color={homeColors.controlText} name="close" size={24} />
            </Pressable>
          </View>

          {petsState.currentPet ? (
            <ScrollView
              contentContainerStyle={[styles.options, styles.careOptions]}
              showsVerticalScrollIndicator={false}
            >
              <AppText
                accessibilityRole="header"
                style={[styles.sectionLabel, styles.careSectionLabel]}
                tone="secondary"
                variant="footnote"
              >
                {t('care.quick.dailyCare')}
              </AppText>
              <View style={[styles.grid, stacked && styles.stacked]}>
                {careTypes.map((careType) => (
                  <QuickOption
                    appearance={checkInAppearance[careType]}
                    key={careType}
                    label={t(`care.types.${careType}`)}
                    stacked={stacked}
                    compact
                    onPress={() =>
                      open({
                        pathname: '/care/new',
                        params: { type: careType },
                      })
                    }
                  />
                ))}
              </View>
              <AppText
                accessibilityRole="header"
                style={[styles.sectionLabel, styles.careSectionLabel]}
                tone="secondary"
                variant="footnote"
              >
                {t('care.health.title')}
              </AppText>
              <View style={[styles.grid, stacked && styles.stacked]}>
                {healthObservationTypes.map((subtype) => (
                  <QuickOption
                    appearance={checkInAppearance[subtype]}
                    key={subtype}
                    label={t(`care.health.subtypes.${subtype}`)}
                    stacked={stacked}
                    compact
                    onPress={() =>
                      open({
                        pathname: '/care/new',
                        params: { subtype, type: 'health' },
                      })
                    }
                  />
                ))}
              </View>
            </ScrollView>
          ) : (
            <QuickOption
              label={t(
                petsState.currentFamilyId
                  ? 'pets.empty.action'
                  : 'family.create.action',
              )}
              onPress={() =>
                open(petsState.currentFamilyId ? '/pets/new' : '/families/new')
              }
              primary
            />
          )}
        </Pressable>
      </SafeAreaView>
    </Pressable>
  );
}

function QuickOption({
  stacked = false,
  compact = false,
  appearance,
  label,
  onPress,
  primary = false,
}: {
  stacked?: boolean;
  compact?: boolean;
  appearance?: Appearance;
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        appearance && { backgroundColor: appearance.tint },
        compact && styles.compactOption,
        compact && !stacked && styles.tile,
        primary && styles.primaryOption,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.optionIcon, compact && styles.compactOptionIcon]}>
        <MaterialCommunityIcons
          name={appearance?.icon ?? 'paw-outline'}
          color={appearance?.ink ?? homeColors.surface}
          size={26}
          accessible={false}
        />
      </View>
      <AppText
        style={[
          styles.optionLabel,
          compact && !stacked && styles.tileLabel,
          primary && styles.primaryText,
        ]}
        variant="headline"
      >
        {label}
      </AppText>
      {stacked || primary ? (
        <Ionicons
          color={primary ? homeColors.surface : homeColors.secondaryText}
          name="chevron-forward"
          size={18}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(22,20,18,0.30)',
  },
  sheetSafeArea: {
    ...contentStyles.modal,
    maxHeight: '90%',
    backgroundColor: homeColors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  sheet: { flexShrink: 1, paddingHorizontal: 20, paddingTop: 9 },
  careSheet: { gap: 12, paddingBottom: 10 },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    backgroundColor: homeColors.border,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
  },
  headingCopy: { flex: 1, gap: 1 },
  headingTitle: {
    fontSize: 20,
    lineHeight: 26,
    color: homeColors.text,
    fontWeight: '600',
  },
  petName: { color: homeColors.secondaryText, fontSize: 14, lineHeight: 19 },
  headerAction: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
    marginRight: -8,
  },
  options: { gap: 10 },
  careOptions: { paddingBottom: 10 },
  sectionLabel: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    color: homeColors.secondaryText,
  },
  careSectionLabel: { marginTop: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  stacked: { flexDirection: 'column', flexWrap: 'nowrap' },
  option: {
    minHeight: 56,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    borderRadius: 16,
    backgroundColor: homeColors.background,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  compactOption: { minHeight: 44 },
  tile: {
    flexBasis: '30%',
    flexGrow: 1,
    flexDirection: 'column',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 13,
    gap: 5,
  },
  primaryOption: { backgroundColor: homeColors.controlText },
  primaryText: { color: homeColors.surface },
  optionIcon: { alignItems: 'center', justifyContent: 'center' },
  compactOptionIcon: { width: 32, height: 32 },
  optionLabel: {
    flexGrow: 1,
    flexShrink: 1,
    color: homeColors.text,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
  },
  tileLabel: { flexGrow: 0, textAlign: 'center' },
  pressed: { opacity: 0.6 },
});

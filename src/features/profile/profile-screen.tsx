import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';
import { useCallback, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { useFeedback } from '@/components/feedback-provider';
import { Screen } from '@/components/screen';
import { useAuth } from '@/features/auth/auth-context';
import { isBillingSandboxEnabled } from '@/features/billing/billing-client';
import { isFamilyPlusAvailable } from '@/features/billing/family-plus-environment';
import { FamilyPlusBadge } from '@/features/billing/components/family-plus-badge';
import { useFamilyPlus } from '@/features/billing/use-family-plus';
import { useCurrentFamily } from '@/features/family/use-current-family';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';

import { useProfile } from './use-profile';
import { profileAvatarBucket, useProfileAvatarUrl } from './profile-avatar';
import { getProfilePresentationState } from './profile-query-state';

type IoniconName = ComponentProps<typeof Ionicons>['name'];
type MenuKey =
  | 'myPets'
  | 'manageFamilies'
  | 'joinFamily'
  | 'editProfile'
  | 'accountSecurity'
  | 'about';

const menuGroups = [
  {
    title: 'petsAndFamily',
    items: [
      { icon: 'paw-outline', key: 'myPets' },
      { icon: 'people-outline', key: 'manageFamilies' },
      { icon: 'person-add-outline', key: 'joinFamily' },
    ],
  },
  {
    title: 'accountAndSettings',
    items: [
      { icon: 'person-outline', key: 'editProfile' },
      { icon: 'shield-checkmark-outline', key: 'accountSecurity' },
      { icon: 'information-circle-outline', key: 'about' },
    ],
  },
] as const;

const planBadgeColors = {
  background: homeColors.controlText,
  text: homeColors.surface,
};

function Chevron() {
  return (
    <Ionicons
      accessible={false}
      name="chevron-forward"
      size={17}
      color="#909094"
    />
  );
}

function MenuRow({
  label,
  icon,
  onPress,
  first = false,
}: {
  label: string;
  icon: IoniconName;
  onPress: () => void;
  first?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
    >
      <Ionicons
        accessible={false}
        color={homeColors.controlText}
        name={icon}
        size={22}
      />
      <View style={[styles.rowContent, !first && styles.divider]}>
        <AppText style={styles.menuLabel} variant="body">
          {label}
        </AppText>
        <Chevron />
      </View>
    </Pressable>
  );
}

export default function ProfileScreen() {
  const { i18n, t } = useTranslation();
  const router = useRouter();
  const tabBarHeight = useBottomTabBarHeight();
  const { showFeedback } = useFeedback();
  const { signOut, user } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const familyContext = useCurrentFamily();
  const familyPlan = useFamilyPlus({
    userId: user?.id ?? null,
    familyId: familyContext.currentFamilyId,
    role: familyContext.currentMembership?.role ?? null,
    loading: familyContext.familiesQuery.isPending,
    error: familyContext.familiesQuery.isError,
  });
  const { error, isLoading, profile, refetch } = useProfile();
  const avatarQuery = useProfileAvatarUrl(profile?.avatar_url ?? null);
  const presentation = getProfilePresentationState({
    hasError: Boolean(error),
    hasProfile: Boolean(profile),
    isPending: isLoading,
  });
  const profileEmail = user?.email ?? t('profile.emailUnavailable');
  const profileLanguage =
    i18n.resolvedLanguage === 'en' ? t('profile.english') : t('profile.zhHK');
  const showFamilyPlan = isFamilyPlusAvailable();

  useFocusEffect(
    useCallback(() => {
      void refetch().catch(() => undefined);
    }, [refetch]),
  );

  const handleMenuPress = (key: MenuKey) => {
    if (key === 'myPets') {
      router.push('/pets');
    } else if (key === 'manageFamilies') {
      router.push('/families');
    } else if (key === 'joinFamily') {
      router.push('/join-family' as Href);
    } else if (key === 'editProfile') {
      router.push('/edit-profile');
    } else if (key === 'accountSecurity') {
      router.push('/account-security');
    } else {
      router.push('/about' as Href);
    }
  };

  const confirmSignOut = () => {
    const performSignOut = () => {
      setSigningOut(true);
      void signOut()
        .catch(() => {
          showFeedback(t('auth.errors.generic'), 'error');
        })
        .finally(() => setSigningOut(false));
    };

    if (Platform.OS === 'web') {
      const confirmed = globalThis.confirm(
        `${t('profile.signOutConfirmTitle')}\n\n${t('profile.signOutConfirmBody')}`,
      );

      if (confirmed) {
        performSignOut();
      }

      return;
    }

    Alert.alert(
      t('profile.signOutConfirmTitle'),
      t('profile.signOutConfirmBody'),
      [
        { style: 'cancel', text: t('common.cancel') },
        {
          style: 'destructive',
          text: t('profile.signOut'),
          onPress: performSignOut,
        },
      ],
    );
  };

  return (
    <Screen
      style={styles.screen}
      contentContainerStyle={[
        styles.screenContent,
        { paddingBottom: tabBarHeight + 24 },
      ]}
      scroll
    >
      {presentation.showInitialLoading ? (
        <View style={styles.state} accessibilityLiveRegion="polite">
          <ActivityIndicator color={homeColors.secondaryText} />
          <AppText style={styles.detail}>{t('profile.loading')}</AppText>
        </View>
      ) : null}
      {presentation.showInitialError ? (
        <View style={styles.state}>
          <AppText style={styles.detail}>{t('profile.loadError')}</AppText>
          <AppButton
            label={t('common.retry')}
            onPress={() => void refetch().catch(() => undefined)}
            style={styles.retry}
          />
        </View>
      ) : null}

      {presentation.showContent && profile ? (
        <>
          <Pressable
            accessibilityHint={t('profile.editProfile')}
            accessibilityLabel={`${profile.display_name}, ${profileEmail}, ${profileLanguage}`}
            accessibilityRole="button"
            onPress={() => router.push('/edit-profile')}
            style={({ pressed }) => [
              styles.profileHeader,
              pressed && styles.pressed,
            ]}
          >
            <Avatar
              accessibilityLabel={t('profile.avatar')}
              name={profile.display_name}
              size={76}
              fallbackColors={journalAvatarColors}
              source={
                profile.avatar_url && avatarQuery.data
                  ? createStorageImageSource(
                      profileAvatarBucket,
                      profile.avatar_url,
                      avatarQuery.data,
                    )
                  : undefined
              }
            />
            <View style={styles.profileCopy}>
              <AppText
                variant="title2"
                style={styles.name}
                numberOfLines={2}
                ellipsizeMode="tail"
              >
                {profile.display_name}
              </AppText>
              <AppText
                accessibilityLabel={profileEmail}
                ellipsizeMode="tail"
                numberOfLines={1}
                style={[styles.email, styles.detail]}
                tone="secondary"
                variant="subheadline"
              >
                {profileEmail}
              </AppText>
              <AppText style={styles.language} variant="footnote">
                {profileLanguage}
              </AppText>
            </View>
            <Chevron />
          </Pressable>

          {showFamilyPlan ? (
            <Pressable
              accessibilityLabel={`${t('familyPlus.entry')}, ${familyPlan.label}`}
              accessibilityRole="button"
              onPress={() => router.push('/family-plus')}
              style={({ pressed }) => [
                styles.familyPlanCard,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                accessible={false}
                color={homeColors.controlText}
                name="crown-outline"
                size={22}
              />
              <View style={styles.familyPlanCopy}>
                <View style={styles.familyPlanHeading}>
                  <AppText variant="headline" style={styles.familyPlanTitle}>
                    {t('familyPlus.entry')}
                  </AppText>
                  <FamilyPlusBadge
                    snapshot={familyPlan.snapshot}
                    colors={planBadgeColors}
                  />
                </View>
                <AppText style={styles.planStatus} variant="footnote">
                  {familyPlan.label}
                </AppText>
              </View>
              <Chevron />
            </Pressable>
          ) : null}

          <View style={[styles.menu, showFamilyPlan && styles.menuAfterPlan]}>
            {menuGroups.map((group) => (
              <View key={group.title}>
                <AppText accessibilityRole="header" style={styles.sectionTitle}>
                  {t(`profile.${group.title}`)}
                </AppText>
                <View style={styles.group}>
                  {group.items
                    .filter(
                      (item) =>
                        item.key !== 'joinFamily' ||
                        (familyContext.backendCapability === 'LEGACY_PET'
                          ? familyContext.petsQuery.isSuccess
                          : familyContext.familiesQuery.isSuccess &&
                            !familyContext.currentFamilyId),
                    )
                    .map((item, index) => (
                      <MenuRow
                        key={item.key}
                        label={t(`profile.${item.key}`)}
                        icon={item.icon}
                        first={index === 0}
                        onPress={() => handleMenuPress(item.key)}
                      />
                    ))}
                  {group.title === 'accountAndSettings' &&
                  isBillingSandboxEnabled() ? (
                    <MenuRow
                      label={t('billingSandbox.title')}
                      icon="flask-outline"
                      onPress={() => router.push('/family-plus-sandbox')}
                    />
                  ) : null}
                </View>
              </View>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('profile.signOut')}
            accessibilityState={{ disabled: signingOut, busy: signingOut }}
            disabled={signingOut}
            onPress={confirmSignOut}
            style={({ pressed }) => [
              styles.signOutButton,
              (pressed || signingOut) && styles.pressed,
            ]}
          >
            {signingOut ? (
              <ActivityIndicator
                color={homeColors.controlSecondaryText}
                size="small"
              />
            ) : (
              <Ionicons
                accessible={false}
                name="log-out-outline"
                color={homeColors.controlSecondaryText}
                size={19}
              />
            )}
            <AppText style={styles.signOutLabel}>
              {t('profile.signOut')}
            </AppText>
          </Pressable>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  screenContent: { paddingTop: 24, paddingHorizontal: 20 },
  profileHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 16,
    paddingVertical: 8,
  },
  profileCopy: { minWidth: 0, flex: 1, gap: 3 },
  name: {
    fontSize: 23,
    lineHeight: 29,
    fontWeight: '600',
    color: homeColors.text,
  },
  email: { flexShrink: 1 },
  detail: { fontSize: 14, lineHeight: 20, color: homeColors.secondaryText },
  language: { fontSize: 13, lineHeight: 18, color: homeColors.secondaryText },
  familyPlanCard: {
    marginTop: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: homeColors.surface,
    borderRadius: 18,
  },
  familyPlanCopy: { flex: 1, minWidth: 0, gap: 3 },
  familyPlanTitle: {
    flexShrink: 1,
    maxWidth: '100%',
    color: homeColors.text,
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 22,
  },
  familyPlanHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  planStatus: { fontSize: 13, lineHeight: 19, color: homeColors.secondaryText },
  menu: { marginTop: 24, gap: 20 },
  menuAfterPlan: { marginTop: 16 },
  menuRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
    paddingHorizontal: 16,
  },
  rowContent: {
    flex: 1,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  divider: {
    borderTopColor: homeColors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sectionTitle: {
    color: homeColors.secondaryText,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    marginLeft: 16,
    marginBottom: 7,
  },
  group: { backgroundColor: homeColors.surface, borderRadius: 18 },
  menuLabel: {
    flex: 1,
    fontSize: 16,
    lineHeight: 23,
    color: homeColors.text,
    fontWeight: '400',
  },
  pressed: { opacity: 0.55 },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  retry: { backgroundColor: homeColors.controlText },
  signOutButton: {
    alignSelf: 'center',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 28,
    paddingHorizontal: 20,
  },
  signOutLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: homeColors.controlSecondaryText,
  },
});

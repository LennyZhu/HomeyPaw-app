import Ionicons from '@expo/vector-icons/Ionicons';
import * as Application from 'expo-application';
import { Image } from 'expo-image';
import { type Href, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { SettingsRow } from '@/components/settings-row';
import {
  compareNumericVersions,
  HOMEYPAW_APP_STORE_URL,
  lookupLatestAppStoreVersion,
} from '@/features/profile/about-update';
import { homeColors } from '@/theme/home-and-tabs';

const links = [
  {
    icon: 'shield-checkmark-outline',
    key: 'privacy',
    route: '/privacy-policy',
  },
  { icon: 'document-text-outline', key: 'terms', route: '/terms-of-service' },
] as const;

const supportEmail = 'lenny996@163.com';

type UpdateState =
  | { status: 'checking' }
  | { status: 'error' }
  | { status: 'latest' }
  | { status: 'available'; version: string };

export default function AboutScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const version = Application.nativeApplicationVersion ?? '—';
  const [updateState, setUpdateState] = useState<UpdateState>({
    status: 'checking',
  });
  const requestIdRef = useRef(0);

  const finishUpdateCheck = useCallback(
    async (requestId: number) => {
      try {
        const storeVersion = await lookupLatestAppStoreVersion();
        if (requestIdRef.current !== requestId) return;

        const comparison = compareNumericVersions(version, storeVersion);
        if (comparison === null) {
          throw new Error('Installed app version is not a semantic version.');
        }

        setUpdateState(
          comparison > 0
            ? { status: 'available', version: storeVersion }
            : { status: 'latest' },
        );
      } catch {
        if (requestIdRef.current === requestId) {
          setUpdateState({ status: 'error' });
        }
      }
    },
    [version],
  );

  const checkForUpdates = useCallback(() => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setUpdateState({ status: 'checking' });
    void finishUpdateCheck(requestId);
  }, [finishUpdateCheck]);

  useEffect(() => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    void finishUpdateCheck(requestId);

    return () => {
      requestIdRef.current += 1;
    };
  }, [finishUpdateCheck]);

  const openAppStore = async () => {
    try {
      await Linking.openURL(HOMEYPAW_APP_STORE_URL);
    } catch {
      Alert.alert(t('common.error'), t('about.appStoreOpenError'));
    }
  };

  const handleUpdatePress = () => {
    if (updateState.status !== 'available') {
      checkForUpdates();
      return;
    }

    Alert.alert(
      t('about.checkForUpdates'),
      t('about.updateAvailable', { version: updateState.version }),
      [
        { style: 'cancel', text: t('about.later') },
        { text: t('about.openAppStore'), onPress: () => void openAppStore() },
      ],
    );
  };

  const updateStatus =
    updateState.status === 'checking'
      ? t('about.checking')
      : updateState.status === 'latest'
        ? t('about.upToDate')
        : updateState.status === 'available'
          ? t('about.updateAvailable', { version: updateState.version })
          : t('about.checkError');

  const checking = updateState.status === 'checking';

  return (
    <Screen style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <IconButton
          accessibilityLabel={t('common.back')}
          icon="chevron-back"
          color={homeColors.text}
          size={26}
          style={styles.back}
          onPress={() =>
            router.canGoBack() ? router.back() : router.navigate('/profile')
          }
        />
        <AppText accessibilityRole="header" style={styles.title}>
          {t('about.title')}
        </AppText>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: bottom + 24 }]}
      >
        <View style={styles.brand}>
          <Image
            accessible={false}
            contentFit="contain"
            source={require('../../../assets/branding/homeypaw-mark-transparent.png')}
            style={styles.mark}
          />
          <AppText style={styles.name}>HomeyPaw</AppText>
          <AppText style={styles.tagline}>{t('about.tagline')}</AppText>
        </View>

        <View style={styles.group}>
          <View style={[styles.row, styles.divider]}>
            <Ionicons
              accessible={false}
              name="information-circle-outline"
              color={homeColors.controlText}
              size={22}
            />
            <View style={styles.versionLine}>
              <AppText style={styles.label}>
                {t('about.currentVersion')}
              </AppText>
              <AppText style={styles.version}>{version}</AppText>
            </View>
          </View>
          <Pressable
            accessibilityLabel={`${t('about.checkForUpdates')}: ${updateStatus}`}
            accessibilityRole="button"
            accessibilityState={{ disabled: checking, busy: checking }}
            disabled={checking}
            onPress={handleUpdatePress}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <Ionicons
              accessible={false}
              name="cloud-download-outline"
              color={homeColors.controlText}
              size={22}
            />
            <View style={styles.copy}>
              <AppText style={styles.label}>
                {t('about.checkForUpdates')}
              </AppText>
              <AppText
                accessibilityLiveRegion="polite"
                style={[
                  styles.secondary,
                  updateState.status === 'available' && styles.available,
                ]}
              >
                {updateStatus}
              </AppText>
            </View>
            {checking ? (
              <ActivityIndicator
                size="small"
                color={homeColors.secondaryText}
              />
            ) : (
              <Ionicons
                accessible={false}
                style={styles.arrow}
                name="chevron-forward"
                size={17}
              />
            )}
          </Pressable>
        </View>

        <View style={styles.group}>
          {links.map((item) => (
            <SettingsRow
              key={item.key}
              neutral
              icon={item.icon}
              label={t(`about.${item.key}`)}
              onPress={() => router.push(item.route as Href)}
            />
          ))}
          <Pressable
            accessibilityLabel={`${t('about.contact')}: ${supportEmail}`}
            accessibilityRole="link"
            onPress={() => void Linking.openURL(`mailto:${supportEmail}`)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <Ionicons
              accessible={false}
              name="mail-outline"
              color={homeColors.controlText}
              size={22}
            />
            <View style={styles.copy}>
              <AppText style={styles.label}>{t('about.contact')}</AppText>
              <AppText style={styles.secondary}>{supportEmail}</AppText>
            </View>
            <Ionicons
              accessible={false}
              name="arrow-up-outline"
              size={17}
              style={[styles.arrow, styles.external]}
            />
          </Pressable>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  content: { paddingHorizontal: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  back: { backgroundColor: 'transparent' },
  spacer: { width: 44 },
  title: {
    flex: 1,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    textAlign: 'center',
    color: homeColors.text,
  },
  scroll: { paddingHorizontal: 20, paddingTop: 12, gap: 24 },
  brand: { alignItems: 'center', paddingTop: 12, paddingBottom: 4, gap: 6 },
  mark: { height: 76, width: 76, marginBottom: 6 },
  name: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '600',
    color: homeColors.text,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 14,
    lineHeight: 21,
    color: homeColors.secondaryText,
    textAlign: 'center',
    maxWidth: 320,
  },
  group: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingVertical: 12,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: homeColors.border,
  },
  versionLine: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
    rowGap: 2,
  },
  label: {
    fontSize: 16,
    lineHeight: 23,
    color: homeColors.controlText,
    flexShrink: 1,
  },
  version: {
    fontSize: 15,
    lineHeight: 22,
    color: homeColors.secondaryText,
    fontVariant: ['tabular-nums'],
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  secondary: { fontSize: 13, lineHeight: 19, color: homeColors.secondaryText },
  available: { color: homeColors.text, fontWeight: '600' },
  arrow: { color: '#909094' },
  external: { transform: [{ rotate: '45deg' }] },
  pressed: { opacity: 0.6 },
});

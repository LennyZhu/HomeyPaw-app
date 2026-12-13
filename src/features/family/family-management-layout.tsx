import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import type { ComponentProps, PropsWithChildren } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { homeColors } from '@/theme/home-and-tabs';

type PageOptions = { pageTitle?: string; onBack?: () => void };

export function FamilyManagementPage({
  children,
  pageTitle,
  onBack,
}: PropsWithChildren<PageOptions>) {
  const { t } = useTranslation();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  return (
    <Screen style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <IconButton
          accessibilityLabel={t('common.back')}
          icon="chevron-back"
          color={homeColors.text}
          size={26}
          style={styles.back}
          onPress={
            onBack ??
            (() =>
              router.canGoBack() ? router.back() : router.navigate('/profile'))
          }
        />
        <AppText accessibilityRole="header" style={styles.title}>
          {pageTitle ?? t('family.lifecycle.manage')}
        </AppText>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: bottom + 24 }]}
      >
        {children}
      </ScrollView>
    </Screen>
  );
}

type Action = { label: string; onPress: () => void };

export function FamilyNotice({
  title,
  body,
  icon,
  primary,
  secondary,
  ...pageOptions
}: PageOptions & {
  title?: string;
  body: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  primary?: Action;
  secondary?: Action;
}) {
  return (
    <FamilyManagementPage {...pageOptions}>
      <View style={styles.notice}>
        {icon ? (
          <Ionicons
            accessible={false}
            name={icon}
            color={homeColors.controlSecondaryText}
            size={36}
          />
        ) : (
          <ActivityIndicator color={homeColors.secondaryText} />
        )}
        {title ? (
          <AppText accessibilityRole="header" style={styles.noticeTitle}>
            {title}
          </AppText>
        ) : null}
        <AppText accessibilityLiveRegion="polite" style={styles.description}>
          {body}
        </AppText>
        {primary ? <AppButton {...primary} style={styles.primary} /> : null}
        {secondary ? (
          <AppButton
            {...secondary}
            style={styles.secondary}
            variant="secondary"
          />
        ) : null}
      </View>
    </FamilyManagementPage>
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
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, gap: 20 },
  notice: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 24,
  },
  noticeTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: homeColors.text,
    textAlign: 'center',
    marginTop: 6,
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
    color: homeColors.secondaryText,
    textAlign: 'center',
    maxWidth: 310,
  },
  primary: { marginTop: 10, backgroundColor: homeColors.controlText },
  secondary: { backgroundColor: homeColors.surface },
});

import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { homeColors } from '@/theme/home-and-tabs';

type LegalScreenProps = { kind: 'privacy' | 'terms' };

export function LegalScreen({ kind }: LegalScreenProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const paragraphs = t(`about.${kind}Body`).split('\n\n');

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
            router.canGoBack() ? router.back() : router.navigate('/about')
          }
        />
        <AppText accessibilityRole="header" style={styles.title}>
          {t(`about.${kind}Title`)}
        </AppText>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottom + 24 }]}
      >
        <View style={styles.document}>
          <View style={styles.dateRow}>
            <AppText style={styles.date}>
              {t(kind === 'privacy' ? 'about.privacyUpdated' : 'about.updated')}
            </AppText>
          </View>
          {paragraphs.map((paragraph, index) => (
            <AppText key={index} selectable style={styles.body}>
              {paragraph}
            </AppText>
          ))}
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
    color: homeColors.text,
    textAlign: 'center',
  },
  scroll: { paddingHorizontal: 20, paddingTop: 12 },
  document: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 20,
    gap: 16,
  },
  dateRow: {
    paddingBottom: 14,
    borderBottomColor: homeColors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  date: { color: homeColors.secondaryText, fontSize: 13, lineHeight: 19 },
  body: { color: homeColors.controlText, fontSize: 16, lineHeight: 26 },
});

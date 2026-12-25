import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { homeColors } from '@/theme/home-and-tabs';
import {
  formatStorageBytes,
  storagePresentation,
  type FamilyPlusSnapshot,
} from '../family-plus-presentation';

export function FamilyStorageSummary({
  snapshot,
}: {
  snapshot: FamilyPlusSnapshot;
}) {
  const { t, i18n } = useTranslation();
  const format = (bytes: number) =>
    formatStorageBytes(bytes, i18n.resolvedLanguage ?? 'zh-HK');
  const storage = snapshot.storage;
  const usage = storage
    ? storagePresentation(storage.usedBytes, storage.limitBytes)
    : null;
  const amountLabel = storage
    ? `${format(storage.usedBytes)} / ${format(storage.limitBytes)}`
    : null;
  const quotaNote =
    snapshot.source === 'development-preview' ||
    snapshot.quotaEnabled === false ? (
      <AppText style={styles.secondary} variant="footnote">
        {t('familyPlus.storage.enforcementOff')}
      </AppText>
    ) : null;
  return (
    <View style={styles.section}>
      <View style={styles.line}>
        <AppText accessibilityRole="header" style={styles.title}>
          {t('familyPlus.storage.title')}
        </AppText>
        {storage && usage ? (
          <AppText
            variant="headline"
            style={styles.amount}
            accessibilityLabel={`${t('familyPlus.storage.used')} ${amountLabel}`}
          >
            {amountLabel}
          </AppText>
        ) : null}
      </View>
      {storage && usage ? (
        <>
          <View
            accessibilityLabel={t('familyPlus.storage.title')}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: usage.percent }}
            style={styles.track}
          >
            <View
              style={[
                styles.fill,
                { width: `${usage.percent}%` },
                usage.overBytes > 0 && styles.over,
              ]}
            />
          </View>
          <View style={styles.line}>
            <AppText
              style={[styles.secondary, usage.overBytes > 0 && styles.warning]}
              variant="footnote"
            >
              {usage.overBytes > 0
                ? t('familyPlus.storage.over', {
                    amount: format(usage.overBytes),
                  })
                : t('familyPlus.storage.remaining', {
                    amount: format(usage.remainingBytes),
                  })}
            </AppText>
            {quotaNote}
          </View>
          {usage.overBytes > 0 ? (
            <AppText style={styles.secondary} variant="footnote">
              {t('familyPlus.storage.retained')}
            </AppText>
          ) : null}
        </>
      ) : (
        <View style={styles.line}>
          <AppText style={styles.secondary} variant="subheadline">
            {snapshot.usageDetails && snapshot.usageDetails.status !== 'ready'
              ? t('familyPlus.meteringPending')
              : t('familyPlus.storage.noData')}
          </AppText>
          {quotaNote}
        </View>
      )}
      {snapshot.usageDetails ? (
        <>
          {storage && snapshot.usageDetails.status !== 'ready' ? (
            <AppText style={styles.secondary} variant="footnote">
              {t('familyPlus.meteringPending')}
            </AppText>
          ) : null}
          {(
            [
              'reservedBytes',
              'unpublishedBytes',
              'cleanupPendingBytes',
            ] as const
          ).map((key) => {
            const amount = snapshot.usageDetails?.[key];
            return amount ? (
              <AppText key={key} style={styles.secondary} variant="footnote">
                {t(`familyPlus.usage.${key}`, { amount: format(amount) })}
              </AppText>
            ) : null;
          })}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 6 },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 4,
  },
  title: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    color: homeColors.text,
  },
  secondary: { color: homeColors.secondaryText, maxWidth: '100%' },
  warning: { color: homeColors.danger },
  amount: {
    color: homeColors.text,
    fontSize: 15,
    lineHeight: 21,
    fontVariant: ['tabular-nums'],
    minWidth: 0,
    maxWidth: '100%',
    flexShrink: 1,
    textAlign: 'right',
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: homeColors.controlSurface,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: homeColors.controlText },
  over: { backgroundColor: homeColors.danger },
});

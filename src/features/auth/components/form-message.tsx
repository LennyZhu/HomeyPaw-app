import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { homeColors } from '@/theme/home-and-tabs';
import { checkInAppearance } from '@/features/care/check-in-appearance';
import { lightColors, radius, spacing } from '@/theme';

type FormMessageProps = {
  account?: boolean;
  message: string;
  tone?: 'error' | 'success';
};

export function FormMessage({
  account,
  message,
  tone = 'error',
}: FormMessageProps) {
  if (account)
    return (
      <AppText
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        variant="subheadline"
        style={[
          styles.inline,
          tone === 'error' ? styles.warning : styles.confirmation,
        ]}
      >
        {message}
      </AppText>
    );
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.message, tone === 'error' ? styles.error : styles.success]}
    >
      <AppText tone={tone} variant="subheadline">
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { textAlign: 'center', paddingHorizontal: 4 },
  warning: { color: homeColors.danger },
  confirmation: { color: checkInAppearance.walk.ink },
  message: {
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  error: {
    backgroundColor: '#F9E7E7',
    borderColor: lightColors.error,
    borderWidth: StyleSheet.hairlineWidth,
  },
  success: {
    backgroundColor: '#E6F1E9',
    borderColor: lightColors.success,
    borderWidth: StyleSheet.hairlineWidth,
  },
});

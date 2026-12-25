import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { homeColors } from '@/theme/home-and-tabs';

import { AppText } from './app-text';

type LoadingViewProps = {
  label: string;
};

export function LoadingView({ label }: LoadingViewProps) {
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="progressbar"
      style={styles.container}
    >
      <ActivityIndicator color={homeColors.controlText} />
      <AppText style={styles.label} variant="subheadline">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: homeColors.secondaryText, textAlign: 'center' },
  container: {
    backgroundColor: homeColors.background,
    paddingHorizontal: 20,
    alignItems: 'center',
    flex: 1,
    gap: spacing.md,
    justifyContent: 'center',
    minHeight: 180,
  },
});

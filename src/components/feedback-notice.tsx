import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { homeColors } from '@/theme/home-and-tabs';
import { AppText } from './app-text';

const icons = {
  success: 'checkmark-circle-outline',
  info: 'information-circle-outline',
  error: 'alert-circle-outline',
  offline: 'cloud-offline-outline',
  reconnected: 'cloud-done-outline',
} as const;

export function FeedbackNotice({
  message,
  tone,
}: {
  message: string;
  tone: keyof typeof icons;
}) {
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={styles.notice}
    >
      <Ionicons
        accessible={false}
        name={icons[tone]}
        size={20}
        color={
          tone === 'error'
            ? '#FFB8B1'
            : tone === 'success' || tone === 'reconnected'
              ? '#BCE3CD'
              : homeColors.surface
        }
      />
      <AppText style={styles.text} variant="subheadline">
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    alignSelf: 'center',
    maxWidth: 440,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: homeColors.controlText,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  text: {
    flexShrink: 1,
    color: homeColors.surface,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
});

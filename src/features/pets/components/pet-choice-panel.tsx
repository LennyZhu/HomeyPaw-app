import type { PropsWithChildren } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { homeColors } from '@/theme/home-and-tabs';

type Props = PropsWithChildren<{
  title: string;
  cancelLabel: string;
  onClose: () => void;
}>;

export function PetChoicePanel({
  title,
  cancelLabel,
  onClose,
  children,
}: Props) {
  return (
    <View
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
      style={styles.panel}
    >
      <ScrollView bounces={false} contentContainerStyle={styles.content}>
        <AppText accessibilityRole="header" style={styles.title}>
          {title}
        </AppText>
        {children}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        onPress={onClose}
        style={({ pressed }) => [
          styles.cancel,
          pressed && petChoiceStyles.pressed,
        ]}
      >
        <AppText style={styles.cancelText}>{cancelLabel}</AppText>
      </Pressable>
    </View>
  );
}

export const petChoiceStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.32)' },
  viewport: { paddingHorizontal: 0, maxWidth: '100%' },
  placement: {
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  wide: { justifyContent: 'center', paddingHorizontal: 20 },
  group: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeColors.border,
  },
  pressed: { opacity: 0.55 },
});

const styles = StyleSheet.create({
  panel: {
    maxHeight: '100%',
    backgroundColor: homeColors.background,
    borderRadius: 26,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
  },
  content: { gap: 14, paddingVertical: 12 },
  title: {
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '600',
    color: homeColors.text,
    paddingHorizontal: 4,
  },
  cancel: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  cancelText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: homeColors.controlText,
    textAlign: 'center',
  },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { lightColors, spacing } from '@/theme';
import { homeColors } from '@/theme/home-and-tabs';

import { AppText } from './app-text';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

type SettingsRowProps = {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  busy?: boolean;
  danger?: boolean;
  disabled?: boolean;
  icon?: IoniconName;
  last?: boolean;
  neutral?: boolean;
  leading?: ReactNode;
  subtitle?: string | undefined;
};

export function SettingsRow({
  label,
  onPress,
  accessibilityLabel,
  busy = false,
  danger = false,
  disabled = false,
  icon,
  last = false,
  neutral = false,
  leading,
  subtitle,
}: SettingsRowProps) {
  const unavailable = busy || disabled;
  const color = neutral
    ? danger
      ? homeColors.danger
      : homeColors.controlText
    : danger
      ? lightColors.error
      : lightColors.textPrimary;

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: unavailable }}
      disabled={unavailable}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        !last && styles.divider,
        neutral && styles.neutral,
        pressed && styles.pressed,
        unavailable && styles.disabled,
      ]}
    >
      {leading ??
        (icon ? (
          <Ionicons color={color} name={icon} size={neutral ? 22 : 20} />
        ) : null)}
      <View style={styles.copy}>
        <AppText
          style={neutral && { color, fontSize: 16, lineHeight: 23 }}
          tone={danger ? 'error' : 'primary'}
          variant="body"
        >
          {label}
        </AppText>
        {subtitle ? (
          <AppText
            style={neutral && styles.secondary}
            tone="secondary"
            variant="footnote"
          >
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {busy ? (
        <ActivityIndicator color={color} size="small" />
      ) : neutral && danger ? null : (
        <Ionicons
          color={
            neutral
              ? '#909094'
              : danger
                ? lightColors.error
                : lightColors.textTertiary
          }
          name="chevron-forward"
          size={neutral ? 17 : 18}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  divider: {
    borderBottomColor: lightColors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  neutral: { gap: 14, borderBottomColor: homeColors.border },
  secondary: { color: homeColors.secondaryText, fontSize: 13, lineHeight: 19 },
  copy: { flex: 1, gap: spacing.xxs },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.5 },
});

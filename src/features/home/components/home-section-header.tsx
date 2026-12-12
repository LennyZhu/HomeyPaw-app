import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { homeColors } from '@/theme/home-and-tabs';

type Props = {
  action?: string | undefined;
  icon: ComponentProps<typeof Ionicons>['name'];
  onAction?: (() => void) | undefined;
  title: string;
};

export function HomeSectionHeader({ action, icon, onAction, title }: Props) {
  return (
    <View style={styles.heading}>
      <View style={styles.identity}>
        <Ionicons
          accessible={false}
          color={homeColors.text}
          name={icon}
          size={22}
        />
        <AppText
          accessibilityRole="header"
          style={styles.title}
          variant="headline"
        >
          {title}
        </AppText>
      </View>
      {action && onAction ? (
        <Pressable
          accessibilityLabel={action}
          accessibilityRole="button"
          onPress={onAction}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <AppText style={styles.actionLabel} variant="footnote">
            {action}
          </AppText>
          <Ionicons
            accessible={false}
            color={homeColors.secondaryText}
            name="chevron-forward"
            size={14}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: homeColors.text, flexShrink: 1 },
  action: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexShrink: 1,
    maxWidth: '46%',
    gap: 2,
  },
  actionLabel: {
    color: homeColors.secondaryText,
    flexShrink: 1,
    textAlign: 'right',
  },
  pressed: { opacity: 0.65 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { radius, spacing } from '@/theme';
import { homeColors } from '@/theme/home-and-tabs';

import { AppButton } from './app-button';
import { AppText } from './app-text';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

type EmptyStateProps = {
  body: string;
  icon: IoniconName;
  title: string;
  actionLabel?: string;
  onActionPress?: () => void;
};

export function EmptyState({
  body,
  icon,
  title,
  actionLabel,
  onActionPress,
}: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <View style={styles.iconWrap}>
        <Ionicons
          accessible={false}
          color={homeColors.controlSecondaryText}
          name={icon}
          size={28}
        />
      </View>
      <AppText
        accessibilityRole="header"
        style={styles.centerText}
        variant="headline"
      >
        {title}
      </AppText>
      <AppText style={styles.body} tone="secondary">
        {body}
      </AppText>
      {actionLabel && onActionPress ? (
        <AppButton
          label={actionLabel}
          onPress={onActionPress}
          style={styles.button}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    flexGrow: 1,
    paddingVertical: 16,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  iconWrap: {
    width: 64,
    height: 64,
    alignItems: 'center',
    backgroundColor: homeColors.neutral,
    borderRadius: radius.full,
    justifyContent: 'center',
    marginBottom: 14,
  },
  centerText: {
    color: homeColors.text,
    fontSize: 17,
    lineHeight: 23,
    textAlign: 'center',
  },
  body: {
    color: homeColors.secondaryText,
    fontSize: 14,
    lineHeight: 21,
    maxWidth: 310,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  button: {
    backgroundColor: homeColors.controlText,
    paddingVertical: 10,
    marginTop: 20,
  },
});

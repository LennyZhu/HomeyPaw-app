import type { ReactElement } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { homeColors } from '@/theme/home-and-tabs';

import { AppButton } from './app-button';
import { AppText } from './app-text';

type Action = {
  label: string;
  onPress: () => void;
  loading?: boolean;
};

type Props = {
  title: string;
  body: string;
  primary: Action;
  secondary?: Action;
  icon?: ReactElement;
};

// The root error boundary can render before app providers are available.
export function AppStatusMessage({
  title,
  body,
  primary,
  secondary,
  icon,
}: Props) {
  return (
    <View style={styles.content}>
      {icon ?? (
        <Image
          accessible={false}
          source={require('@/assets/branding/homeypaw-mark-transparent.png')}
          resizeMode="contain"
          style={styles.mark}
        />
      )}
      <AppText
        accessibilityRole="header"
        style={[styles.title, icon && styles.compactTitle]}
      >
        {title}
      </AppText>
      <AppText style={styles.body}>{body}</AppText>
      <View style={styles.actions}>
        <AppButton {...primary} style={styles.primary} />
        {secondary ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={secondary.label}
            accessibilityState={{
              busy: !!secondary.loading,
              disabled: !!secondary.loading,
            }}
            disabled={secondary.loading}
            onPress={secondary.onPress}
            style={({ pressed }) => [
              styles.secondary,
              pressed && styles.pressed,
            ]}
          >
            {secondary.loading ? (
              <ActivityIndicator color={homeColors.controlText} />
            ) : (
              <AppText style={styles.secondaryText}>{secondary.label}</AppText>
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
  },
  mark: { width: 68, height: 68 },
  title: {
    marginTop: 16,
    fontSize: 26,
    lineHeight: 34,
    fontWeight: '700',
    textAlign: 'center',
    color: homeColors.text,
  },
  compactTitle: { fontSize: 21, lineHeight: 28, fontWeight: '600' },
  body: {
    marginTop: 10,
    fontSize: 15,
    lineHeight: 23,
    textAlign: 'center',
    color: homeColors.secondaryText,
  },
  actions: { marginTop: 26, alignSelf: 'stretch', gap: 6 },
  primary: {
    backgroundColor: homeColors.controlText,
    minHeight: 52,
    paddingVertical: 12,
  },
  secondary: {
    minHeight: 46,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
    color: homeColors.controlSecondaryText,
    textAlign: 'center',
  },
  pressed: { opacity: 0.6 },
});

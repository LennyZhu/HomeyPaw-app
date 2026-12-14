import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import {
  contentStyles,
  useContentLayout,
} from '@/components/content-container';
import { modalSupportedOrientations } from '@/config/orientation';
import { homeColors } from '@/theme/home-and-tabs';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export type PostComposerAction = {
  destructive?: boolean;
  icon: IoniconName;
  label: string;
  onPress: () => void;
};

type Props = {
  actions: PostComposerAction[];
  onCancel: () => void;
  title: string;
  visible: boolean;
};

export function PostComposerActionModal({
  actions,
  onCancel,
  title,
  visible,
}: Props) {
  const { t } = useTranslation();
  const { isWide } = useContentLayout('modal');

  return (
    <Modal
      animationType="fade"
      onRequestClose={onCancel}
      supportedOrientations={modalSupportedOrientations}
      transparent
      visible={visible}
    >
      <SafeAreaProvider style={styles.overlay}>
        <Pressable
          accessible={false}
          onPress={onCancel}
          style={StyleSheet.absoluteFill}
        />
        <SafeAreaView
          pointerEvents="box-none"
          style={[styles.viewport, isWide && styles.wide]}
        >
          <View
            style={styles.sheet}
            accessibilityViewIsModal
            onAccessibilityEscape={onCancel}
          >
            <ScrollView bounces={false} contentContainerStyle={styles.content}>
              <AppText accessibilityRole="header" style={styles.title}>
                {title}
              </AppText>
              <View style={styles.actions}>
                {actions.map((action, index) => (
                  <Pressable
                    accessibilityLabel={action.label}
                    accessibilityRole="button"
                    key={action.label}
                    onPress={() => {
                      onCancel();
                      action.onPress();
                    }}
                    style={({ pressed }) => [
                      styles.action,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      accessible={false}
                      color={
                        action.destructive ? homeColors.danger : homeColors.text
                      }
                      name={action.icon}
                      size={22}
                    />
                    <View style={[styles.copy, index > 0 && styles.divider]}>
                      <AppText
                        style={[
                          styles.actionLabel,
                          action.destructive && styles.destructiveLabel,
                        ]}
                      >
                        {action.label}
                      </AppText>
                    </View>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              onPress={onCancel}
              style={({ pressed }) => [
                styles.cancelAction,
                pressed && styles.pressed,
              ]}
            >
              <AppText style={styles.cancelLabel}>{t('common.cancel')}</AppText>
            </Pressable>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.32)' },
  viewport: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  wide: { justifyContent: 'center', paddingHorizontal: 20 },
  sheet: {
    ...contentStyles.modal,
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
  actions: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  action: {
    minHeight: 56,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
  },
  copy: {
    flex: 1,
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: 12,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeColors.border,
  },
  actionLabel: { color: homeColors.text, fontSize: 16, lineHeight: 22 },
  destructiveLabel: { color: homeColors.danger },
  cancelAction: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  cancelLabel: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: homeColors.controlText,
    textAlign: 'center',
  },
  pressed: { opacity: 0.55 },
});

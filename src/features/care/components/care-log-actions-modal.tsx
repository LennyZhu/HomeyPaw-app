import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import {
  contentStyles,
  useContentLayout,
} from '@/components/content-container';
import { modalSupportedOrientations } from '@/config/orientation';
import { homeColors } from '@/theme/home-and-tabs';

type Props = {
  canDelete: boolean;
  canEdit: boolean;
  onCancel: () => void;
  onDelete: () => void;
  onEdit: () => void;
  visible: boolean;
};

export function CareLogActionsModal({
  canDelete,
  canEdit,
  onCancel,
  onDelete,
  onEdit,
  visible,
}: Props) {
  const { t } = useTranslation();
  const { isWide } = useContentLayout('modal');

  return (
    <Modal
      animationType={isWide ? 'fade' : 'slide'}
      onRequestClose={onCancel}
      supportedOrientations={modalSupportedOrientations}
      transparent
      visible={visible}
    >
      <Pressable
        accessible={false}
        onPress={onCancel}
        style={[styles.overlay, isWide && styles.overlayWide]}
      >
        <View style={styles.safeArea}>
          <Pressable
            accessibilityViewIsModal
            accessible={false}
            onPress={(event) => event.stopPropagation()}
            onAccessibilityEscape={onCancel}
            style={[styles.sheet, isWide && styles.wide]}
          >
            <AppText
              accessibilityRole="header"
              style={styles.title}
              variant="headline"
            >
              {t('care.history.actions.title')}
            </AppText>
            <ScrollView style={styles.actions} bounces={false}>
              {canEdit ? (
                <ActionRow
                  icon="create-outline"
                  label={t('care.history.actions.edit')}
                  onPress={onEdit}
                />
              ) : null}
              {canDelete ? (
                <ActionRow
                  destructive
                  icon="trash-outline"
                  label={t('care.history.actions.delete')}
                  onPress={onDelete}
                />
              ) : null}
              <ActionRow
                cancel
                icon="close-outline"
                label={t('common.cancel')}
                onPress={onCancel}
              />
            </ScrollView>
            <SafeAreaView edges={isWide ? [] : ['bottom']} />
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

function ActionRow({
  cancel = false,
  destructive = false,
  icon,
  label,
  onPress,
}: {
  cancel?: boolean;
  destructive?: boolean;
  icon: 'close-outline' | 'create-outline' | 'trash-outline';
  label: string;
  onPress: () => void;
}) {
  const color = destructive ? homeColors.danger : homeColors.text;

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        cancel && styles.cancelAction,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons color={color} name={icon} size={22} />
      <AppText style={[styles.actionLabel, { color }]}>{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(22,20,18,0.30)',
    justifyContent: 'flex-end',
  },
  overlayWide: {
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  safeArea: { ...contentStyles.modal, maxHeight: '90%' },
  sheet: {
    flexShrink: 1,
    backgroundColor: homeColors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  wide: { borderRadius: 20 },
  title: {
    color: homeColors.text,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    paddingBottom: 14,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  actions: {
    borderTopColor: homeColors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  action: {
    minHeight: 56,
    alignItems: 'center',
    borderBottomColor: homeColors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  cancelAction: {
    backgroundColor: homeColors.surface,
    borderBottomWidth: 0,
  },
  actionLabel: { flex: 1, fontSize: 16, lineHeight: 22 },
  pressed: { opacity: 0.62 },
});

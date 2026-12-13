import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import {
  contentStyles,
  useContentLayout,
} from '@/components/content-container';
import { modalSupportedOrientations } from '@/config/orientation';
import { lightColors, spacing } from '@/theme';
import { homeColors } from '@/theme/home-and-tabs';

type Props = {
  canAddPet: boolean;
  canCreateOrJoinFamily: boolean;
  onAddPet: () => void;
  onCancel: () => void;
  onCreateFamily: () => void;
  onJoinFamily: () => void;
  visible: boolean;
};

export function PetsCreateActionsModal({
  canAddPet,
  canCreateOrJoinFamily,
  onAddPet,
  onCancel,
  onCreateFamily,
  onJoinFamily,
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
            style={styles.sheet}
          >
            <AppText
              accessibilityRole="header"
              style={styles.title}
              variant="headline"
            >
              {t('pets.list.actionsTitle')}
            </AppText>
            <View style={styles.actions}>
              {canAddPet ? (
                <ActionRow
                  icon="paw-outline"
                  label={t('pets.list.addPet')}
                  onPress={onAddPet}
                />
              ) : null}
              {canCreateOrJoinFamily ? (
                <ActionRow
                  icon="people-outline"
                  label={t('family.create.action')}
                  onPress={onCreateFamily}
                />
              ) : null}
              {canCreateOrJoinFamily ? (
                <ActionRow
                  icon="person-add-outline"
                  label={t('pets.list.joinFamily')}
                  onPress={onJoinFamily}
                />
              ) : null}
              <ActionRow
                cancel
                icon="close-outline"
                label={t('common.cancel')}
                onPress={onCancel}
              />
            </View>
            <SafeAreaView edges={isWide ? [] : ['bottom']} />
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

function ActionRow({
  cancel = false,
  icon,
  label,
  onPress,
}: {
  cancel?: boolean;
  icon:
    'close-outline' | 'paw-outline' | 'people-outline' | 'person-add-outline';
  label: string;
  onPress: () => void;
}) {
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
      <Ionicons
        accessible={false}
        color={homeColors.controlText}
        name={icon}
        size={22}
      />
      <AppText style={styles.actionLabel}>{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: lightColors.overlay,
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
  },
  overlayWide: {
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  safeArea: { ...contentStyles.modal },
  sheet: {
    backgroundColor: homeColors.surface,
    borderRadius: 20,
    overflow: 'hidden',
  },
  title: {
    color: homeColors.text,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '600',
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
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
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  actionLabel: { flex: 1, color: homeColors.text, fontSize: 16 },
  cancelAction: {
    backgroundColor: homeColors.background,
    borderBottomWidth: 0,
  },
  pressed: { opacity: 0.62 },
});

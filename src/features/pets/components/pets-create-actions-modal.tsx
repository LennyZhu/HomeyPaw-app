import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import {
  contentStyles,
  useContentLayout,
} from '@/components/content-container';
import { ModalScreen } from '@/components/modal-screen';
import { modalSupportedOrientations } from '@/config/orientation';
import { homeColors } from '@/theme/home-and-tabs';

import { PetChoicePanel, petChoiceStyles as sheet } from './pet-choice-panel';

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
      <ModalScreen
        scroll={false}
        style={sheet.overlay}
        contentContainerStyle={sheet.viewport}
      >
        <Pressable
          accessible={false}
          onPress={onCancel}
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="box-none"
          style={[styles.container, isWide && sheet.wide]}
        >
          <PetChoicePanel
            title={t('pets.list.actionsTitle')}
            cancelLabel={t('common.cancel')}
            onClose={onCancel}
          >
            {canAddPet || canCreateOrJoinFamily ? (
              <View style={sheet.group}>
                {canAddPet ? (
                  <ActionRow
                    icon="paw-outline"
                    label={t('pets.list.addPet')}
                    onPress={onAddPet}
                  />
                ) : null}
                {canCreateOrJoinFamily ? (
                  <>
                    <ActionRow
                      divider={canAddPet}
                      icon="people-outline"
                      label={t('family.create.action')}
                      onPress={onCreateFamily}
                    />
                    <ActionRow
                      divider
                      icon="person-add-outline"
                      label={t('pets.list.joinFamily')}
                      onPress={onJoinFamily}
                    />
                  </>
                ) : null}
              </View>
            ) : null}
          </PetChoicePanel>
        </View>
      </ModalScreen>
    </Modal>
  );
}

function ActionRow({
  divider = false,
  icon,
  label,
  onPress,
}: {
  divider?: boolean;
  icon: 'paw-outline' | 'people-outline' | 'person-add-outline';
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
        divider && sheet.divider,
        pressed && sheet.pressed,
      ]}
    >
      <Ionicons
        accessible={false}
        color={homeColors.controlText}
        name={icon}
        size={22}
      />
      <AppText style={styles.actionLabel}>{label}</AppText>
      <Ionicons
        accessible={false}
        color={homeColors.secondaryText}
        name="chevron-forward"
        size={16}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { ...contentStyles.modal, ...sheet.placement, flex: 1 },
  action: {
    minHeight: 56,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 12,
  },
  actionLabel: {
    flex: 1,
    color: homeColors.text,
    fontSize: 16,
    lineHeight: 23,
  },
});

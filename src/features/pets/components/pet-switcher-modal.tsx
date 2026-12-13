import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import {
  contentStyles,
  useContentLayout,
} from '@/components/content-container';
import { ModalScreen } from '@/components/modal-screen';
import { modalSupportedOrientations } from '@/config/orientation';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';
import type { Pet } from '@/types/database';

import { getPetSummaryLabel } from '../pet-display';
import { PetAvatar } from './pet-avatar';
import { PetChoicePanel, petChoiceStyles as sheet } from './pet-choice-panel';

type PetSwitcherModalProps = {
  currentPetId: string | null;
  canAddPet: boolean;
  onAddPet: () => void;
  onClose: () => void;
  onSelectPet: (petId: string) => void;
  pets: Pet[];
  visible: boolean;
};

export function PetSwitcherModal({
  currentPetId,
  canAddPet,
  onAddPet,
  onClose,
  onSelectPet,
  pets,
  visible,
}: PetSwitcherModalProps) {
  const { t } = useTranslation();
  const { isWide } = useContentLayout('modal');
  const title = t('pets.switcher.title');
  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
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
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="box-none"
          style={[styles.placement, isWide && sheet.wide]}
        >
          <PetChoicePanel
            title={title}
            cancelLabel={t('common.cancel')}
            onClose={onClose}
          >
            {pets.length > 0 ? (
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel={title}
                style={sheet.group}
              >
                {pets.map((pet, index) => {
                  const selected = pet.id === currentPetId;
                  const summary = getPetSummaryLabel(pet, t);
                  return (
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityLabel={[pet.name, summary]
                        .filter(Boolean)
                        .join(', ')}
                      accessibilityState={{ checked: selected }}
                      key={pet.id}
                      onPress={() => onSelectPet(pet.id)}
                      style={({ pressed }) => [
                        styles.row,
                        pressed && sheet.pressed,
                      ]}
                    >
                      <PetAvatar
                        accessibilityLabel={t('pets.avatar.accessibility', {
                          name: pet.name,
                        })}
                        avatarPath={pet.avatar_path}
                        name={pet.name}
                        fallbackColors={journalAvatarColors}
                        size={48}
                      />
                      <View
                        style={[styles.details, index > 0 && sheet.divider]}
                      >
                        <View style={styles.copy}>
                          <AppText style={styles.name}>{pet.name}</AppText>
                          {summary ? (
                            <AppText style={styles.summary}>{summary}</AppText>
                          ) : null}
                        </View>
                        <View style={styles.indicator}>
                          {selected ? (
                            <Ionicons
                              accessible={false}
                              color={homeColors.controlText}
                              name="checkmark"
                              size={23}
                            />
                          ) : null}
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <AppText style={styles.summary}>{t('pets.empty.title')}</AppText>
            )}
            {canAddPet ? (
              <AppButton
                icon={
                  <Ionicons
                    accessible={false}
                    color={homeColors.surface}
                    name="add"
                    size={21}
                  />
                }
                label={t('pets.switcher.add')}
                onPress={onAddPet}
                style={styles.addButton}
              />
            ) : null}
          </PetChoicePanel>
        </View>
      </ModalScreen>
    </Modal>
  );
}

const styles = StyleSheet.create({
  placement: { ...sheet.placement, ...contentStyles.modal, flex: 1 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  details: {
    flex: 1,
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  name: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: homeColors.text,
  },
  summary: { fontSize: 14, lineHeight: 20, color: homeColors.secondaryText },
  indicator: { width: 24, alignItems: 'center' },
  addButton: {
    backgroundColor: homeColors.controlText,
    minHeight: 50,
    paddingVertical: 10,
  },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppStatusMessage } from '@/components/app-status-message';
import { ModalScreen } from '@/components/modal-screen';
import { modalSupportedOrientations } from '@/config/orientation';
import { homeColors } from '@/theme/home-and-tabs';

type FamilyPushPermissionPromptProps = {
  onEnable: () => void;
  onLater: () => void;
  visible: boolean;
};

export function FamilyPushPermissionPrompt({
  onEnable,
  onLater,
  visible,
}: FamilyPushPermissionPromptProps) {
  const { t } = useTranslation();
  return (
    <Modal
      animationType="fade"
      onRequestClose={onLater}
      presentationStyle="overFullScreen"
      supportedOrientations={modalSupportedOrientations}
      transparent
      visible={visible}
    >
      <ModalScreen
        scroll={false}
        style={styles.backdrop}
        contentContainerStyle={styles.viewport}
      >
        <View
          accessibilityViewIsModal
          onAccessibilityEscape={onLater}
          style={styles.card}
        >
          <ScrollView bounces={false} contentContainerStyle={styles.content}>
            <AppStatusMessage
              icon={
                <View style={styles.iconSurface}>
                  <Ionicons
                    accessible={false}
                    color={homeColors.text}
                    name="notifications-outline"
                    size={28}
                  />
                </View>
              }
              title={t('familyPush.permission.title')}
              body={t('familyPush.permission.body')}
              primary={{
                label: t('familyPush.permission.enable'),
                onPress: onEnable,
              }}
              secondary={{
                label: t('familyPush.permission.later'),
                onPress: onLater,
              }}
            />
          </ScrollView>
        </View>
      </ModalScreen>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(0,0,0,0.32)' },
  viewport: {
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  card: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 380,
    maxHeight: '100%',
    borderRadius: 26,
    backgroundColor: homeColors.surface,
    overflow: 'hidden',
  },
  content: { paddingHorizontal: 24, paddingTop: 28, paddingBottom: 12 },
  iconSurface: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: homeColors.controlSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

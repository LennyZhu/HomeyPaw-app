import { ModalScreen } from '@/components/modal-screen';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { IconButton } from '@/components/icon-button';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { spacing } from '@/theme';
import { journalAvatarColors } from '@/theme/home-and-tabs';
import { chatColors } from '../chat-colors';
import type { ChatMemberSummary } from '../chat-queries';

type ChatMembersModalProps = {
  members: ChatMemberSummary[];
  onClose: () => void;
  visible: boolean;
};

export function ChatMembersModal({
  members,
  onClose,
  visible,
}: ChatMembersModalProps) {
  const { t } = useTranslation();

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="pageSheet"
      visible={visible}
    >
      <ModalScreen
        style={styles.surface}
        contentContainerStyle={styles.container}
      >
        <View style={styles.header}>
          <View style={styles.headingCopy}>
            <AppText
              style={styles.text}
              accessibilityRole="header"
              variant="title2"
            >
              {t('chat.live.members.title')}
            </AppText>
            <AppText style={styles.muted} tone="secondary" variant="footnote">
              {t('chat.live.members.body', {
                count: members.length,
              })}
            </AppText>
          </View>
          <IconButton
            accessibilityLabel={t('common.close')}
            style={styles.close}
            color={chatColors.text}
            icon="close"
            onPress={onClose}
          />
        </View>

        <View style={styles.list}>
          {members.map((member) => (
            <View key={member.userId} style={styles.memberRow}>
              <Avatar
                accessibilityLabel={t('chat.live.accessibility.memberAvatar', {
                  name: member.displayName,
                })}
                fallbackColors={journalAvatarColors}
                name={member.displayName}
                size={40}
                source={createStorageImageSource(
                  profileAvatarBucket,
                  member.avatarPath ?? '',
                  member.avatarUrl,
                )}
              />
              <View style={styles.memberCopy}>
                <AppText style={styles.text} variant="headline">
                  {member.displayName}
                </AppText>
                <AppText
                  style={styles.muted}
                  tone="secondary"
                  variant="footnote"
                >
                  {member.role === 'owner'
                    ? t('chat.live.members.owner')
                    : t('chat.live.members.member')}
                </AppText>
              </View>
              {member.role === 'owner' ? (
                <Ionicons
                  color={chatColors.accent}
                  name="shield-checkmark-outline"
                  size={19}
                />
              ) : null}
            </View>
          ))}
        </View>
      </ModalScreen>
    </Modal>
  );
}

const styles = StyleSheet.create({
  surface: { backgroundColor: chatColors.surface },
  muted: { color: chatColors.muted },
  text: { color: chatColors.text },
  container: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
  },
  headingCopy: { flex: 1, gap: spacing.xs },
  list: { paddingBottom: spacing.huge, paddingTop: spacing.xl },
  memberRow: {
    minHeight: 66,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderBottomColor: chatColors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: spacing.md,
  },
  memberCopy: { flex: 1, gap: 2 },
  close: { backgroundColor: 'transparent' },
});

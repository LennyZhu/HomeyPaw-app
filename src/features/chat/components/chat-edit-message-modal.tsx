import { useState } from 'react';
import { Modal, StyleSheet, TextInput, View } from 'react-native';
import { ModalScreen } from '@/components/modal-screen';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { radius, spacing, typography } from '@/theme';

import { chatColors } from '../chat-colors';
import type { ChatListMessage } from '../chat-queries';

const messageLimit = 2000;

type ChatEditMessageModalProps = {
  error: boolean;
  isSaving: boolean;
  message: ChatListMessage;
  onClose: () => void;
  onSave: (body: string) => void;
};

export function ChatEditMessageModal({
  error,
  isSaving,
  message,
  onClose,
  onSave,
}: ChatEditMessageModalProps) {
  const { t } = useTranslation();
  const [body, setBody] = useState(message.body);
  const normalizedBody = body.trim();
  const canSave =
    !isSaving && normalizedBody.length > 0 && normalizedBody !== message.body;

  return (
    <Modal
      animationType="slide"
      onRequestClose={() => {
        if (!isSaving) onClose();
      }}
      presentationStyle="pageSheet"
      visible
    >
      <ModalScreen
        style={styles.surface}
        contentContainerStyle={styles.container}
      >
        <View style={styles.header}>
          <AppText
            style={styles.text}
            accessibilityRole="header"
            variant="title2"
          >
            {t('chat.live.edit.title')}
          </AppText>
          <AppText style={styles.muted} tone="secondary" variant="footnote">
            {t('chat.live.edit.body')}
          </AppText>
        </View>

        <TextInput
          accessibilityLabel={t('chat.live.edit.inputLabel')}
          autoFocus
          editable={!isSaving}
          maxLength={messageLimit}
          multiline
          onChangeText={setBody}
          style={styles.input}
          textAlignVertical="top"
          value={body}
        />

        <AppText
          accessibilityLiveRegion="polite"
          style={[styles.characterCount, !error && styles.muted]}
          tone={error ? 'error' : 'tertiary'}
          variant="caption"
        >
          {error
            ? t('chat.live.edit.failed')
            : t('chat.live.edit.charactersRemaining', {
                count: messageLimit - body.length,
              })}
        </AppText>

        <View style={styles.actions}>
          <AppButton
            disabled={isSaving}
            label={t('common.cancel')}
            onPress={onClose}
            style={[styles.action, styles.cancel]}
            variant="secondary"
          />
          <AppButton
            disabled={!canSave}
            label={t('chat.live.edit.save')}
            loading={isSaving}
            onPress={() => onSave(normalizedBody)}
            style={styles.action}
          />
        </View>
      </ModalScreen>
    </Modal>
  );
}

const styles = StyleSheet.create({
  surface: { backgroundColor: chatColors.canvas },
  muted: { color: chatColors.muted },
  text: { color: chatColors.text },
  container: {
    paddingTop: spacing.xl,
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  header: { gap: spacing.xs },
  input: {
    minHeight: 144,
    backgroundColor: chatColors.surface,
    borderColor: chatColors.border,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    color: chatColors.text,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    padding: spacing.lg,
  },
  characterCount: { textAlign: 'right', marginTop: -4 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1, backgroundColor: chatColors.action },
  cancel: { backgroundColor: chatColors.surface },
});

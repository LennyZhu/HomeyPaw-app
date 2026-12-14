import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { chatColors } from '../chat-colors';

const messageLimit = 2000;

type ProductionChatComposerProps = {
  disabled?: boolean;
  onSend: (body: string) => boolean;
};

export function ProductionChatComposer({
  disabled = false,
  onSend,
}: ProductionChatComposerProps) {
  const { t } = useTranslation();

  const [draft, setDraft] = useState('');
  const trimmedDraft = draft.trim();
  const canSend = !disabled && trimmedDraft.length > 0;

  const send = () => {
    if (!canSend) return;
    if (onSend(trimmedDraft)) setDraft('');
  };

  return (
    // The navigator reserves the bar and bottom inset. Screen handles the keyboard.
    <View style={styles.container}>
      <View style={styles.field}>
        <View style={styles.inputWrap}>
          <TextInput
            accessibilityLabel={t('chat.live.composer.inputLabel')}
            editable={!disabled}
            maxLength={messageLimit}
            multiline
            onChangeText={setDraft}
            onSubmitEditing={send}
            submitBehavior="newline"
            placeholder={t('chat.live.composer.placeholder')}
            placeholderTextColor={chatColors.muted}
            returnKeyType="default"
            scrollEnabled
            style={styles.input}
            textAlignVertical="center"
            value={draft}
          />
          {draft.length >= 1800 ? (
            <AppText
              accessibilityLabel={t('chat.live.composer.charactersRemaining', {
                count: messageLimit - draft.length,
              })}
              accessibilityLiveRegion="polite"
              style={styles.characterCount}
              tone="tertiary"
              variant="caption"
            >
              {draft.length}/{messageLimit}
            </AppText>
          ) : null}
        </View>

        <Pressable
          accessibilityLabel={t('chat.live.composer.send')}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={send}
          style={({ pressed }) => [
            styles.sendButton,
            pressed && canSend && styles.sendPressed,
          ]}
        >
          <View style={[styles.arrow, !canSend && styles.sendDisabled]}>
            <Ionicons
              color={canSend ? chatColors.surface : chatColors.muted}
              name="arrow-up"
              size={21}
            />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: chatColors.canvas,
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 10,
  },
  field: {
    alignItems: 'flex-end',
    backgroundColor: chatColors.surface,
    borderRadius: 22,
    flexDirection: 'row',
  },
  inputWrap: { flex: 1 },
  input: {
    minHeight: 44,
    maxHeight: 154,
    color: chatColors.text,
    fontSize: 16,
    lineHeight: 22,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 11,
  },
  characterCount: {
    marginBottom: 8,
    color: chatColors.muted,
    textAlign: 'right',
  },
  sendButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: chatColors.accent,
  },
  sendDisabled: { backgroundColor: chatColors.inactive },
  sendPressed: { opacity: 0.72, transform: [{ scale: 0.96 }] },
});

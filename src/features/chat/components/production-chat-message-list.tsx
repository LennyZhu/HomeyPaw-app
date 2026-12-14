import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewToken,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import {
  contentStyles,
  useContentLayout,
} from '@/components/content-container';
import { modalSupportedOrientations } from '@/config/orientation';
import { resolveHistoricalActorDisplayName } from '@/features/family/historical-actor';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { lightColors, radius, spacing } from '@/theme';

import {
  formatChatDateLabel,
  formatChatTime,
  getChatDateOnly,
} from '../chat-date';
import { chatColors } from '../chat-colors';
import { isChatMessageConsecutive } from '../chat-message-grouping';
import type { ChatListMessage, ChatMemberSummary } from '../chat-queries';

type ProductionChatMessageListProps = {
  canModerate: boolean;
  currentUserId: string;
  hasEarlier: boolean;
  earlierFailed: boolean;
  isChatActive: boolean;
  isLoadingEarlier: boolean;
  members: ChatMemberSummary[];
  messages: ChatListMessage[];
  onDelete: (message: ChatListMessage) => void;
  onEdit: (message: ChatListMessage) => void;
  onLoadEarlier: () => void;
  onRetry: (message: ChatListMessage) => void;
  onVisibleMessageChange: (messageId: string) => void;
};

const CHAT_VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 60,
  minimumViewTime: 250,
};

export function ProductionChatMessageList({
  isChatActive,
  earlierFailed,
  canModerate,
  currentUserId,
  hasEarlier,
  isLoadingEarlier,
  members,
  messages,
  onDelete,
  onEdit,
  onLoadEarlier,
  onRetry,
  onVisibleMessageChange,
}: ProductionChatMessageListProps) {
  const listRef = useRef<FlatList<ChatListMessage>>(null);
  const followLatest = useRef(true);
  const latest = messages.at(-1);

  // Resizing the keyboard or composer should preserve the reader’s scroll intent.
  const finishScroll = ({
    nativeEvent,
  }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    followLatest.current =
      contentSize.height - layoutMeasurement.height - contentOffset.y <= 44;
  };
  const followIfNeeded = useCallback(() => {
    if (isChatActive && followLatest.current) {
      listRef.current?.scrollToEnd({ animated: false });
    }
  }, [isChatActive]);
  useEffect(() => {
    if (
      latest?.deliveryState === 'sending' &&
      latest.sender_id === currentUserId
    ) {
      followLatest.current = true;
    }
    followIfNeeded();
  }, [
    currentUserId,
    latest?.id,
    latest?.deliveryState,
    latest?.sender_id,
    followIfNeeded,
  ]);

  const { i18n, t } = useTranslation();
  const [actionTarget, setActionTarget] = useState<ChatListMessage | null>(
    null,
  );
  const onVisibleMessageChangeRef = useRef(onVisibleMessageChange);
  const lastVisibleMessageIdRef = useRef<string | null>(null);
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<ChatListMessage>[] }) => {
      const visibleMessages = viewableItems
        .map((token) => token.item)
        .filter((message) => !message.optimistic)
        .sort((left, right) => {
          const timestamp = left.created_at.localeCompare(right.created_at);
          return timestamp || left.id.localeCompare(right.id);
        });
      const latestVisible = visibleMessages.at(-1);
      if (
        latestVisible &&
        latestVisible.id !== lastVisibleMessageIdRef.current
      ) {
        lastVisibleMessageIdRef.current = latestVisible.id;
        onVisibleMessageChangeRef.current(latestVisible.id);
      }
    },
    [],
  );
  const memberById = new Map(members.map((member) => [member.userId, member]));

  useEffect(() => {
    onVisibleMessageChangeRef.current = onVisibleMessageChange;
  }, [onVisibleMessageChange]);

  const confirmDelete = (message: ChatListMessage) => {
    if (Platform.OS === 'web') {
      if (globalThis.confirm(t('chat.live.delete.confirmBody'))) {
        onDelete(message);
      }
      return;
    }

    Alert.alert(
      t('chat.live.delete.confirmTitle'),
      t('chat.live.delete.confirmBody'),
      [
        { style: 'cancel', text: t('common.cancel') },
        {
          onPress: () => onDelete(message),
          style: 'destructive',
          text: t('chat.live.delete.action'),
        },
      ],
    );
  };

  const requestAction = (message: ChatListMessage) => {
    if (message.deliveryState === 'failed') {
      onRetry(message);
      return;
    }

    const canDelete =
      !message.optimistic &&
      (canModerate || message.sender_id === currentUserId);
    const canEdit = !message.optimistic && message.sender_id === currentUserId;
    if (canDelete || canEdit) setActionTarget(message);
  };

  const targetCanEdit = Boolean(
    actionTarget &&
    !actionTarget.optimistic &&
    actionTarget.sender_id === currentUserId,
  );
  const targetCanDelete = Boolean(
    actionTarget &&
    !actionTarget.optimistic &&
    (canModerate || actionTarget.sender_id === currentUserId),
  );

  return (
    <>
      <FlatList
        accessibilityLabel={t('chat.live.accessibility.messageList')}
        contentContainerStyle={styles.listContent}
        data={messages}
        initialNumToRender={24}
        keyExtractor={(item) => item.id}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          hasEarlier ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ busy: isLoadingEarlier }}
              disabled={isLoadingEarlier}
              onPress={() => {
                followLatest.current = false;
                onLoadEarlier();
              }}
              style={({ pressed }) => [
                styles.loadEarlier,
                pressed && styles.pressed,
              ]}
            >
              {isLoadingEarlier ? (
                <ActivityIndicator color={chatColors.muted} size="small" />
              ) : (
                <Ionicons
                  color={chatColors.muted}
                  name="chevron-up"
                  size={17}
                />
              )}
              <AppText
                style={styles.historyLabel}
                tone="secondary"
                variant="footnote"
              >
                {earlierFailed && !isLoadingEarlier
                  ? t('chat.live.retryEarlier')
                  : t('chat.live.loadEarlier')}
              </AppText>
            </Pressable>
          ) : null
        }
        maxToRenderPerBatch={16}
        ref={listRef}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        onLayout={followIfNeeded}
        onContentSizeChange={followIfNeeded}
        onScrollBeginDrag={() => {
          followLatest.current = false;
        }}
        onMomentumScrollBegin={() => {
          followLatest.current = false;
        }}
        onScrollEndDrag={finishScroll}
        onMomentumScrollEnd={finishScroll}
        renderItem={({ index, item }) => {
          const previous = messages[index - 1];
          const startsDate =
            !previous ||
            getChatDateOnly(item.created_at) !==
              getChatDateOnly(previous.created_at);
          const consecutive = isChatMessageConsecutive(item, previous);
          const next = messages[index + 1];
          const continues = next && isChatMessageConsecutive(next, item);
          const isOwn = item.sender_id === currentUserId;
          const member = item.sender_id
            ? memberById.get(item.sender_id)
            : undefined;
          const authorName = isOwn
            ? t('chat.live.accessibility.you')
            : resolveHistoricalActorDisplayName({
                actorId: item.sender_id,
                displayName: member?.displayName,
                t,
              });
          const time = formatChatTime(item.created_at, i18n.language);
          const canDelete = !item.optimistic && (isOwn || canModerate);
          const canEdit = !item.optimistic && isOwn;
          const canRetry = item.deliveryState === 'failed';
          const status = canRetry
            ? t('chat.live.sendFailed')
            : item.deliveryState === 'sending'
              ? t('chat.live.sending')
              : null;
          const actions = [
            ...(canRetry
              ? [{ label: t('chat.live.retry'), name: 'activate' as const }]
              : []),
            ...(canDelete
              ? [
                  {
                    label: t('chat.live.delete.action'),
                    name: 'delete' as const,
                  },
                ]
              : []),
            ...(canEdit
              ? [{ label: t('chat.live.edit.action'), name: 'edit' as const }]
              : []),
          ];

          return (
            <View>
              {startsDate ? (
                <View style={styles.dateDivider}>
                  <AppText
                    style={styles.dateLabel}
                    tone="tertiary"
                    variant="caption"
                  >
                    {formatChatDateLabel(item.created_at, i18n.language, t)}
                  </AppText>
                </View>
              ) : null}

              <View
                style={[
                  styles.messageRow,
                  isOwn ? styles.ownRow : styles.otherRow,
                  consecutive && styles.consecutiveRow,
                ]}
              >
                {!isOwn ? (
                  consecutive ? (
                    <View style={styles.avatarSpacer} />
                  ) : (
                    <Avatar
                      accessibilityLabel={t(
                        'chat.live.accessibility.memberAvatar',
                        { name: authorName },
                      )}
                      fallbackColors={chatColors.avatar}
                      name={authorName}
                      size={34}
                      source={createStorageImageSource(
                        profileAvatarBucket,
                        member?.avatarPath ?? '',
                        member?.avatarUrl,
                      )}
                    />
                  )
                ) : null}

                <Pressable
                  accessible
                  accessibilityActions={actions}
                  accessibilityHint={
                    canRetry
                      ? t('chat.live.accessibility.retryHint')
                      : canEdit || canDelete
                        ? t('chat.live.accessibility.actionsHint')
                        : undefined
                  }
                  accessibilityLabel={[authorName, item.body, time, status]
                    .filter(Boolean)
                    .join(', ')}
                  accessibilityRole={
                    canRetry || canEdit || canDelete ? 'button' : 'text'
                  }
                  delayLongPress={420}
                  onAccessibilityAction={(event) => {
                    if (
                      event.nativeEvent.actionName === 'activate' &&
                      canRetry
                    ) {
                      onRetry(item);
                    }
                    if (
                      event.nativeEvent.actionName === 'delete' &&
                      canDelete
                    ) {
                      confirmDelete(item);
                    }
                    if (event.nativeEvent.actionName === 'edit' && canEdit) {
                      onEdit(item);
                    }
                  }}
                  onLongPress={() => {
                    if (canEdit || canDelete) {
                      void Haptics.selectionAsync().catch(() => undefined);
                    }
                    requestAction(item);
                  }}
                  onPress={canRetry ? () => requestAction(item) : undefined}
                  style={({ pressed }) => [
                    styles.messageColumn,
                    isOwn ? styles.ownColumn : styles.otherColumn,
                    pressed && (canRetry || canEdit || canDelete)
                      ? styles.actionPressed
                      : null,
                  ]}
                >
                  <View
                    style={[
                      styles.bubble,
                      isOwn ? styles.ownBubble : styles.otherBubble,
                      consecutive &&
                        (isOwn ? styles.joinRightTop : styles.joinLeftTop),
                      continues &&
                        (isOwn
                          ? styles.joinRightBottom
                          : styles.joinLeftBottom),
                    ]}
                  >
                    {!isOwn && !consecutive ? (
                      <AppText
                        style={styles.authorName}
                        tone="secondary"
                        variant="caption"
                      >
                        {authorName}
                      </AppText>
                    ) : null}
                    <View style={styles.messageLine}>
                      <AppText style={styles.body}>{item.body}</AppText>
                      <View style={styles.messageMeta}>
                        {item.deliveryState === 'sending' ? (
                          <Ionicons
                            color={chatColors.muted}
                            name="time-outline"
                            size={13}
                          />
                        ) : null}
                        <AppText style={styles.time} variant="caption">
                          {time}
                        </AppText>
                      </View>
                    </View>
                  </View>
                  {canRetry ? (
                    <View style={styles.failure}>
                      <Ionicons
                        name="alert-circle-outline"
                        size={15}
                        color={lightColors.error}
                      />
                      <AppText
                        accessibilityLiveRegion="polite"
                        style={styles.failureText}
                        tone="error"
                        variant="caption"
                      >
                        {status}
                      </AppText>
                    </View>
                  ) : null}
                </Pressable>
              </View>
            </View>
          );
        }}
        removeClippedSubviews={Platform.OS === 'android'}
        showsVerticalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={CHAT_VIEWABILITY_CONFIG}
        windowSize={9}
      />

      <ChatMessageActionsModal
        canDelete={targetCanDelete}
        canEdit={targetCanEdit}
        onCancel={() => setActionTarget(null)}
        onDelete={() => {
          if (!actionTarget) return;
          const target = actionTarget;
          setActionTarget(null);
          confirmDelete(target);
        }}
        onEdit={() => {
          if (!actionTarget) return;
          const target = actionTarget;
          setActionTarget(null);
          onEdit(target);
        }}
        visible={Boolean(actionTarget)}
      />
    </>
  );
}

function ChatMessageActionsModal({
  canDelete,
  canEdit,
  onCancel,
  onDelete,
  onEdit,
  visible,
}: {
  canDelete: boolean;
  canEdit: boolean;
  onCancel: () => void;
  onDelete: () => void;
  onEdit: () => void;
  visible: boolean;
}) {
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
        style={[styles.actionOverlay, isWide && styles.actionOverlayWide]}
      >
        <SafeAreaView
          edges={isWide ? [] : ['bottom']}
          style={styles.actionSafeArea}
        >
          <Pressable
            accessibilityViewIsModal
            accessible={false}
            onPress={(event) => event.stopPropagation()}
          >
            <View style={styles.actionGroup}>
              <AppText
                accessibilityRole="header"
                style={styles.actionTitle}
                variant="headline"
              >
                {t('chat.live.actions.title')}
              </AppText>
              {canEdit ? (
                <ChatActionRow
                  icon="create-outline"
                  label={t('chat.live.edit.action')}
                  onPress={onEdit}
                />
              ) : null}
              {canDelete ? (
                <ChatActionRow
                  destructive
                  icon="trash-outline"
                  label={t('chat.live.delete.action')}
                  onPress={onDelete}
                />
              ) : null}
            </View>
            <ChatActionRow
              cancel
              icon="close-outline"
              label={t('common.cancel')}
              onPress={onCancel}
            />
          </Pressable>
        </SafeAreaView>
      </Pressable>
    </Modal>
  );
}

function ChatActionRow({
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
  const color = destructive ? lightColors.error : chatColors.text;

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionRow,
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
  listContent: {
    flexGrow: 1,
    paddingBottom: 10,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  loadEarlier: {
    minHeight: 44,
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    justifyContent: 'center',
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
  },
  pressed: { opacity: 0.62 },
  actionPressed: { opacity: 0.7 },
  historyLabel: { color: chatColors.muted, flexShrink: 1, textAlign: 'center' },
  dateDivider: { alignItems: 'center', marginTop: 12, marginBottom: 2 },
  dateLabel: {
    color: chatColors.muted,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
    textAlign: 'center',
  },
  messageRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  consecutiveRow: { marginTop: 4 },
  ownRow: { justifyContent: 'flex-end' },
  otherRow: { justifyContent: 'flex-start' },
  avatarSpacer: { width: 34 },
  messageColumn: { flexShrink: 1, maxWidth: '80%' },
  ownColumn: { alignItems: 'flex-end' },
  otherColumn: { alignItems: 'flex-start' },
  authorName: {
    color: chatColors.accent,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    marginBottom: 2,
  },
  bubble: {
    maxWidth: '100%',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  messageLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    columnGap: 8,
    rowGap: 2,
  },
  ownBubble: { backgroundColor: chatColors.outgoing, borderTopRightRadius: 8 },
  otherBubble: { backgroundColor: chatColors.incoming, borderTopLeftRadius: 8 },
  joinRightTop: { borderTopRightRadius: 5 },
  joinRightBottom: { borderBottomRightRadius: 5 },
  joinLeftTop: { borderTopLeftRadius: 5 },
  joinLeftBottom: { borderBottomLeftRadius: 5 },
  body: {
    maxWidth: '100%',
    color: chatColors.text,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '400',
  },
  messageMeta: {
    maxWidth: '100%',
    marginLeft: 'auto',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 3,
  },
  time: {
    flexShrink: 1,
    fontSize: 11,
    lineHeight: 16,
    color: chatColors.timestamp,
    fontVariant: ['tabular-nums'],
  },
  failure: {
    flexDirection: 'row',
    gap: 4,
    alignItems: 'center',
    paddingTop: 5,
  },
  failureText: { flexShrink: 1 },
  actionOverlay: {
    flex: 1,
    backgroundColor: lightColors.overlay,
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
  },
  actionOverlayWide: {
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  actionSafeArea: {
    ...contentStyles.modal,
  },
  actionGroup: {
    backgroundColor: chatColors.surface,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  actionTitle: {
    color: chatColors.text,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
  },
  actionRow: {
    minHeight: 56,
    alignItems: 'center',
    backgroundColor: chatColors.surface,
    borderTopColor: chatColors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  cancelAction: {
    borderRadius: radius.xl,
    borderTopWidth: 0,
    marginTop: spacing.sm,
  },
  actionLabel: { flex: 1 },
});

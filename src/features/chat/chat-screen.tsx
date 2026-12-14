import Ionicons from '@expo/vector-icons/Ionicons';
import { onlineManager } from '@tanstack/react-query';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
import {
  type ComponentProps,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import type { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { useAuth } from '@/features/auth/auth-context';
import { useCurrentFamily } from '@/features/family/use-current-family';
import { logError } from '@/lib/logger';

import { chatColors } from './chat-colors';
import {
  getChronologicalMessages,
  isChatAccessError,
  useChatMembers,
  useChatMessages,
  useChatUnreadCount,
  useDeleteChatMessage,
  useMarkChatRead,
  useSendChatMessage,
  useUpdateChatMessage,
  type ChatListMessage,
} from './chat-queries';
import { shouldShowChatInitialLoading } from './chat-presentation';
import { useChatSession } from './chat-session-provider';
import { ChatEditMessageModal } from './components/chat-edit-message-modal';
import { ChatMembersModal } from './components/chat-members-modal';
import { ProductionChatComposer } from './components/production-chat-composer';
import { ProductionChatMessageList } from './components/production-chat-message-list';

export default function ChatScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();
  const familyState = useCurrentFamily();
  const familyId = familyState.currentFamilyId;
  const chatTitle = t('chat.live.header.title');
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ChatListMessage | null>(null);
  const [visibleCursor, setVisibleCursor] = useState<{
    messageId: string;
    familyId: string;
  } | null>(null);

  const lastReadRequestRef = useRef<string | null>(null);
  const {
    accessLost: sessionAccessLost,
    isChatActive,
    markAccessLost,
    retryConnection: retrySessionConnection,
    setChatActive,
    status: realtimeStatus,
    versionError,
  } = useChatSession();

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setEditTarget(null);
      setVisibleCursor(null);
      lastReadRequestRef.current = null;
    });
    return () => {
      active = false;
    };
  }, [familyId]);

  useFocusEffect(
    useCallback(() => {
      setChatActive(true);
      return () => setChatActive(false);
    }, [setChatActive]),
  );

  const onAccessLost = useCallback(() => {
    setIsMembersOpen(false);
    setEditTarget(null);
    markAccessLost();
  }, [markAccessLost]);

  const isSubscribed = realtimeStatus === 'subscribed';
  const messagesQuery = useChatMessages(
    familyId,
    isSubscribed && !sessionAccessLost,
  );
  const membersQuery = useChatMembers(
    familyId,
    isSubscribed && !sessionAccessLost,
  );
  const unreadQuery = useChatUnreadCount(
    familyId,
    isSubscribed && !sessionAccessLost,
  );
  const sendMutation = useSendChatMessage(familyId ?? '');
  const updateMutation = useUpdateChatMessage(familyId ?? '');
  const deleteMutation = useDeleteChatMessage(familyId ?? '');
  const markReadMutation = useMarkChatRead(familyId ?? '');
  const messages = useMemo(
    () => getChronologicalMessages(messagesQuery.data),
    [messagesQuery.data],
  );
  const members = membersQuery.data ?? [];
  const currentMember = members.find((member) => member.userId === user?.id);
  const isOwner = currentMember?.role === 'owner';
  const queryError = versionError ?? messagesQuery.error ?? membersQuery.error;
  const accessLost = sessionAccessLost || isChatAccessError(queryError);
  const visibleMessageId =
    visibleCursor?.familyId === familyId ? visibleCursor.messageId : null;

  useEffect(() => {
    if (
      !familyId ||
      !user ||
      sessionAccessLost ||
      !isChatAccessError(queryError)
    )
      return;

    let active = true;
    void Promise.resolve().then(() => {
      if (active) onAccessLost();
    });
    return () => {
      active = false;
    };
  }, [onAccessLost, familyId, queryError, sessionAccessLost, user]);

  useEffect(() => {
    if (
      isChatActive &&
      isSubscribed &&
      unreadQuery.data !== undefined &&
      unreadQuery.data > 0 &&
      visibleMessageId &&
      lastReadRequestRef.current !== `${familyId}:${visibleMessageId}` &&
      !markReadMutation.isPending
    ) {
      const requestKey = `${familyId}:${visibleMessageId}`;
      lastReadRequestRef.current = requestKey;
      markReadMutation.mutate(visibleMessageId, {
        onError: (error) => {
          if (lastReadRequestRef.current === requestKey) {
            lastReadRequestRef.current = null;
          }
          if (isChatAccessError(error)) onAccessLost();
          else logError('chat_mark_read_failed', error);
        },
      });
    }
  }, [
    isChatActive,
    isSubscribed,
    markReadMutation,
    messages.length,
    onAccessLost,
    familyId,
    unreadQuery.data,
    visibleMessageId,
  ]);

  if (
    familyState.capabilityQuery.isPending ||
    familyState.familiesQuery.isPending
  ) {
    return (
      <Screen style={styles.surface} contentContainerStyle={styles.content}>
        <ChatLoading label={t('chat.live.loading')} />
      </Screen>
    );
  }

  if (
    familyState.capabilityQuery.isError ||
    familyState.familiesQuery.isError
  ) {
    return (
      <Screen style={styles.surface} contentContainerStyle={styles.content}>
        <ChatState
          title={t('chat.live.error.title')}
          body={t('chat.live.error.body')}
          icon="cloud-offline-outline"
          actionLabel={t('common.retry')}
          onActionPress={() => void familyState.familiesQuery.refetch()}
        />
      </Screen>
    );
  }

  if (!familyId) {
    return (
      <Screen style={styles.surface} contentContainerStyle={styles.content}>
        <ChatState
          actionLabel={t('family.create.action')}
          body={t('chat.live.noFamily.body')}
          icon="chatbubble-ellipses-outline"
          onActionPress={() => router.push('/families/new')}
          title={t('chat.live.noFamily.title')}
        />
        {!familyState.currentFamilyId ? (
          <AppButton
            label={t('chat.live.noPet.join')}
            onPress={() => router.push('/join-family' as Href)}
            style={styles.secondaryAction}
            variant="secondary"
          />
        ) : null}
      </Screen>
    );
  }

  const send = (body: string, clientMessageId = Crypto.randomUUID()) => {
    if (onlineManager.isOnline() === false) {
      Alert.alert(t('chat.live.offline.title'), t('chat.live.offline.body'));
      return false;
    }

    sendMutation.mutate(
      { body, clientMessageId },
      {
        onError: (error) => {
          if (isChatAccessError(error)) onAccessLost();
          else logError('chat_send_failed', error);
        },
      },
    );
    return true;
  };

  const retry = (message: ChatListMessage) => {
    send(message.body, message.client_message_id);
  };

  const remove = (message: ChatListMessage) => {
    deleteMutation.mutate(message.id, {
      onError: (error) => {
        if (isChatAccessError(error)) {
          onAccessLost();
          return;
        }
        logError('chat_delete_failed', error);
        Alert.alert(
          t('chat.live.delete.failedTitle'),
          t('chat.live.delete.failedBody'),
        );
      },
    });
  };

  const edit = (message: ChatListMessage) => {
    updateMutation.reset();
    setEditTarget(message);
  };

  const saveEdit = (body: string) => {
    if (!editTarget) return;
    updateMutation.mutate(
      { body, messageId: editTarget.id },
      {
        onError: (error) => {
          if (isChatAccessError(error)) onAccessLost();
          else logError('chat_update_failed', error);
        },
        onSuccess: () => setEditTarget(null),
      },
    );
  };

  const retryConnection = () => {
    retrySessionConnection();
  };

  return (
    <Screen style={styles.surface} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.headerSpacer} />
        <View style={styles.titleCopy}>
          <AppText
            accessibilityLabel={chatTitle}
            accessibilityRole="header"
            ellipsizeMode="tail"
            numberOfLines={1}
            style={styles.title}
            variant="title3"
          >
            {chatTitle}
          </AppText>
          {membersQuery.data && !accessLost ? (
            <AppText
              style={styles.caption}
              ellipsizeMode="tail"
              numberOfLines={1}
              tone="secondary"
              variant="caption"
            >
              {t('chat.live.header.memberCount', {
                count: members.length,
              })}
            </AppText>
          ) : null}
        </View>

        <Pressable
          accessibilityLabel={t('chat.live.header.members')}
          accessibilityRole="button"
          disabled={!isSubscribed || accessLost || !membersQuery.data}
          onPress={() => setIsMembersOpen(true)}
          style={({ pressed }) => [
            styles.membersButton,
            (!isSubscribed || accessLost || !membersQuery.data) &&
              styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons color={chatColors.text} name="people-outline" size={22} />
        </Pressable>
      </View>

      {accessLost ? (
        <View style={styles.flex}>
          <ChatState
            actionLabel={t('chat.live.accessLost.action')}
            body={t('chat.live.accessLost.body')}
            icon="lock-closed-outline"
            onActionPress={() => router.replace('/')}
            title={t('chat.live.accessLost.title')}
          />
        </View>
      ) : (versionError ||
          messagesQuery.isError ||
          realtimeStatus === 'error') &&
        messagesQuery.data === undefined ? (
        <View style={styles.flex}>
          <ChatState
            actionLabel={t('common.retry')}
            body={t('chat.live.error.body')}
            icon="cloud-offline-outline"
            onActionPress={
              messagesQuery.isError && isSubscribed
                ? () => void messagesQuery.refetch()
                : retryConnection
            }
            title={t('chat.live.error.title')}
          />
        </View>
      ) : shouldShowChatInitialLoading({
          hasCachedMessages: messagesQuery.data !== undefined,
          messagesPending: messagesQuery.isPending || membersQuery.isPending,
          realtimeStatus,
        }) ? (
        <ChatLoading label={t('chat.live.loading')} />
      ) : messages.length === 0 ? (
        <View style={styles.flex}>
          <ChatState
            {...(members.length === 1
              ? {
                  actionLabel: t('chat.live.singleMember.action'),
                  onActionPress: () =>
                    router.push(`/families/${familyId}` as Href),
                }
              : {})}
            body={
              members.length === 1
                ? t('chat.live.singleMember.body')
                : t('chat.live.empty.body')
            }
            icon={
              members.length === 1 ? 'person-add-outline' : 'chatbubble-outline'
            }
            title={
              members.length === 1
                ? t('chat.live.singleMember.title')
                : t('chat.live.empty.title')
            }
          />
        </View>
      ) : (
        <ProductionChatMessageList
          canModerate={isOwner}
          currentUserId={user!.id}
          hasEarlier={messagesQuery.hasNextPage}
          isLoadingEarlier={messagesQuery.isFetchingNextPage}
          members={members}
          messages={messages}
          onDelete={remove}
          onEdit={edit}
          onLoadEarlier={() => void messagesQuery.fetchNextPage()}
          onRetry={retry}
          onVisibleMessageChange={(messageId) => {
            setVisibleCursor({ messageId, familyId });
          }}
          key={`messages:${familyId}`}
          isChatActive={isChatActive}
          earlierFailed={messagesQuery.isFetchNextPageError}
        />
      )}

      {!accessLost && isSubscribed ? (
        <ProductionChatComposer
          disabled={realtimeStatus !== 'subscribed'}
          key={familyId}
          onSend={send}
        />
      ) : null}

      <ChatMembersModal
        members={members}
        onClose={() => setIsMembersOpen(false)}
        visible={isMembersOpen && !accessLost && !!membersQuery.data}
      />

      {editTarget?.family_id === familyId &&
      editTarget.sender_id === user?.id ? (
        <ChatEditMessageModal
          error={updateMutation.isError}
          isSaving={updateMutation.isPending}
          key={editTarget.id}
          message={editTarget}
          onClose={() => {
            if (!updateMutation.isPending) setEditTarget(null);
          }}
          onSave={saveEdit}
        />
      ) : null}
    </Screen>
  );
}

function ChatLoading({ label }: { label: string }) {
  return (
    <View style={[styles.center, styles.flex]}>
      <ActivityIndicator color={chatColors.muted} />
      <AppText style={styles.description}>{label}</AppText>
    </View>
  );
}

function ChatState({
  title,
  body,
  icon,
  actionLabel,
  onActionPress,
}: ComponentProps<typeof EmptyState>) {
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.center}
    >
      <Ionicons name={icon} size={32} color={chatColors.muted} />
      <AppText
        accessibilityRole="header"
        style={[styles.title, styles.stateTitle]}
      >
        {title}
      </AppText>
      <AppText style={styles.description}>{body}</AppText>
      {actionLabel && onActionPress ? (
        <AppButton
          label={actionLabel}
          onPress={onActionPress}
          style={styles.action}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  surface: { backgroundColor: chatColors.canvas },
  content: { paddingHorizontal: 0 },
  center: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: chatColors.canvas,
  },
  stateTitle: { marginTop: 14 },
  description: {
    fontSize: 14,
    lineHeight: 21,
    color: chatColors.muted,
    textAlign: 'center',
    maxWidth: 310,
    marginTop: 6,
  },
  action: { backgroundColor: chatColors.action, marginTop: 20 },
  secondaryAction: {
    backgroundColor: chatColors.incoming,
    marginBottom: 24,
    marginHorizontal: 20,
  },
  flex: { flex: 1 },
  header: {
    minHeight: 56,
    alignItems: 'center',
    borderBottomColor: 'rgba(52, 50, 44, 0.10)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  headerSpacer: { width: 44 },
  titleCopy: { flex: 1, alignItems: 'center', gap: 1 },
  title: {
    color: chatColors.text,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    textAlign: 'center',
  },
  caption: { fontSize: 12, lineHeight: 17, color: chatColors.muted },
  membersButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.62 },
  disabled: { opacity: 0.45 },
});

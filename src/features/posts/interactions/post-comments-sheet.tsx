import Ionicons from '@expo/vector-icons/Ionicons';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { IconButton } from '@/components/icon-button';
import {
  contentStyles,
  useContentLayout,
} from '@/components/content-container';
import { modalSupportedOrientations } from '@/config/orientation';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { lightColors, radius } from '@/theme';
import {
  homeColors as colors,
  journalAvatarColors,
} from '@/theme/home-and-tabs';
import { normalizeComment } from './interaction-state';
import type { Cursor } from './interaction-rpc';
import type { Journal, LikeSession } from './use-journal-likes';

type Row = Awaited<ReturnType<LikeSession['comments']>>[number];
type Request = { body: string; send: ReturnType<LikeSession['comment']> };
export function PostCommentsSheet({
  session,
  post,
  onClose,
}: {
  session: LikeSession;
  post: Journal;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { isWide, height, fontScale } = useContentLayout('modal');
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const list = useRef<FlatList<Row>>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<string>();
  const writing = useRef(false);
  const request = useRef<Request | null>(null);
  const [failure, setFailure] = useState<'sendError' | 'deleteError'>();
  const body = normalizeComment(draft);
  const length = Array.from(body).length;
  const canWrite = session.role === 'owner' || session.role === 'member';
  const disabled = !!busy || !length || length > 500;
  const query = useInfiniteQuery({
    queryKey: session.commentsKey(post.id),
    initialPageParam: null as Cursor | null,
    queryFn: ({ pageParam, signal }) =>
      session.commentPage(post, pageParam, signal),
    getNextPageParam: (page) => page.next,
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    refetchOnWindowFocus: false,
  });
  useEffect(
    () =>
      client.getQueryCache().subscribe((event) => {
        if (event.type !== 'removed') return;
        const key = event.query.queryKey;
        const scope = session.commentsKey(post.id);
        if (key.length === scope.length && scope.every((v, i) => v === key[i]))
          onClose();
      }),
    [client, session, post.id, onClose],
  );
  useEffect(() => {
    void session
      .refreshCounts({ id: post.id, pet_id: post.pet_id })
      .catch(() => undefined);
  }, [session, post.id, post.pet_id]);
  const rows = [
    ...new Map(
      query.data?.pages.flatMap((page) =>
        page.rows.map((row) => [row.id, row] as const),
      ),
    ).values(),
  ];
  const date = new Intl.DateTimeFormat(i18n.language, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  async function submit(deleteId?: string) {
    if (
      writing.current ||
      !session.isActive() ||
      (!deleteId && (!canWrite || disabled))
    )
      return;
    writing.current = true;
    setBusy(deleteId ?? 'send');
    setFailure(undefined);
    try {
      if (deleteId) {
        await session.comment(post, { deleteId })();
      } else {
        // Keep the original client UUID when retrying an uncertain response.
        if (request.current?.body !== body)
          request.current = { body, send: session.comment(post, { body }) };
        await request.current.send();
        request.current = null;
        setDraft('');
        list.current?.scrollToOffset({ offset: 0, animated: false });
      }
    } catch {
      setFailure(deleteId ? 'deleteError' : 'sendError');
    } finally {
      writing.current = false;
      setBusy(undefined);
    }
  }
  function confirm(id: string) {
    Alert.alert(
      t('posts.comments.deleteTitle'),
      t('posts.comments.deleteMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('posts.comments.remove'),
          style: 'destructive',
          onPress: () => void submit(id),
        },
      ],
    );
  }
  function renderRow({ item }: { item: Row }) {
    const name =
      item.author_state === 'deleted'
        ? t('common.deletedUser')
        : item.author_state === 'former'
          ? t('family.members.formerMember')
          : item.display_name?.trim() || t('family.roles.member');
    const canDelete =
      session.role === 'owner' ||
      (item.author_state === 'current' && item.author_id === session.userId);
    return (
      <View style={styles.row}>
        <Avatar
          name={name}
          size={34}
          fallbackColors={journalAvatarColors}
          accessibilityLabel={t('family.members.avatar', { name })}
          source={createStorageImageSource(
            profileAvatarBucket,
            item.avatar_path ?? '',
            item.avatarUrl,
          )}
        />
        <View style={styles.flex}>
          <View style={styles.meta}>
            <AppText variant="headline" style={styles.name}>
              {name}
            </AppText>
            <AppText variant="footnote" style={styles.secondary}>
              {date.format(new Date(item.created_at))}
            </AppText>
          </View>
          <AppText style={styles.body}>{item.body}</AppText>
        </View>
        {canDelete ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('posts.comments.deleteLabel', { name })}
            disabled={!!busy}
            onPress={() => confirm(item.id)}
            style={styles.action}
          >
            {busy === item.id ? (
              <ActivityIndicator color={colors.secondaryText} />
            ) : (
              <Ionicons
                name="trash-outline"
                size={17}
                color={colors.secondaryText}
              />
            )}
          </Pressable>
        ) : null}
      </View>
    );
  }
  return (
    <Modal
      visible
      transparent
      animationType={isWide ? 'fade' : 'slide'}
      supportedOrientations={modalSupportedOrientations}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.overlay,
          isWide && styles.wide,
          { paddingTop: insets.top + 8 },
        ]}
      >
        <Pressable
          accessible={false}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={[
            contentStyles.modal,
            styles.sheet,
            isWide && { borderRadius: radius.xl },
            {
              height: Math.min(height * 0.78, 760),
              paddingBottom: isWide ? 14 : Math.max(10, insets.bottom),
            },
          ]}
        >
          <View style={styles.header}>
            <AppText
              accessibilityRole="header"
              variant="title2"
              style={styles.title}
            >
              {t('posts.comments.title')}
            </AppText>
            <IconButton
              accessibilityLabel={t('common.close')}
              icon="close"
              color={colors.text}
              onPress={onClose}
            />
          </View>
          <FlatList
            ref={list}
            style={styles.flex}
            data={rows}
            keyExtractor={(item) => item.id}
            renderItem={renderRow}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshing={query.isRefetching}
            onRefresh={() => {
              void query.refetch({ cancelRefetch: false });
              void session.refreshCounts(post).catch(() => undefined);
            }}
            ListEmptyComponent={
              !query.isError && !query.isPending ? (
                <AppText style={[styles.secondary, styles.center]}>
                  {t('posts.comments.empty')}
                </AppText>
              ) : null
            }
            ListFooterComponent={
              query.isFetching && !query.isRefetching ? (
                <ActivityIndicator
                  style={styles.center}
                  color={colors.secondaryText}
                  accessibilityLabel={t('posts.comments.loading')}
                />
              ) : query.isError ? (
                <View style={styles.center}>
                  <AppText style={styles.secondary}>
                    {t('posts.comments.error')}
                  </AppText>
                  <Pressable
                    accessibilityRole="button"
                    style={styles.action}
                    onPress={() =>
                      void (query.isFetchNextPageError
                        ? query.fetchNextPage()
                        : query.refetch())
                    }
                  >
                    <AppText variant="headline" style={styles.name}>
                      {t('common.retry')}
                    </AppText>
                  </Pressable>
                </View>
              ) : query.hasNextPage ? (
                <Pressable
                  accessibilityRole="button"
                  style={styles.action}
                  onPress={() =>
                    void query.fetchNextPage({ cancelRefetch: false })
                  }
                >
                  <AppText variant="subheadline" style={styles.secondary}>
                    {t('posts.comments.more')}
                  </AppText>
                </Pressable>
              ) : null
            }
          />
          {failure || length > 500 ? (
            <AppText
              accessibilityLiveRegion="polite"
              variant="footnote"
              style={styles.error}
            >
              {length > 500
                ? t('posts.comments.limit')
                : failure === 'deleteError'
                  ? t('posts.comments.deleteError')
                  : t('posts.comments.sendError')}
            </AppText>
          ) : null}
          {canWrite ? (
            <View style={styles.composer}>
              <TextInput
                accessibilityLabel={t('posts.comments.placeholder')}
                placeholder={t('posts.comments.placeholder')}
                placeholderTextColor={colors.secondaryText}
                multiline
                editable={!busy}
                value={draft}
                onChangeText={(text) => {
                  setDraft(text);
                  setFailure(undefined);
                }}
                style={[
                  styles.input,
                  {
                    maxHeight: Math.max(
                      96,
                      Math.min(height * 0.2, 124 * fontScale),
                    ),
                  },
                ]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('posts.comments.send')}
                accessibilityState={{ disabled, busy: busy === 'send' }}
                disabled={disabled}
                onPress={() => void submit()}
                style={styles.action}
              >
                <View style={[styles.send, disabled && styles.disabled]}>
                  {busy === 'send' ? (
                    <ActivityIndicator color={colors.secondaryText} />
                  ) : (
                    <Ionicons
                      name="arrow-up"
                      size={22}
                      color={disabled ? colors.secondaryText : colors.surface}
                    />
                  )}
                </View>
              </Pressable>
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: lightColors.overlay,
  },
  wide: { justifyContent: 'center', paddingHorizontal: 20 },
  sheet: {
    flexShrink: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingLeft: 20,
    paddingRight: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  title: { flex: 1, color: colors.text, fontSize: 18 },
  flex: { flex: 1, minWidth: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 10,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: 8,
    rowGap: 2,
  },
  name: { color: colors.text, fontSize: 15, flexShrink: 1 },
  secondary: { color: colors.secondaryText },
  body: { color: colors.text, fontSize: 16, lineHeight: 23, marginTop: 3 },
  center: { alignItems: 'center', textAlign: 'center', padding: 24 },
  error: { color: colors.danger, paddingHorizontal: 16, paddingVertical: 6 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  input: {
    flex: 1,
    backgroundColor: colors.background,
    color: colors.text,
    borderRadius: 22,
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 11,
    minHeight: 44,
  },
  action: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  send: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.controlText,
  },
  disabled: { backgroundColor: colors.controlSurface },
});

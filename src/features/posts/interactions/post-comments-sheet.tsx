import Ionicons from '@expo/vector-icons/Ionicons';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
import type { Cursor, Summary } from './interaction-rpc';
import type { Journal, LikeSession } from './use-journal-likes';

type Row = Awaited<ReturnType<LikeSession['comments']>>[number];
type Request = {
  body: string;
  replyTo: string | undefined;
  send: ReturnType<LikeSession['comment']>;
};
export function PostCommentsSheet({
  session,
  post,
  onClose,
}: {
  session: LikeSession;
  post: Journal;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { isWide, height } = useContentLayout('modal');
  const insets = useSafeAreaInsets();
  const { list, rows, query, renderRow, footer, error, composer } =
    usePostComments(session, post, { onClose });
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
            ListFooterComponent={footer}
          />
          {error}
          {composer}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function usePostComments(
  session: LikeSession | undefined,
  post: Journal | null | undefined,
  { onClose, onSent }: { onClose?: () => void; onSent?: () => void },
) {
  const inline = !onClose;
  const { t, i18n } = useTranslation();
  const { height, fontScale } = useContentLayout('modal');

  const client = useQueryClient();
  const list = useRef<FlatList<Row>>(null);
  const input = useRef<TextInput>(null);
  const [replyTo, setReplyTo] = useState<string>();
  const [rejectedParent, setRejectedParent] = useState<string>();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<string>();
  const writing = useRef(false);
  const request = useRef<Request | null>(null);
  const [failure, setFailure] = useState<'sendError' | 'deleteError'>();
  const body = normalizeComment(draft);
  const length = Array.from(body).length;
  const canWrite = session?.role === 'owner' || session?.role === 'member';
  const count = useSyncExternalStore(client.getQueryCache().subscribe, () =>
    session && post
      ? client.getQueryData<Summary>(session.summaryKey(post.id))?.comment_count
      : undefined,
  );
  const scopeKey =
    session && post ? session.commentsKey(post.id) : ['inactive-comments'];
  const scopeId = JSON.stringify(scopeKey);
  const [draftScope, setDraftScope] = useState(scopeId);
  if (draftScope !== scopeId) {
    setDraftScope(scopeId);
    setRejectedParent(undefined);
    setReplyTo(undefined);
    setDraft('');
    setFailure(undefined);
  }
  useEffect(() => {
    request.current = null;
  }, [scopeId]);
  const query = useInfiniteQuery({
    queryKey: scopeKey,
    enabled: !!session && !!post && (!inline || count !== undefined),
    initialPageParam: null as Cursor | null,
    queryFn: ({ pageParam, signal }) =>
      session!.commentPage(post!, pageParam, signal),
    getNextPageParam: (page) => page.next,
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    refetchOnWindowFocus: false,
  });
  useEffect(
    () =>
      client.getQueryCache().subscribe((event) => {
        if (!onClose || !session || !post || event.type !== 'removed') return;
        const key = event.query.queryKey;
        const scope = session.commentsKey(post.id);
        if (key.length === scope.length && scope.every((v, i) => v === key[i]))
          onClose();
      }),
    [client, session, post, onClose],
  );
  const postId = post?.id;
  const petId = post?.pet_id;
  useEffect(() => {
    if (inline || !session || !postId || !petId) return;
    void session
      .refreshCounts({ id: postId, pet_id: petId })
      .catch(() => undefined);
  }, [inline, session, postId, petId]);
  const rows = [
    ...new Map(
      query.data?.pages.flatMap((page) =>
        page.rows.map((row) => [row.id, row] as const),
      ),
    ).values(),
  ];
  const target = rows.find((row) => row.id === replyTo);
  // A paged refresh can move a valid parent outside the loaded pages.
  const parentRemoved =
    !!replyTo &&
    (rejectedParent === replyTo ||
      (!target && query.isSuccess && !query.isFetching && !query.hasNextPage));
  const disabled = !!busy || !length || length > 500 || parentRemoved;
  function authorName(item: Row) {
    return item.author_state === 'deleted'
      ? t('common.deletedUser')
      : item.author_state === 'former'
        ? t('family.members.formerMember')
        : item.display_name?.trim() || t('family.roles.member');
  }
  const now = new Date();
  const formatters = new Map<string, Intl.DateTimeFormat>();
  function timestamp(value: string) {
    const at = new Date(value);
    const today = inline && now.toDateString() === at.toDateString();
    const key = today
      ? 'today'
      : inline && at.getFullYear() === now.getFullYear()
        ? 'recent'
        : 'full';
    const cached = formatters.get(key);
    if (cached) return cached.format(at);
    const formatter = new Intl.DateTimeFormat(i18n.language, {
      year:
        !inline || at.getFullYear() !== now.getFullYear()
          ? 'numeric'
          : undefined,
      month: today ? undefined : 'short',
      day: today ? undefined : 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
    formatters.set(key, formatter);
    return formatter.format(at);
  }
  async function submit(deleteId?: string) {
    if (
      !session ||
      !post ||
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
        if (
          request.current?.body !== body ||
          request.current.replyTo !== replyTo
        )
          request.current = {
            body,
            replyTo,
            send: session.comment(post, replyTo ? { body, replyTo } : { body }),
          };
        const pending = request.current;
        await pending.send();
        if (request.current !== pending) return;
        request.current = null;
        setReplyTo(undefined);
        setDraft('');
        onSent?.();
        list.current?.scrollToOffset({ offset: 0, animated: false });
      }
    } catch (error) {
      if (!session.isActive()) return;
      if (
        !deleteId &&
        replyTo &&
        request.current?.replyTo === replyTo &&
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === '22023' &&
        'message' in error &&
        error.message === 'invalid reply target'
      ) {
        setRejectedParent(replyTo);
        request.current = null;
        return;
      }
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
    const name = authorName(item);
    const replyName =
      item.reply_state === 'former'
        ? t('family.members.formerMember')
        : item.reply_state === 'deleted'
          ? t('common.deletedUser')
          : item.reply_name?.trim() || t('family.roles.member');
    const canDelete =
      session?.role === 'owner' ||
      (item.author_state === 'current' && item.author_id === session?.userId);
    return (
      <View key={item.id} style={styles.row}>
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
              {timestamp(item.created_at)}
            </AppText>
          </View>
          {item.reply_to_id ? (
            <AppText style={styles.secondary} variant="footnote">
              {item.reply_state === 'removed'
                ? t('posts.comments.removedParent')
                : t('posts.comments.replying', { name: replyName })}
            </AppText>
          ) : null}
          <AppText style={styles.body}>{item.body}</AppText>
          {inline &&
          canWrite &&
          item.author_state === 'current' &&
          item.author_id !== session?.userId &&
          item.reply_to_id !== undefined ? (
            <Pressable
              disabled={!!busy}
              accessibilityRole="button"
              accessibilityLabel={t('posts.comments.replying', { name })}
              style={styles.replyButton}
              hitSlop={{ top: 6, bottom: 6 }}
              onPress={() => {
                setReplyTo(item.id);
                setFailure(undefined);
                input.current?.focus();
              }}
            >
              <AppText style={styles.secondary} variant="footnote">
                {t('posts.comments.reply')}
              </AppText>
            </Pressable>
          ) : null}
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
                name={inline ? 'ellipsis-horizontal' : 'trash-outline'}
                size={17}
                color={colors.secondaryText}
              />
            )}
          </Pressable>
        ) : null}
      </View>
    );
  }

  const footer =
    query.isFetching && !query.isRefetching ? (
      <ActivityIndicator
        style={styles.center}
        color={colors.secondaryText}
        accessibilityLabel={t('posts.comments.loading')}
      />
    ) : query.isError ? (
      <View style={styles.center}>
        <AppText style={styles.secondary}>{t('posts.comments.error')}</AppText>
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
        onPress={() => void query.fetchNextPage({ cancelRefetch: false })}
      >
        <AppText variant="subheadline" style={styles.secondary}>
          {t('posts.comments.more')}
        </AppText>
      </Pressable>
    ) : null;
  const error =
    failure || length > 500 ? (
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
    ) : null;
  const composer = canWrite ? (
    <View style={inline ? styles.inlineComposer : undefined}>
      {replyTo ? (
        <View style={styles.replyHeader}>
          <AppText
            accessibilityLiveRegion="polite"
            style={[styles.secondary, styles.flex]}
            numberOfLines={parentRemoved ? undefined : 1}
            variant="footnote"
          >
            {parentRemoved
              ? t('posts.comments.replyUnavailable')
              : t('posts.comments.replying', {
                  name: target ? authorName(target) : t('family.roles.member'),
                })}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
            style={styles.action}
            disabled={!!busy}
            onPress={() => {
              setReplyTo(undefined);
              setFailure(undefined);
            }}
          >
            <Ionicons name="close" size={18} color={colors.secondaryText} />
          </Pressable>
        </View>
      ) : null}
      <View style={inline ? styles.inlineRow : styles.composer}>
        <TextInput
          ref={input}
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
              maxHeight: Math.max(96, Math.min(height * 0.2, 124 * fontScale)),
            },
          ]}
        />
        {!inline || draft.length > 0 || busy === 'send' ? (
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
        ) : null}
      </View>
    </View>
  ) : null;
  const visible = inline && count !== undefined && session?.isActive();
  const thread = visible ? (
    <View style={styles.thread}>
      <AppText
        accessibilityRole="header"
        variant="headline"
        style={styles.threadTitle}
      >
        {t('posts.comments.count', { count })}
      </AppText>
      {rows.map((item) => renderRow({ item }))}
      {footer}
    </View>
  ) : null;
  return {
    list,
    rows,
    query,
    renderRow,
    footer,
    thread,
    error: !inline || visible ? error : null,
    composer: !inline || visible ? composer : null,
  };
}
const styles = StyleSheet.create({
  thread: {
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  threadTitle: {
    color: colors.text,
    fontSize: 16,
    marginHorizontal: 16,
    marginBottom: 4,
  },
  inlineComposer: {
    flex: 1,
    minWidth: 128,
  },
  replyButton: {
    alignSelf: 'flex-start',
    minHeight: 32,
    minWidth: 44,
    justifyContent: 'center',
  },
  replyHeader: { flexDirection: 'row', alignItems: 'center', paddingLeft: 12 },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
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

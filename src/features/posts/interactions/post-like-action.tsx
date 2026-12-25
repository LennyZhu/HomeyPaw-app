import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient, useQuery, skipToken } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/app-text';
import { lightColors } from '@/theme';
import { homeColors } from '@/theme/home-and-tabs';
import { classifyInteractionError, type Summary } from './interaction-rpc';
import type { Journal, LikeSession } from './use-journal-likes';
import { PostReadersModal } from '../components/post-readers-modal';
import { usePostReaders } from '../post-read-queries';
import { PostCommentsSheet } from './post-comments-sheet';
import { PostLikersSheet } from './post-likers-sheet';

export function PostLikeAction({
  session,
  post,
  feed,
  readerCount,
  inline,
}: {
  session: LikeSession;
  post: Journal;
  feed?: boolean;
  readerCount?: number | undefined;
  inline?: boolean;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const queryKey = session.summaryKey(post.id);
  // Pin the observed summary while mounted. Only the page loader makes requests.
  useQuery({ queryKey, queryFn: skipToken, enabled: false });
  const summary = useSyncExternalStore(client.getQueryCache().subscribe, () =>
    client.getQueryData<Summary & { pending: boolean }>(queryKey),
  );
  const [open, setOpen] = useState<'likes' | 'comments' | 'readers' | null>(
    null,
  );
  const [failure, setFailure] = useState<'network' | 'failed'>();
  if (!summary || !session.isActive()) return null;
  const { like_count: count, liked_by_me: liked, pending } = summary;
  const canChange =
    session.role === 'owner' || session.role === 'member' || liked;
  const comments = summary.comment_count;
  const label = t('posts.likes.count', { count });
  const heart = (
    <View style={styles.heart}>
      <Ionicons
        accessible={false}
        name={liked ? 'heart' : 'heart-outline'}
        size={23}
        color={liked ? lightColors.primary : homeColors.controlText}
      />
    </View>
  );
  const change = async () => {
    setFailure(undefined);
    // Read the latest optimistic target even before React commits a fast second tap.
    const latest = client.getQueryData<Summary>(queryKey);
    if (!latest) return;
    try {
      await session.setLike(post, !latest.liked_by_me);
    } catch (error) {
      if (session.isActive())
        setFailure(
          classifyInteractionError(error) === 'network' ? 'network' : 'failed',
        );
    }
  };
  return (
    <View style={[styles.group, feed && styles.feed]}>
      {canChange ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            liked ? t('posts.likes.undo') : t('posts.likes.add')
          }
          accessibilityState={{ selected: liked, busy: pending }}
          onPress={(event) => {
            event.stopPropagation();
            void change();
          }}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          {heart}
          {!count ? (
            <AppText style={[styles.label, styles.count]} variant="subheadline">
              {count}
            </AppText>
          ) : null}
        </Pressable>
      ) : null}
      {count > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          disabled={pending}
          accessibilityState={{ disabled: pending }}
          accessibilityHint={t('posts.likes.openHint')}
          onPress={(event) => {
            event.stopPropagation();
            setOpen('likes');
          }}
          style={({ pressed }) => [
            styles.button,
            styles.countButton,
            pressed && styles.pressed,
          ]}
        >
          {!canChange ? heart : null}
          <AppText variant="subheadline" style={[styles.label, styles.count]}>
            {count}
          </AppText>
        </Pressable>
      ) : null}
      {!canChange && !count ? (
        <View accessible accessibilityLabel={label} style={styles.button}>
          {heart}
          <AppText variant="subheadline" style={[styles.label, styles.count]}>
            {count}
          </AppText>
        </View>
      ) : null}
      {!inline ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('posts.comments.count', { count: comments })}
          accessibilityHint={t('posts.comments.openHint')}
          style={({ pressed }) => [
            styles.button,
            styles.comments,
            pressed && styles.pressed,
          ]}
          onPress={(event) => {
            event.stopPropagation();
            setOpen('comments');
          }}
        >
          <Ionicons
            accessible={false}
            name="chatbubble-outline"
            size={21}
            color={homeColors.controlText}
          />
          <AppText variant="subheadline" style={styles.label}>
            {comments}
          </AppText>
        </Pressable>
      ) : null}
      {feed && readerCount !== undefined ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('posts.readers.count', { count: readerCount })}
          accessibilityHint={t('posts.readers.openHint')}
          style={[styles.button, styles.readers]}
          onPress={(event) => {
            event.stopPropagation();
            setOpen('readers');
          }}
        >
          <Ionicons
            accessible={false}
            name="eye-outline"
            size={20}
            color={homeColors.secondaryText}
          />
          <AppText
            variant="subheadline"
            style={{ color: homeColors.secondaryText }}
          >
            {readerCount}
          </AppText>
        </Pressable>
      ) : null}
      {open === 'readers' ? (
        <FeedReaders post={post} onClose={() => setOpen(null)} />
      ) : null}
      {open === 'comments' ? (
        <PostCommentsSheet
          session={session}
          post={post}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {failure ? (
        <AppText
          accessibilityLiveRegion="polite"
          variant="footnote"
          style={styles.error}
        >
          {failure === 'network'
            ? t('posts.likes.network')
            : t('posts.likes.failed')}
        </AppText>
      ) : null}
      {open === 'likes' && count > 0 ? (
        <PostLikersSheet
          session={session}
          post={post}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </View>
  );
}

function FeedReaders({
  post,
  onClose,
}: {
  post: Journal;
  onClose: () => void;
}) {
  const readers = usePostReaders(post, true);
  return (
    <PostReadersModal
      readers={readers.isError ? [] : (readers.data ?? [])}
      loading={readers.isFetching}
      error={readers.isError}
      onRetry={() => void readers.refetch()}
      onClose={onClose}
    />
  );
}
const styles = StyleSheet.create({
  readers: { marginLeft: 'auto', gap: 6, justifyContent: 'flex-end' },
  feed: { flex: 1, marginBottom: -6, marginLeft: -10 },
  group: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginRight: 'auto',
    maxWidth: '100%',
  },
  heart: { width: 44, alignItems: 'center' },
  button: {
    minWidth: 44,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 1,
  },
  count: { minWidth: 44 },
  countButton: {
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  comments: { gap: 7 },
  pressed: { opacity: 0.55 },
  label: { color: homeColors.controlText, fontWeight: '500', flexShrink: 1 },
  error: { color: homeColors.danger, flexShrink: 1, marginLeft: 8 },
});

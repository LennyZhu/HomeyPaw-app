import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient, useQuery, skipToken } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/app-text';
import { lightColors } from '@/theme';
import { homeColors } from '@/theme/home-and-tabs';
import { classifyInteractionError, type Summary } from './interaction-rpc';
import type { Journal, LikeSession } from './use-journal-likes';
import { PostLikersSheet } from './post-likers-sheet';

export function PostLikeAction({
  session,
  post,
  feed,
  standalone,
}: {
  session: LikeSession;
  post: Journal;
  feed?: boolean;
  standalone?: StyleProp<ViewStyle>;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const queryKey = session.summaryKey(post.id);
  // Pin the observed summary while mounted. Only the page loader makes requests.
  useQuery({ queryKey, queryFn: skipToken, enabled: false });
  const summary = useSyncExternalStore(client.getQueryCache().subscribe, () =>
    client.getQueryData<Summary & { pending: boolean }>(queryKey),
  );
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState<'network' | 'failed'>();
  if (!summary || !session.isActive()) return null;
  const { like_count: count, liked_by_me: liked, pending } = summary;
  const canChange =
    session.role === 'owner' || session.role === 'member' || liked;
  if (!canChange && !count && !failure) return null;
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
  const controls = (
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
            <AppText style={styles.label} variant="subheadline">
              {t('posts.likes.add')}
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
            setOpen(true);
          }}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          {!canChange ? heart : null}
          <AppText variant="subheadline" style={styles.label}>
            {label}
          </AppText>
        </Pressable>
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
      {open && count > 0 ? (
        <PostLikersSheet
          session={session}
          post={post}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
  return standalone ? <View style={standalone}>{controls}</View> : controls;
}

const styles = StyleSheet.create({
  feed: { marginBottom: -6, marginLeft: -10 },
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
  pressed: { opacity: 0.55 },
  label: { color: homeColors.controlText, fontWeight: '500', flexShrink: 1 },
  error: { color: homeColors.danger, flexShrink: 1, marginLeft: 8 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { IconButton } from '@/components/icon-button';
import { tagIcons } from '@/features/journal/journal-feed';
import { Screen } from '@/components/screen';
import { useAuth } from '@/features/auth/auth-context';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import {
  usePetMembers,
  usePetPostAuthors,
} from '@/features/family/family-queries';
import { resolveHistoricalActorDisplayName } from '@/features/family/historical-actor';
import { formatDateOnly } from '@/features/pets/pet-dates';
import { spacing } from '@/theme';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';

import { PostActionsModal } from './components/post-actions-modal';
import { PostPhotoViewer } from './components/post-photo-viewer';
import { PostVideoThumbnail } from './components/post-video-thumbnail';
import { PostReadersModal } from './components/post-readers-modal';
import { usePostComments } from './interactions/post-comments-sheet';
import { PostLikeAction } from './interactions/post-like-action';
import { useJournalLikes } from './interactions/use-journal-likes';
import {
  useMarkPostRead,
  usePostReadReceipt,
  usePostReaders,
} from './post-read-queries';
import { DetailPhotoCarousel } from './components/detail-photo-carousel';
import {
  useDeletePost,
  usePost,
  usePostMediaUrls,
  usePostVideoThumbnailUrls,
} from './post-queries';
import { isPostReadAccessError } from './post-read-state';

function DetailHeader({
  children,
  onBack,
  onActions,
}: {
  children?: ReactNode;
  onBack: () => void;
  onActions?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.topBar}>
      <IconButton
        accessibilityLabel={t('common.back')}
        color={homeColors.text}
        size={24}
        icon="chevron-back"
        style={styles.navButton}
        onPress={onBack}
      />
      {children}
      {onActions ? (
        <IconButton
          accessibilityLabel={t('posts.actions.title')}
          color={homeColors.text}
          size={24}
          icon="ellipsis-horizontal"
          style={styles.navButton}
          onPress={onActions}
        />
      ) : null}
    </View>
  );
}

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { i18n, t } = useTranslation();
  const router = useRouter();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const mediaMaxHeight =
    Math.max(1, height - insets.top - insets.bottom) * 0.65;
  const { user } = useAuth();
  const postQuery = usePost(id);
  const deletePost = useDeletePost();
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [actionsVisible, setActionsVisible] = useState(false);
  const [readersVisible, setReadersVisible] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const paths =
    postQuery.data?.post_media.map((item) => item.storage_path) ?? [];
  const urlsQuery = usePostMediaUrls(paths);
  const videoThumbnailPath =
    postQuery.data?.post_videos?.thumbnail_path ?? null;
  const videoThumbnailUrlsQuery = usePostVideoThumbnailUrls(
    videoThumbnailPath ? [videoThumbnailPath] : [],
    postQuery.data?.pet_id ?? null,
  );
  const mediaRecoveryAt = useRef(new Map<string, number>());
  const recoverPhotoUrl = useCallback(
    (storagePath: string) => {
      const lastRecoveryAt = mediaRecoveryAt.current.get(storagePath) ?? 0;
      if (Date.now() - lastRecoveryAt < 60_000) return;
      mediaRecoveryAt.current.set(storagePath, Date.now());
      void urlsQuery.refetchPath(storagePath).catch(() => {
        // The failed page keeps its manual retry action.
      });
    },
    [urlsQuery.refetchPath],
  );
  const lastVideoThumbnailRecoveryAt = useRef(0);
  const recoverVideoThumbnailUrl = useCallback(() => {
    if (Date.now() - lastVideoThumbnailRecoveryAt.current < 60_000) return;
    lastVideoThumbnailRecoveryAt.current = Date.now();
    void videoThumbnailUrlsQuery.refetch();
  }, [videoThumbnailUrlsQuery]);
  const post = postQuery.data;
  const membersQuery = usePetMembers(post?.pet_id ?? null);
  const authorsQuery = usePetPostAuthors(post?.pet_id ?? null);
  const contentReady =
    postQuery.isSuccess &&
    Boolean(post) &&
    !membersQuery.isError &&
    !authorsQuery.isError;
  const isViewing = usePostReadReceipt(post, contentReady);
  const readersQuery = usePostReaders(post, isViewing);
  const { session: likes } = useJournalLikes(
    user?.id,
    post?.pet_id ?? null,
    membersQuery.data?.find((member) => member.userId === user?.id)?.role,
    contentReady ? post : null,
  );
  const scroll = useRef<ScrollView>(null);
  const threadY = useRef(0);
  const {
    thread,
    composer,
    error: commentError,
  } = usePostComments(likes, post, {
    onSent: () =>
      scroll.current?.scrollTo({ y: threadY.current, animated: true }),
  });
  const markPostRead = useMarkPostRead();
  const openPhoto = (index: number) => {
    setViewerIndex(index);
    if (post && contentReady) void markPostRead(post);
  };
  const openVideo = () => {
    if (!post) return;
    if (contentReady) void markPostRead(post);
    router.push(`/posts/${post.id}/video` as Href);
  };
  const leaveDetail = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/journal');
    }
  };

  const performDelete = async () => {
    setDeleteError(null);

    try {
      await deletePost.mutateAsync(id);
      leaveDetail();
    } catch {
      setDeleteError(t('posts.errors.delete'));
    }
  };

  const confirmDelete = () => {
    if (Platform.OS === 'web') {
      if (globalThis.confirm(t('posts.delete.body'))) {
        void performDelete();
      }
      return;
    }

    Alert.alert(t('posts.delete.title'), t('posts.delete.body'), [
      { style: 'cancel', text: t('common.cancel') },
      {
        onPress: () => void performDelete(),
        style: 'destructive',
        text: t('posts.delete.action'),
      },
    ]);
  };

  const denied = [postQuery.error, membersQuery.error, authorsQuery.error].some(
    isPostReadAccessError,
  );
  const loadFailed =
    postQuery.isError || membersQuery.isError || authorsQuery.isError;
  if (
    postQuery.isPending ||
    !post ||
    membersQuery.isError ||
    authorsQuery.isError
  ) {
    return (
      <Screen modal style={styles.screen} contentContainerStyle={styles.frame}>
        <DetailHeader onBack={leaveDetail} />
        <ScrollView contentContainerStyle={styles.status}>
          {postQuery.isPending ? (
            <>
              <ActivityIndicator color={homeColors.text} />
              <AppText style={styles.secondary}>
                {t('posts.loading.detail')}
              </AppText>
            </>
          ) : (
            <>
              <Ionicons
                accessible={false}
                name={loadFailed ? 'alert-circle-outline' : 'book-outline'}
                size={32}
                color={homeColors.secondaryText}
              />
              <AppText style={styles.statusText}>
                {t(
                  loadFailed && !denied
                    ? 'posts.errors.load'
                    : 'posts.errors.notFound',
                )}
              </AppText>
              <AppButton
                label={t(loadFailed ? 'common.retry' : 'common.back')}
                onPress={
                  loadFailed
                    ? () => {
                        if (postQuery.isError) void postQuery.refetch();
                        if (post && membersQuery.isError)
                          void membersQuery.refetch();
                        if (post && authorsQuery.isError)
                          void authorsQuery.refetch();
                      }
                    : leaveDetail
                }
                style={styles.backButton}
              />
            </>
          )}
        </ScrollView>
      </Screen>
    );
  }

  const authorName = resolveHistoricalActorDisplayName({
    actorId: post.author_id,
    displayName: post.author_id
      ? authorsQuery.data?.find((author) => author.userId === post.author_id)
          ?.displayName
      : null,
    t,
  });
  const authorMember = post.author_id
    ? membersQuery.data?.find((member) => member.userId === post.author_id)
    : undefined;
  const authorDate = formatDateOnly(post.event_date, i18n.language);
  const authorTime = new Intl.DateTimeFormat(i18n.language, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(post.created_at));
  const authorAvatarLabel = t('posts.actions.authorAvatar', {
    name: authorName,
  });
  const isAuthor = post.author_id !== null && post.author_id === user?.id;
  const isOwner = membersQuery.data?.some(
    (member) => member.userId === user?.id && member.role === 'owner',
  );
  const canDelete = Boolean(isAuthor || isOwner);
  const showActions = () => {
    if (Platform.OS === 'web') {
      if (isAuthor) {
        router.push(`/posts/${post.id}/edit` as Href);
      } else if (canDelete) {
        confirmDelete();
      }
      return;
    }
    setActionsVisible(true);
  };

  return (
    <Screen modal style={styles.screen} contentContainerStyle={styles.frame}>
      <DetailHeader
        onBack={leaveDetail}
        onActions={canDelete ? showActions : undefined}
      >
        <View
          accessibilityLabel={authorAvatarLabel}
          accessibilityRole="image"
          accessible
        >
          <Avatar
            accessibilityLabel={authorAvatarLabel}
            name={authorName}
            size={36}
            fallbackColors={journalAvatarColors}
            source={createStorageImageSource(
              profileAvatarBucket,
              authorMember?.avatarPath ?? '',
              authorMember?.avatarUrl,
            )}
          />
        </View>
        <AppText
          accessibilityRole="header"
          accessibilityLabel={authorName}
          ellipsizeMode="tail"
          numberOfLines={1}
          style={styles.authorName}
          variant="headline"
        >
          {authorName}
        </AppText>
      </DetailHeader>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {post.post_media.length > 0 ? (
          <DetailPhotoCarousel
            key={post.id}
            maxHeight={mediaMaxHeight}
            media={post.post_media}
            urls={urlsQuery.data}
            loading={urlsQuery.isPending}
            onOpen={openPhoto}
            onImageError={recoverPhotoUrl}
            onRetry={urlsQuery.refetchPath}
          />
        ) : null}

        {post.post_videos ? (
          <PostVideoThumbnail
            journalStyle
            detailMaxHeight={mediaMaxHeight}
            hasLoadError={videoThumbnailUrlsQuery.isError}
            onRetry={() => void videoThumbnailUrlsQuery.refetch()}
            onImageError={recoverVideoThumbnailUrl}
            onPress={openVideo}
            thumbnailUrl={
              videoThumbnailUrlsQuery.data?.[post.post_videos.thumbnail_path] ??
              null
            }
            video={post.post_videos}
          />
        ) : null}

        <View style={styles.copy}>
          {post.content ? (
            <AppText style={styles.body} variant="body">
              {post.content}
            </AppText>
          ) : null}
          <View style={styles.authorMetadata}>
            <AppText
              style={styles.authorDate}
              tone="secondary"
              variant="footnote"
            >
              {authorDate} · {authorTime}
            </AppText>
            {post.tag ? (
              <View style={styles.tag}>
                <Ionicons
                  accessible={false}
                  name={tagIcons[post.tag]}
                  size={15}
                  color={homeColors.secondaryText}
                />
                <AppText style={styles.tagLabel} variant="caption">
                  {t(`posts.tags.${post.tag}`)}
                </AppText>
              </View>
            ) : null}
          </View>
          {post.location_name ? (
            <View style={styles.locationRow}>
              <Ionicons
                accessible={false}
                color={homeColors.secondaryText}
                name="location-outline"
                size={16}
              />
              <AppText
                style={styles.location}
                variant="footnote"
                tone="secondary"
              >
                {post.location_name}
              </AppText>
            </View>
          ) : null}

          {deleteError ? <AppText tone="error">{deleteError}</AppText> : null}
        </View>
        <View
          onLayout={(event) => {
            threadY.current = event.nativeEvent.layout.y;
          }}
        >
          {thread}
        </View>
      </ScrollView>
      {commentError}
      {likes || (readersQuery.isSuccess && readersQuery.data.length > 0) ? (
        <DetailInteractions
          composer={composer}
          likes={
            likes ? (
              <PostLikeAction
                key={[...likes.marker, post.id].join(':')}
                inline
                session={likes}
                post={post}
              />
            ) : null
          }
          count={
            readersQuery.isSuccess && readersQuery.data.length > 0
              ? readersQuery.data.length
              : null
          }
          onShowReaders={() => {
            setReadersVisible(true);
            void readersQuery.refetch({ cancelRefetch: false });
          }}
        />
      ) : null}

      {readersVisible ? (
        <PostReadersModal
          readers={readersQuery.isError ? [] : (readersQuery.data ?? [])}
          loading={readersQuery.isFetching}
          error={readersQuery.isError}
          onRetry={() => void readersQuery.refetch()}
          onClose={() => setReadersVisible(false)}
        />
      ) : null}

      <PostActionsModal
        canDelete={canDelete}
        canEdit={isAuthor}
        onCancel={() => setActionsVisible(false)}
        onDelete={() => {
          setActionsVisible(false);
          confirmDelete();
        }}
        onEdit={() => {
          setActionsVisible(false);
          router.push(`/posts/${post.id}/edit` as Href);
        }}
        visible={actionsVisible}
      />

      {viewerIndex !== null ? (
        <PostPhotoViewer
          hasLoadError={urlsQuery.isError}
          initialIndex={viewerIndex}
          isLoading={urlsQuery.isPending}
          media={post.post_media}
          mediaUrls={urlsQuery.data ?? {}}
          onClose={() => setViewerIndex(null)}
          onImageError={recoverPhotoUrl}
          visible
        />
      ) : null}
    </Screen>
  );
}

function DetailInteractions({
  composer,
  likes,
  count,
  onShowReaders,
}: {
  composer: ReactNode;
  likes: ReactNode;
  count: number | null;
  onShowReaders: () => void;
}) {
  const { t } = useTranslation();
  const label = count ? t('posts.readers.count', { count }) : undefined;
  return (
    <View style={styles.interactions}>
      {composer}
      {likes}
      {label ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={t('posts.readers.openHint')}
          hitSlop={spacing.sm}
          onPress={onShowReaders}
          style={styles.readersAction}
        >
          <Ionicons
            accessible={false}
            name="eye-outline"
            size={20}
            color={homeColors.secondaryText}
          />
          <AppText variant="footnote" style={styles.readerCount}>
            {count}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  authorMetadata: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  authorDate: { minWidth: 0, flexShrink: 1, color: homeColors.secondaryText },
  interactions: {
    columnGap: 6,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeColors.border,
    justifyContent: 'flex-end',
    backgroundColor: homeColors.surface,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  readersAction: {
    minWidth: 44,
    flexShrink: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  screen: { backgroundColor: homeColors.surface },
  frame: {
    paddingHorizontal: 0,
    maxWidth: Platform.OS === 'ios' && !Platform.isPad ? '100%' : 640,
  },
  scroll: { flex: 1 },
  secondary: { color: homeColors.secondaryText },
  status: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 14,
  },
  statusText: { color: homeColors.text, textAlign: 'center' },
  backButton: {
    backgroundColor: homeColors.controlText,
    borderRadius: 24,
    paddingHorizontal: 28,
    minHeight: 44,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 6,
  },
  navButton: { backgroundColor: 'transparent' },
  content: { paddingBottom: 24 },
  copy: { paddingHorizontal: 16, paddingTop: 14, gap: 12 },
  authorName: {
    flex: 1,
    minWidth: 0,
    marginHorizontal: 10,
    fontSize: 16,
    fontWeight: '600',
    color: homeColors.text,
  },
  readerCount: { color: homeColors.secondaryText, flexShrink: 1 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
    backgroundColor: homeColors.controlSurface,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagLabel: { color: homeColors.secondaryText, flexShrink: 1 },
  body: {
    width: '100%',
    color: homeColors.text,
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 26,
  },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  location: { color: homeColors.secondaryText, flexShrink: 1 },
});

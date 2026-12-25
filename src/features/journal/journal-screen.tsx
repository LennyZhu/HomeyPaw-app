import { contentStyles } from '@/components/content-container';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type Href, useRouter } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { LoadingView } from '@/components/loading-view';
import { useAuth } from '@/features/auth/auth-context';
import { resolveHistoricalActorDisplayName } from '@/features/family/historical-actor';
import {
  usePetMembers,
  usePetPostAuthors,
} from '@/features/family/family-queries';
import { parseDateOnly } from '@/features/pets/pet-dates';
import { useCurrentPet } from '@/features/pets/use-current-pet';
import { postMediaBucket } from '@/features/posts/post-media';
import {
  PhotoTile,
  PostMediaPreview,
} from '@/features/posts/components/post-media-preview';
import { PostPhotoViewer } from '@/features/posts/components/post-photo-viewer';
import { PostVideoThumbnail } from '@/features/posts/components/post-video-thumbnail';
import {
  useFeedReaderCounts,
  useMarkPostRead,
} from '@/features/posts/post-read-queries';
import { PostLikeAction } from '@/features/posts/interactions/post-like-action';
import { useJournalLikes } from '@/features/posts/interactions/use-journal-likes';
import { isPostReadAccessError } from '@/features/posts/post-read-state';
import {
  type PostWithMedia,
  usePostVideoThumbnailUrls,
  usePosts,
} from '@/features/posts/post-queries';
import { homeColors } from '@/theme/home-and-tabs';
import type { PostTag } from '@/types/database';
import { getUserAvatarInitial } from '@/components/avatar-initial';
import {
  createStorageImageSource,
  useStorageSignedUrls,
} from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { runManualRefresh } from '@/lib/manual-refresh';

import { JournalDateFilterModal } from './components/journal-date-filter-modal';
import {
  createJournalContextKey,
  createJournalListStateKey,
  formatAccessibleJournalDateRange,
  getJournalScrollOffset,
  setJournalScrollOffset,
} from './journal-browsing';
import { useJournalFilterStore } from './journal-browsing-state';
import { isJournalInitialLoading } from './manual-refresh';

import {
  journalFeedKey,
  journalMediaTypes,
  tagIcons,
  journalRows,
  type JournalItem,
  type JournalMediaType,
} from './journal-feed';

export default function JournalScreen() {
  const { i18n, t } = useTranslation();
  const router = useRouter();
  const tabBarHeight = useBottomTabBarHeight();
  const { user } = useAuth();
  const markPostRead = useMarkPostRead();
  const petsState = useCurrentPet();
  const petId = petsState.currentPetId;
  const journalContextKey = createJournalContextKey(user?.id, petId);
  const dateRange = useJournalFilterStore(
    (state) => state.filters[journalContextKey],
  );
  const setDateRange = useJournalFilterStore((state) => state.setFilter);
  const [media, setMedia] = useState<JournalMediaType>('all');
  const [tag, setTag] = useState<PostTag>();
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const filter = { media, search: search.trim() ? submittedSearch : '', tag };
  const filterKey = journalFeedKey(filter);
  const baseListStateKey = createJournalListStateKey(
    user?.id,
    petId,
    dateRange,
  );
  const listStateKey = filterKey
    ? `${baseListStateKey}:${JSON.stringify(filterKey)}`
    : baseListStateKey;
  useEffect(() => {
    const timeout = setTimeout(() => setSubmittedSearch(search.trim()), 300);
    return () => clearTimeout(timeout);
  }, [search]);
  const clearSearch = () => {
    setSearch('');
    setSubmittedSearch('');
  };
  const resetFilters = () => {
    setDateRange(journalContextKey, undefined);
    setTag(undefined);
    clearSearch();
  };
  const initialScrollOffset = getJournalScrollOffset(listStateKey);
  const listRef = useRef<FlatList<JournalItem[]>>(null);
  const renderedListStateKey = useRef(listStateKey);
  const postsQuery = usePosts(petId, dateRange, filter);
  const authorsQuery = usePetPostAuthors(petId);
  const membersQuery = usePetMembers(petId);
  const feedUnavailable =
    petsState.isError ||
    authorsQuery.isError ||
    membersQuery.isError ||
    isPostReadAccessError(postsQuery.error);
  const [isDateFilterOpen, setIsDateFilterOpen] = useState(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [photoSelection, setPhotoViewer] = useState<{
    contextKey: string;
    initialIndex: number;
    media: PostWithMedia['post_media'];
  } | null>(null);
  const photoViewer =
    !feedUnavailable && photoSelection?.contextKey === journalContextKey
      ? photoSelection
      : null;
  if (photoSelection && !photoViewer) setPhotoViewer(null);
  const posts = useMemo(
    () =>
      feedUnavailable
        ? []
        : (postsQuery.data?.pages.flatMap((page) => page.posts) ?? []),
    [feedUnavailable, postsQuery.data],
  );
  const entries = useMemo(() => journalRows(posts, media), [posts, media]);
  const previewPaths = useMemo(
    () =>
      media === 'videos'
        ? []
        : posts.flatMap((post) =>
            post.post_media.map((photo) => photo.storage_path),
          ),
    [media, posts],
  );
  const mediaUrlsQuery = useStorageSignedUrls(postMediaBucket, previewPaths, {
    batch: media === 'photos',
  });
  const videoThumbnailPaths = useMemo(
    () =>
      media === 'photos'
        ? []
        : posts.flatMap((post) =>
            post.post_videos ? [post.post_videos.thumbnail_path] : [],
          ),
    [media, posts],
  );
  const videoThumbnailUrlsQuery = usePostVideoThumbnailUrls(
    videoThumbnailPaths,
    petId,
  );
  const mediaRecoveryAt = useRef(new Map<string, number>());
  const recoverPhotoUrl = useCallback(
    (storagePath: string) => {
      const lastRecoveryAt = mediaRecoveryAt.current.get(storagePath) ?? 0;
      if (Date.now() - lastRecoveryAt < 60_000) return;
      mediaRecoveryAt.current.set(storagePath, Date.now());
      void mediaUrlsQuery.refetchPath(storagePath);
    },
    [mediaUrlsQuery],
  );
  const lastVideoThumbnailRecoveryAt = useRef(0);
  const recoverVideoThumbnailUrl = useCallback(() => {
    if (Date.now() - lastVideoThumbnailRecoveryAt.current < 60_000) return;
    lastVideoThumbnailRecoveryAt.current = Date.now();
    void videoThumbnailUrlsQuery.refetch();
  }, [videoThumbnailUrlsQuery]);
  const authors = useMemo(
    () =>
      Object.fromEntries(
        (authorsQuery.data ?? []).map((author) => [author.userId, author]),
      ),
    [authorsQuery.data],
  );
  const membersById = useMemo(
    () =>
      Object.fromEntries(
        (membersQuery.data ?? []).map((member) => [member.userId, member]),
      ),
    [membersQuery.data],
  );
  const currentRole = user ? membersById[user.id]?.role : undefined;
  const { session: likes, refresh: refreshLikes } = useJournalLikes(
    user?.id,
    petId,
    currentRole,
    media === 'all' ? posts : null,
  );
  const { counts, refresh: refreshReaders } = useFeedReaderCounts(
    media === 'all' && !feedUnavailable ? likes : undefined,
    postsQuery.data?.pages,
  );
  const refreshJournal = useCallback(
    () =>
      runManualRefresh(setIsManualRefreshing, () =>
        petId
          ? Promise.all([
              postsQuery.refetch().then((result) => {
                if (result.isSuccess && media === 'all') {
                  refreshLikes();
                  refreshReaders();
                }
                return result;
              }),
              authorsQuery.refetch(),
              membersQuery.refetch(),
              videoThumbnailUrlsQuery.refetch(),
            ])
          : petsState.refetch(),
      ),
    [
      authorsQuery,
      membersQuery,
      media,
      refreshLikes,
      refreshReaders,
      petId,
      petsState,
      postsQuery,
      videoThumbnailUrlsQuery,
    ],
  );
  const accessibleDateRangeLabel = dateRange
    ? formatAccessibleJournalDateRange(dateRange, i18n.language)
    : t('journal.filter.all');

  useEffect(() => {
    if (renderedListStateKey.current === listStateKey) return;
    renderedListStateKey.current = listStateKey;
    listRef.current?.scrollToOffset({
      animated: false,
      offset: initialScrollOffset,
    });
  }, [initialScrollOffset, listStateKey]);

  const renderEntry = (item: JournalItem) => {
    const author = item.post.author_id
      ? authors[item.post.author_id]
      : undefined;
    const authorMember = item.post.author_id
      ? membersById[item.post.author_id]
      : undefined;
    return (
      <JournalEntry
        key={item.id}
        mode={media}
        interactions={
          media === 'all' && likes ? (
            <PostLikeAction
              key={likes.marker.join(':')}
              feed
              readerCount={counts.get(item.post.id)}
              session={likes}
              post={item.post}
            />
          ) : null
        }
        photoIndex={item.photoIndex}
        authorName={resolveHistoricalActorDisplayName({
          actorId: item.post.author_id,
          displayName: author?.displayName,
          t,
        })}
        authorPhoto={createStorageImageSource(
          profileAvatarBucket,
          authorMember?.avatarPath ?? '',
          authorMember?.avatarUrl,
        )}
        mediaUrls={mediaUrlsQuery.data ?? {}}
        videoThumbnailUrls={videoThumbnailUrlsQuery.data ?? {}}
        onPhotoError={recoverPhotoUrl}
        mediaLoadError={mediaUrlsQuery.isError}
        onRetryPhoto={(path) => void mediaUrlsQuery.refetchPath(path)}
        videoLoadError={
          videoThumbnailUrlsQuery.isError ||
          (media === 'videos' &&
            videoThumbnailUrlsQuery.isSuccess &&
            Boolean(
              item.post.post_videos &&
              !videoThumbnailUrlsQuery.data[
                item.post.post_videos.thumbnail_path
              ],
            ))
        }
        onRetryVideo={() => void videoThumbnailUrlsQuery.refetch()}
        onVideoThumbnailError={recoverVideoThumbnailUrl}
        onOpenPhoto={(initialIndex) => {
          setPhotoViewer({
            contextKey: journalContextKey,
            initialIndex,
            media: item.post.post_media,
          });
          void markPostRead(item.post);
        }}
        onOpenVideo={() => {
          router.push(`/posts/${item.post.id}/video` as Href);
          void markPostRead(item.post);
        }}
        onPress={() => router.push(`/posts/${item.post.id}` as Href)}
        post={item.post}
      />
    );
  };

  if (petsState.isPending && !petsState.isError) {
    return <LoadingView label={t('pets.loading.list')} />;
  }

  const canCreate = currentRole === 'owner' || currentRole === 'member';
  const missingMembership = Boolean(
    petsState.currentPet && membersQuery.isSuccess && !currentRole,
  );
  const pageFailed =
    postsQuery.isFetchNextPageError && !feedUnavailable && !missingMembership;
  const awaitingResults =
    isJournalInitialLoading(
      Boolean(petsState.currentPet),
      postsQuery.data !== undefined,
      postsQuery.isPending,
    ) ||
    Boolean(
      petsState.currentPet &&
      (membersQuery.isPending ||
        authorsQuery.isPending ||
        postsQuery.isFetching ||
        search.trim() !== filter.search),
    );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <FlatList
        ListEmptyComponent={
          pageFailed ? null : feedUnavailable ||
            postsQuery.isError ||
            missingMembership ? (
            <JournalMessage
              title={t(
                missingMembership ||
                  [
                    postsQuery.error,
                    membersQuery.error,
                    authorsQuery.error,
                  ].some(isPostReadAccessError)
                  ? 'journal.accessUnavailable'
                  : 'posts.errors.load',
              )}
              action={t('common.retry')}
              onPress={() => {
                void petsState.refetch();
                if (!petId) return;
                void postsQuery.refetch();
                void authorsQuery.refetch();
                void membersQuery.refetch();
              }}
            />
          ) : awaitingResults ? (
            <ActivityIndicator
              color={homeColors.controlText}
              style={styles.emptyLoader}
            />
          ) : postsQuery.hasNextPage ? null : petsState.currentPet &&
            (dateRange || tag || filter.search) ? (
            <JournalEmptyState
              media={media}
              title={
                filter.search
                  ? t('journal.searchEmpty')
                  : filterKey
                    ? t('journal.filterEmpty')
                    : t('journal.filter.emptyTitle')
              }
              body={
                dateRange && !filterKey
                  ? t('journal.filter.emptyBody', {
                      range: accessibleDateRangeLabel,
                    })
                  : undefined
              }
              action={t('journal.clearFilters')}
              onPress={resetFilters}
            />
          ) : petsState.currentPet ? (
            <JournalEmptyState
              media={media}
              title={
                media === 'photos'
                  ? t('journal.noPhotos')
                  : media === 'videos'
                    ? t('journal.noVideos')
                    : t('journal.noEntries')
              }
              body={t(`journal.emptyBody.${media}`)}
              {...(canCreate
                ? {
                    action: t('posts.empty.action'),
                    onPress: () => router.push('/posts/new'),
                  }
                : {})}
            />
          ) : (
            <JournalMessage
              title={t('posts.empty.noPetTitle')}
              body={t('posts.empty.noPetBody')}
            />
          )
        }
        ListFooterComponent={
          postsQuery.isFetchingNextPage ? (
            <ActivityIndicator
              color={homeColors.controlText}
              style={styles.footerLoader}
            />
          ) : pageFailed ? (
            <JournalMessage
              title={t('posts.errors.load')}
              action={t('common.retry')}
              onPress={() => void postsQuery.fetchNextPage()}
            />
          ) : null
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <AppText
                accessibilityRole="header"
                style={styles.title}
                variant="title1"
              >
                {t('journal.title')}
              </AppText>
              {petsState.currentPet ? (
                <>
                  <JournalIcon
                    label={t('journal.search')}
                    icon="search-outline"
                    onPress={() => setSearchOpen(true)}
                  />
                  <JournalIcon
                    label={t('journal.filter.accessibility', {
                      range: accessibleDateRangeLabel,
                    })}
                    icon="options-outline"
                    active={Boolean(dateRange || tag)}
                    onPress={() => {
                      Keyboard.dismiss();
                      setIsDateFilterOpen(true);
                    }}
                  />
                </>
              ) : null}
            </View>
            {searchOpen && petsState.currentPet ? (
              <View style={styles.searchRow}>
                <View style={styles.searchField}>
                  <TextInput
                    accessibilityLabel={t('journal.search')}
                    autoFocus
                    maxLength={160}
                    onChangeText={setSearch}
                    onSubmitEditing={() => setSubmittedSearch(search.trim())}
                    placeholder={t('journal.searchPlaceholder')}
                    placeholderTextColor={homeColors.secondaryText}
                    returnKeyType="search"
                    style={styles.searchInput}
                    value={search}
                  />
                  {search ? (
                    <JournalIcon
                      label={t('journal.clearSearch')}
                      icon="close-circle-outline"
                      onPress={clearSearch}
                    />
                  ) : null}
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    clearSearch();
                    setSearchOpen(false);
                    Keyboard.dismiss();
                  }}
                  style={styles.messageAction}
                >
                  <AppText style={styles.actionText}>
                    {t('common.cancel')}
                  </AppText>
                </Pressable>
              </View>
            ) : null}
            <View style={styles.categories}>
              {journalMediaTypes.map((type, index) => (
                <View key={type} style={styles.categorySlot}>
                  {index > 0 ? <View style={styles.categoryDivider} /> : null}
                  <Pressable
                    accessibilityRole="tab"
                    accessibilityState={{ selected: media === type }}
                    onPress={() => setMedia(type)}
                    style={styles.categoryTarget}
                  >
                    <View
                      style={[
                        styles.categoryPill,
                        media === type && styles.categorySelected,
                      ]}
                    >
                      <AppText
                        style={[
                          styles.categoryLabel,
                          media === type && styles.categorySelectedText,
                        ]}
                      >
                        {t(`journal.media.${type}`)}
                      </AppText>
                    </View>
                  </Pressable>
                </View>
              ))}
            </View>
            {entries.length > 0 &&
            postsQuery.isRefetchError &&
            !postsQuery.isFetchNextPageError &&
            !feedUnavailable ? (
              <JournalMessage
                title={t('posts.errors.load')}
                action={t('common.retry')}
                onPress={() => void postsQuery.refetch()}
              />
            ) : null}
          </View>
        }
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: tabBarHeight + 24 },
        ]}
        contentOffset={{ x: 0, y: initialScrollOffset }}
        data={entries}
        extraData={mediaUrlsQuery.data}
        initialNumToRender={8}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(row) => media + ':' + row[0]!.id}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        maxToRenderPerBatch={8}
        onEndReached={() => {
          if (
            postsQuery.hasNextPage &&
            !feedUnavailable &&
            !postsQuery.isFetching &&
            !postsQuery.isFetchNextPageError
          ) {
            void postsQuery.fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.35}
        onScroll={(event) =>
          setJournalScrollOffset(
            listStateKey,
            event.nativeEvent.contentOffset.y,
          )
        }
        refreshControl={
          <RefreshControl
            onRefresh={() => void refreshJournal()}
            refreshing={isManualRefreshing}
            tintColor={homeColors.controlText}
          />
        }
        ref={listRef}
        renderItem={({ item: row }) => {
          if (media === 'all') return renderEntry(row[0]!);
          const columns = media === 'photos' ? 3 : 2;
          return (
            <View style={styles.libraryRow}>
              {row.map(renderEntry)}
              {Array.from({ length: columns - row.length }, (_, index) => (
                <View key={`spacer-${index}`} style={styles.libraryCell} />
              ))}
            </View>
          );
        }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={100}
        style={styles.list}
        updateCellsBatchingPeriod={50}
        windowSize={7}
      />

      {isDateFilterOpen ? (
        <JournalDateFilterModal
          onApply={(range) => setDateRange(journalContextKey, range)}
          onSelectTag={setTag}
          onClear={() => {
            setTag(undefined);
            setDateRange(journalContextKey, undefined);
          }}
          petName={petsState.currentPet?.name}
          tag={tag}
          onClose={() => setIsDateFilterOpen(false)}
          range={dateRange}
          visible
        />
      ) : null}
      {photoViewer ? (
        <PostPhotoViewer
          hasLoadError={mediaUrlsQuery.isError}
          initialIndex={photoViewer.initialIndex}
          isLoading={mediaUrlsQuery.isPending}
          media={photoViewer.media}
          mediaUrls={mediaUrlsQuery.data ?? {}}
          onClose={() => setPhotoViewer(null)}
          onImageError={recoverPhotoUrl}
          visible
        />
      ) : null}
    </SafeAreaView>
  );
}

function JournalIcon({
  label,
  icon,
  onPress,
  active,
}: {
  label: string;
  icon: 'search-outline' | 'options-outline' | 'close-circle-outline';
  onPress: () => void;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.filterAction, pressed && styles.pressed]}
    >
      <Ionicons
        accessible={false}
        color={homeColors.text}
        name={icon}
        size={22}
      />
      {active ? <View style={styles.activeDot} /> : null}
    </Pressable>
  );
}

const emptyIcons = {
  all: 'book-outline',
  photos: 'images-outline',
  videos: 'videocam-outline',
} as const;

function JournalEmptyState({
  media,
  title,
  body,
  action,
  onPress,
}: {
  media: JournalMediaType;
  title: string;
  body?: string | undefined;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <Ionicons
          accessible={false}
          name={emptyIcons[media]}
          color={homeColors.controlSecondaryText}
          size={28}
        />
      </View>
      <AppText
        accessibilityRole="header"
        variant="headline"
        style={styles.emptyTitle}
      >
        {title}
      </AppText>
      {body ? (
        <AppText style={styles.emptyBody} variant="subheadline">
          {body}
        </AppText>
      ) : null}
      {action && onPress ? (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={({ pressed }) => [
            styles.emptyButton,
            pressed && styles.pressed,
          ]}
        >
          <AppText style={styles.emptyButtonText} variant="subheadline">
            {action}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

function JournalMessage({
  title,
  body,
  action,
  onPress,
}: {
  title: string;
  body?: string | undefined;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={styles.messageState}>
      <AppText style={styles.actionText} variant="headline">
        {title}
      </AppText>
      {body ? (
        <AppText style={styles.secondary} variant="subheadline">
          {body}
        </AppText>
      ) : null}
      {action && onPress ? (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={styles.messageAction}
        >
          <AppText style={styles.actionText} variant="subheadline">
            {action}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

type JournalPostProps = {
  authorName: string;
  interactions?: ReactNode;
  authorPhoto: ReturnType<typeof createStorageImageSource>;
  mediaLoadError: boolean;
  onRetryPhoto: (path: string) => void;
  videoLoadError: boolean;
  onRetryVideo: () => void;
  mediaUrls: Record<string, string>;
  videoThumbnailUrls: Record<string, string>;
  onPhotoError: (storagePath: string) => void;
  onVideoThumbnailError: () => void;
  onOpenPhoto: (index: number) => void;
  onOpenVideo: () => void;
  onPress: () => void;
  post: PostWithMedia;
};

function JournalEntry({
  mode,
  photoIndex,
  ...props
}: JournalPostProps & {
  mode: JournalMediaType;
  photoIndex: number | undefined;
}) {
  const { post } = props;
  if (mode === 'all') return <JournalPost {...props} />;
  if (mode === 'photos' && photoIndex !== undefined) {
    const photo = post.post_media[photoIndex];
    if (!photo) return null;
    return (
      <PhotoTile
        item={photo}
        index={photoIndex}
        remaining={0}
        source={createStorageImageSource(
          postMediaBucket,
          photo.storage_path,
          props.mediaUrls[photo.storage_path],
        )}
        style={styles.albumPhoto}
        hasLoadError={props.mediaLoadError}
        onImageError={props.onPhotoError}
        onPhotoPress={props.onOpenPhoto}
        onOpenEntry={props.onPress}
        onRetry={props.onRetryPhoto}
      />
    );
  }
  const video = post.post_videos;
  if (!video) return null;
  return (
    <View style={styles.libraryCell}>
      <PostVideoThumbnail
        library
        journalStyle
        video={video}
        thumbnailUrl={props.videoThumbnailUrls[video.thumbnail_path] ?? null}
        onPress={props.onOpenVideo}
        onImageError={props.onVideoThumbnailError}
        hasLoadError={props.videoLoadError}
        onRetry={props.onRetryVideo}
      />
    </View>
  );
}

function JournalPost({
  authorName,
  interactions,
  authorPhoto,
  mediaLoadError,
  onRetryPhoto,
  videoLoadError,
  onRetryVideo,
  mediaUrls,
  videoThumbnailUrls,
  onPhotoError,
  onVideoThumbnailError,
  onOpenPhoto,
  onOpenVideo,
  onPress,
  post,
}: JournalPostProps) {
  const { i18n, t } = useTranslation();
  const [isContentTruncated, setIsContentTruncated] = useState(false);
  const [failedAvatarUri, setFailedAvatarUri] = useState<string>();
  const avatarUri = authorPhoto?.uri;

  const eventDate = parseDateOnly(post.event_date);
  const created = new Date(post.created_at);
  const date = eventDate
    ? new Intl.DateTimeFormat(i18n.language, {
        month: 'short',
        day: 'numeric',
        ...(eventDate.getFullYear() !== new Date().getFullYear()
          ? { year: 'numeric' }
          : {}),
      }).format(eventDate)
    : post.event_date;
  const time = Number.isNaN(created.getTime())
    ? ''
    : new Intl.DateTimeFormat(i18n.language, {
        hour: '2-digit',
        minute: '2-digit',
      }).format(created);
  const content = post.content?.trim();
  return (
    <View style={styles.entry}>
      <Pressable
        accessible={false}
        onPress={onPress}
        style={({ pressed }) => [
          styles.entryContent,
          pressed && styles.pressed,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={(event) => {
            event.stopPropagation();
            onPress();
          }}
          style={styles.metaRow}
        >
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.avatar}
          >
            <AppText style={styles.avatarInitial} maxFontSizeMultiplier={1.4}>
              {getUserAvatarInitial(authorName)}
            </AppText>
            {avatarUri && avatarUri !== failedAvatarUri ? (
              <Image
                source={authorPhoto}
                recyclingKey={authorPhoto.cacheKey ?? avatarUri}
                contentFit="cover"
                cachePolicy="memory-disk"
                onError={() => setFailedAvatarUri(avatarUri)}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
          </View>
          <View style={styles.authorCopy}>
            <AppText
              ellipsizeMode="tail"
              numberOfLines={1}
              style={styles.author}
              variant="subheadline"
            >
              {authorName}
            </AppText>
            <AppText style={styles.secondary} variant="caption">
              {date}
              {time ? ` ${time}` : null}
            </AppText>
          </View>
          {post.tag ? (
            <View style={styles.tag}>
              <Ionicons
                accessible={false}
                name={tagIcons[post.tag]}
                size={15}
                color={homeColors.text}
              />
              <AppText style={styles.tagLabel} variant="caption">
                {t(`posts.tags.${post.tag}`)}
              </AppText>
            </View>
          ) : null}
        </Pressable>
        <PostMediaPreview
          media={post.post_media}
          mediaUrls={mediaUrls}
          onImageError={onPhotoError}
          hasLoadError={mediaLoadError}
          onRetry={onRetryPhoto}
          onPhotoPress={onOpenPhoto}
        />
        {post.post_videos ? (
          <PostVideoThumbnail
            onImageError={onVideoThumbnailError}
            journalStyle
            hasLoadError={videoLoadError}
            onRetry={onRetryVideo}
            onPress={onOpenVideo}
            thumbnailUrl={
              videoThumbnailUrls[post.post_videos.thumbnail_path] ?? null
            }
            video={post.post_videos}
          />
        ) : null}
        {content ? (
          <View style={styles.contentCopy}>
            <AppText style={styles.body} numberOfLines={3}>
              {content}
            </AppText>
            <AppText
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              onTextLayout={(event) =>
                setIsContentTruncated(event.nativeEvent.lines.length > 3)
              }
              style={[styles.body, styles.contentMeasure]}
            >
              {content}
            </AppText>
            {isContentTruncated ? (
              <AppText style={styles.secondary} variant="footnote">
                {t('journal.readMore')}
              </AppText>
            ) : null}
          </View>
        ) : null}
        {post.location_name ? (
          <View style={styles.locationRow}>
            <Ionicons
              color={homeColors.secondaryText}
              name="location-outline"
              size={16}
            />
            <AppText
              style={[styles.secondary, styles.location]}
              variant="footnote"
            >
              {post.location_name}
            </AppText>
          </View>
        ) : null}
      </Pressable>
      {interactions ? (
        <View style={styles.interactions}>{interactions}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  libraryRow: { flexDirection: 'row', gap: 4, marginBottom: 4 },
  libraryCell: { flex: 1 },
  albumPhoto: { flex: 1, aspectRatio: 1, borderRadius: 8 },
  safeArea: { flex: 1, backgroundColor: homeColors.background },
  list: { flex: 1, width: '100%' },
  listContent: {
    ...contentStyles.readable,
    flexGrow: 1,
    paddingHorizontal: 16,
  },
  header: { paddingTop: 8, paddingBottom: 12, gap: 6 },
  titleRow: {
    minHeight: 52,
    alignItems: 'center',
    flexDirection: 'row',
    paddingStart: 6,
    gap: 4,
  },
  title: {
    flex: 1,
    color: homeColors.text,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '600',
  },
  filterAction: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeDot: {
    position: 'absolute',
    top: 8,
    end: 7,
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: homeColors.controlText,
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchField: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: homeColors.controlSurface,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    fontSize: 16,
    color: homeColors.text,
  },
  categories: { flexDirection: 'row', flexWrap: 'wrap', paddingStart: 4 },
  categorySlot: { flexDirection: 'row', alignItems: 'center' },
  categoryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 12,
    backgroundColor: homeColors.secondaryText,
    opacity: 0.55,
    marginHorizontal: 9,
  },
  categoryTarget: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  categoryPill: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 4 },
  categorySelected: { backgroundColor: homeColors.controlText },
  categoryLabel: {
    color: homeColors.text,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    textAlign: 'center',
  },
  categorySelectedText: { color: homeColors.surface },
  entry: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 14,
    marginBottom: 10,
  },
  entryContent: { gap: 8 },
  metaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    minHeight: 44,
    gap: 8,
  },
  authorCopy: { flex: 1, minWidth: 72 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: homeColors.controlSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: homeColors.avatarInitial,
    fontSize: 15,
    fontWeight: '600',
  },
  author: { fontSize: 16, fontWeight: '600', color: homeColors.text },
  secondary: { color: homeColors.secondaryText },
  tag: {
    backgroundColor: homeColors.controlSurface,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
  },
  tagLabel: { color: homeColors.text, flexShrink: 1 },
  body: {
    color: homeColors.text,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
  },
  contentCopy: { gap: 4 },
  contentMeasure: {
    left: 0,
    opacity: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: -1,
  },
  location: { flexShrink: 1 },
  locationRow: { alignItems: 'center', flexDirection: 'row', gap: 4 },
  interactions: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  emptyLoader: { paddingTop: 32 },
  emptyState: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 24,
    paddingBottom: 72,
    paddingHorizontal: 12,
    gap: 6,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EAEAE8',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  emptyTitle: { color: homeColors.text, textAlign: 'center' },
  emptyBody: {
    color: homeColors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  emptyButton: {
    marginTop: 12,
    minHeight: 44,
    minWidth: 44,
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 999,
    backgroundColor: homeColors.controlText,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyButtonText: {
    color: homeColors.surface,
    fontWeight: '600',
    textAlign: 'center',
  },
  messageState: { alignItems: 'flex-start', gap: 8, paddingVertical: 20 },
  messageAction: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  actionText: { color: homeColors.text, fontWeight: '600', flexShrink: 1 },
  footerLoader: { padding: 20 },
  pressed: { opacity: 0.7 },
});

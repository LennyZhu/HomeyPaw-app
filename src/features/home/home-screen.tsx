import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import type { ComponentProps, ReactNode } from 'react';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Pressable,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { formatCareTime, getLocalDateOnly } from '@/features/care/care-date';
import { useCarePerformers, useTodayCare } from '@/features/care/care-queries';
import { careLogLabel, careTypeIcons } from '@/features/care/care-types';
import {
  usePetMembers,
  usePetPostAuthors,
} from '@/features/family/family-queries';
import { resolveHistoricalActorDisplayName } from '@/features/family/historical-actor';
import { useCurrentFamily } from '@/features/family/use-current-family';
import { getCareCoverAssets } from '@/features/home/care-cover-assets';
import { useLaterReminder } from '@/features/home/next-reminder';
import { TodayTodos } from '@/features/home/components/today-todos';
import { HomeAvatar } from '@/features/home/components/home-avatar';
import { HomeSectionHeader } from '@/features/home/components/home-section-header';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { petAvatarBucket } from '@/features/pets/pet-avatar';
import { PetSwitcherModal } from '@/features/pets/components/pet-switcher-modal';
import {
  formatDateOnly,
  getCompanionDays,
  parseDateOnly,
} from '@/features/pets/pet-dates';
import { getPetSummaryLabel } from '@/features/pets/pet-display';
import { usePet, usePetAvatarUrl } from '@/features/pets/pet-queries';
import { useCurrentPet } from '@/features/pets/use-current-pet';
import { useCareTaskOccurrences } from '@/features/reminders/care-task-queries';
import { HomeScheduleCard } from '@/features/schedule/components/home-schedule-card';
import { invalidateCareSchedule } from '@/features/schedule/care-schedule-queries';
import {
  type PostWithMedia,
  usePostMediaUrls,
  usePostVideoThumbnailUrls,
  usePosts,
} from '@/features/posts/post-queries';
import { postMediaBucket } from '@/features/posts/post-media';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { homeCardShadow, homeColors, homeLayout } from '@/theme/home-and-tabs';
import type { CareLog } from '@/types/database';
import { useAuth } from '@/features/auth/auth-context';
import { runManualRefresh } from '@/lib/manual-refresh';

export default function HomeScreen() {
  const router = useRouter();
  const tabBarHeight = useBottomTabBarHeight();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { i18n, t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const petsState = useCurrentPet();
  const { currentMembership } = useCurrentFamily();
  const canUseEmptyPetAction =
    !petsState.currentFamilyId || currentMembership?.role === 'owner';
  const petId = petsState.currentPetId;
  const petQuery = usePet(petId ?? '');
  const postsQuery = usePosts(petId);
  const membersQuery = usePetMembers(petId);
  const authorsQuery = usePetPostAuthors(petId);
  const [localToday, setLocalToday] = useState(getLocalDateOnly);
  const [selectedScheduleDate, setSelectedScheduleDate] =
    useState(getLocalDateOnly);
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const reminderWindow = useMemo(() => {
    const [year = 1970, month = 1, day = 1] = localToday.split('-').map(Number);
    const start = new Date(year, month - 1, day);
    const tomorrow = new Date(year, month - 1, day + 1);
    const end = new Date(year, month - 1, day + 31);
    return { end, start, tomorrow };
  }, [localToday]);
  const reminderQuery = useCareTaskOccurrences(
    petId,
    reminderWindow.start,
    reminderWindow.end,
  );
  const todayCareQuery = useTodayCare(petId, localToday);
  const carePerformersQuery = useCarePerformers(petId);
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const pet = petQuery.data ?? petsState.currentPet;
  const avatarPath = pet?.avatar_path ?? null;
  const avatarQuery = usePetAvatarUrl(avatarPath);
  const petPhoto = createStorageImageSource(
    petAvatarBucket,
    avatarPath ?? '',
    avatarQuery.data,
  );
  const avatarRecovery = useRef<{ path: string; time: number } | null>(null);
  const recoverPetPhoto = () => {
    if (!avatarPath) return;
    const lastRecovery = avatarRecovery.current;
    if (
      lastRecovery?.path === avatarPath &&
      Date.now() - lastRecovery.time < 60_000
    ) {
      return;
    }
    avatarRecovery.current = { path: avatarPath, time: Date.now() };
    void avatarQuery.refetch();
  };
  const recentPosts = useMemo(
    () => postsQuery.data?.pages[0]?.posts.slice(0, 3) ?? [],
    [postsQuery.data],
  );
  const previewPaths = useMemo(
    () =>
      recentPosts.flatMap((post) =>
        post.post_media.slice(0, 4).map((media) => media.storage_path),
      ),
    [recentPosts],
  );
  const mediaUrlsQuery = usePostMediaUrls(previewPaths);
  const videoThumbnailPaths = useMemo(
    () =>
      recentPosts.flatMap((post) =>
        post.post_videos ? [post.post_videos.thumbnail_path] : [],
      ),
    [recentPosts],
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
  const authorNames = useMemo(
    () =>
      Object.fromEntries(
        (authorsQuery.data ?? []).map((author) => [
          author.userId,
          author.displayName,
        ]),
      ),
    [authorsQuery.data],
  );
  const companionDays = pet ? getCompanionDays(pet.adoption_date) : null;
  const petSummary = [
    pet ? getPetSummaryLabel(pet, t) : null,
    companionDays !== null && companionDays > 0
      ? t('home.companionDays', {
          days: new Intl.NumberFormat(i18n.language).format(companionDays),
        })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const carePerformerNames = useMemo(
    () =>
      Object.fromEntries(
        (carePerformersQuery.data ?? []).map((performer) => [
          performer.userId,
          performer.displayName,
        ]),
      ),
    [carePerformersQuery.data],
  );
  // The occurrence RPC already unifies linked shifts by task and scheduled instant.
  const pending = useMemo(
    () =>
      (reminderQuery.data ?? []).filter(
        (item) =>
          !item.completion_id &&
          new Date(item.scheduled_for) < reminderWindow.tomorrow,
      ),
    [reminderQuery.data, reminderWindow],
  );
  const next = reminderQuery.data?.find(
    (item) =>
      !item.completion_id &&
      new Date(item.scheduled_for) >= reminderWindow.tomorrow,
  );
  const needsLater = Boolean(
    reminderQuery.data && !reminderQuery.isError && !pending.length && !next,
  );
  const later = useLaterReminder(
    user?.id,
    petId,
    reminderWindow.end,
    needsLater,
  );
  const reminderAttentionCount = pending.filter(
    (item) => new Date(item.scheduled_for) <= currentTime,
  ).length;

  const refreshHome = async () => {
    if (!petId) return;
    setLocalToday(getLocalDateOnly());
    setCurrentTime(new Date());
    await runManualRefresh(setIsRefreshing, () =>
      Promise.all([
        petQuery.refetch(),
        postsQuery.refetch(),
        membersQuery.refetch(),
        authorsQuery.refetch(),
        todayCareQuery.refetch(),
        carePerformersQuery.refetch(),
        reminderQuery.refetch(),
        needsLater && later.refetch(),
        invalidateCareSchedule(queryClient, user?.id, petId),
      ]),
    );
  };

  useFocusEffect(
    useCallback(() => {
      const today = getLocalDateOnly();
      setLocalToday(today);
      setCurrentTime(new Date());
      setSelectedScheduleDate((selected) => selected || today);
    }, []),
  );

  useEffect(() => {
    const tick = () => {
      setCurrentTime(new Date());
      setLocalToday(getLocalDateOnly());
    };
    const timer = setInterval(tick, 30_000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, []);

  return (
    <Screen
      style={styles.screen}
      contentContainerStyle={[
        styles.screenContent,
        { paddingBottom: tabBarHeight + 12 },
      ]}
      refreshControl={
        <RefreshControl
          onRefresh={() => void refreshHome()}
          refreshing={isRefreshing}
          tintColor={homeColors.text}
        />
      }
      scroll
    >
      <View style={styles.topRow}>
        {pet ? (
          <Pressable
            accessibilityLabel={t('home.switchCurrentPet', {
              name: pet.name,
              summary: petSummary,
            })}
            accessibilityRole="button"
            onPress={() => setIsSwitcherOpen(true)}
            style={({ pressed }) => [
              styles.petHeader,
              pressed && styles.pressed,
            ]}
          >
            <HomeAvatar
              key={pet.id}
              name={pet.name}
              onError={recoverPetPhoto}
              size={64}
              source={petPhoto}
            />
            <View style={styles.petDetails}>
              <View style={styles.petNameRow}>
                <AppText style={styles.petName} variant="title2">
                  {pet.name}
                </AppText>
                <Ionicons
                  accessible={false}
                  color={homeColors.text}
                  name="chevron-down"
                  size={18}
                />
              </View>
              <AppText
                ellipsizeMode="tail"
                numberOfLines={1}
                style={styles.secondary}
                variant="subheadline"
              >
                {petSummary}
              </AppText>
            </View>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityLabel={
            reminderAttentionCount > 0
              ? t('reminders.badgeAccessibility', {
                  count: reminderAttentionCount,
                })
              : t('home.notifications')
          }
          accessibilityRole="button"
          accessibilityValue={{ text: String(reminderAttentionCount) }}
          onPress={() => router.push('/reminders')}
          style={({ pressed }) => [
            styles.reminderButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            accessible={false}
            color={homeColors.text}
            name="notifications-outline"
            size={25}
          />
          {reminderAttentionCount > 0 ? (
            <View style={styles.reminderBadge}>
              <AppText
                maxFontSizeMultiplier={1.3}
                style={styles.badgeText}
                variant="caption"
              >
                {Math.min(reminderAttentionCount, 9)}
                {reminderAttentionCount > 9 ? '+' : ''}
              </AppText>
            </View>
          ) : null}
        </Pressable>
      </View>

      {petsState.isPending ? (
        <SectionSkeleton label={t('home.loading')} height={156} />
      ) : null}

      {petsState.isError ? (
        <HomeError
          text={t('pets.errors.load')}
          onRetry={() => void petsState.refetch()}
        />
      ) : null}

      {petsState.isSuccess && !pet ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            body={t(
              petsState.currentFamilyId
                ? 'pets.empty.homeBody'
                : 'pets.empty.noFamilyHomeBody',
            )}
            icon="paw-outline"
            title={t('pets.empty.homeTitle')}
          />
          {canUseEmptyPetAction ? (
            <HomeAction
              label={t(
                petsState.currentFamilyId
                  ? 'pets.empty.action'
                  : 'family.create.action',
              )}
              onPress={() =>
                router.push(
                  petsState.currentFamilyId ? '/pets/new' : '/families/new',
                )
              }
            />
          ) : null}
          {!petsState.currentFamilyId ? (
            <HomeAction
              label={t('family.join.action')}
              onPress={() => router.push('/join-family' as Href)}
            />
          ) : null}
        </View>
      ) : null}

      {pet ? (
        <>
          <CareHero
            key={pet.id + localToday}
            pendingCount={
              reminderQuery.isError || !reminderQuery.data
                ? null
                : pending.length
            }
            todos={
              <TodayTodos
                pending={pending}
                next={
                  next ?? (needsLater ? (later.data ?? undefined) : undefined)
                }
                now={currentTime}
                canWrite={
                  petId === pet.id &&
                  (currentMembership?.role === 'owner' ||
                    currentMembership?.role === 'member')
                }
                loading={
                  reminderQuery.isPending || (needsLater && later.isPending)
                }
                failed={reminderQuery.isError || (needsLater && later.isError)}
                onRetry={() =>
                  void (needsLater ? later : reminderQuery).refetch()
                }
              />
            }
            count={todayCareQuery.data?.length ?? 0}
            isError={todayCareQuery.isError}
            isPending={todayCareQuery.isPending}
            onHistory={() => router.push('/care')}
            onRecord={() =>
              router.push({ pathname: '/create', params: { mode: 'care' } })
            }
            onRetry={() => void todayCareQuery.refetch()}
            species={pet.species}
          >
            {todayCareQuery.data?.slice(0, 3).map((log) => (
              <TodayCareRow
                key={log.id}
                log={log}
                performerName={resolveHistoricalActorDisplayName({
                  actorId: log.performed_by,
                  displayName: log.performed_by
                    ? carePerformerNames[log.performed_by]
                    : null,
                  t,
                })}
              />
            ))}
          </CareHero>

          <HomeScheduleCard
            canAddSchedule={
              currentMembership?.role === 'owner' ||
              currentMembership?.role === 'member'
            }
            onAccessLoss={petsState.refetch}
            petId={pet.id}
            selectedDate={selectedScheduleDate}
            setSelectedDate={setSelectedScheduleDate}
            today={localToday}
          />

          <HomeSection
            action={t('common.seeAll')}
            icon="image-outline"
            onAction={() => router.push('/journal')}
            title={t('home.recentActivity')}
          >
            {postsQuery.isPending ? (
              <SectionSkeleton label={t('home.loadingActivity')} height={88} />
            ) : recentPosts.length > 0 ? (
              <View style={styles.activityList}>
                {recentPosts.map((post) => (
                  <RecentActivity
                    authorName={resolveHistoricalActorDisplayName({
                      actorId: post.author_id,
                      displayName: post.author_id
                        ? authorNames[post.author_id]
                        : null,
                      t,
                    })}
                    currentYear={currentTime.getFullYear()}
                    largeText={fontScale > 1.2}
                    key={post.id}
                    mediaUrls={mediaUrlsQuery.data ?? {}}
                    videoThumbnailUrls={videoThumbnailUrlsQuery.data ?? {}}
                    onPhotoError={recoverPhotoUrl}
                    onVideoThumbnailError={recoverVideoThumbnailUrl}
                    onPress={() => router.push(`/posts/${post.id}` as Href)}
                    post={post}
                  />
                ))}
              </View>
            ) : !postsQuery.isError ? (
              <AppText style={styles.secondary} variant="subheadline">
                {t('home.noActivity')}
              </AppText>
            ) : null}
            {postsQuery.isError ? (
              <HomeError
                text={t('home.errors.activity')}
                onRetry={() => void postsQuery.refetch()}
              />
            ) : null}
          </HomeSection>

          <HomeSection icon="people-outline" title={t('home.family')}>
            {membersQuery.isPending ? (
              <SectionSkeleton
                label={t('family.members.loading')}
                height={52}
              />
            ) : membersQuery.isError && !membersQuery.data ? (
              <HomeError
                text={t('home.errors.members')}
                onRetry={() => void membersQuery.refetch()}
              />
            ) : (
              <Pressable
                accessibilityLabel={t('home.openFamilyMembers', {
                  count: membersQuery.data?.length ?? 0,
                })}
                accessibilityRole="button"
                onPress={() => router.push(`/pets/${pet.id}/members` as Href)}
                style={({ pressed }) => [
                  styles.familyRow,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.familyAvatars}>
                  {(membersQuery.data ?? []).slice(0, 3).map((member) => (
                    <View key={member.userId} style={styles.memberAvatar}>
                      <HomeAvatar
                        name={member.displayName}
                        size={36}
                        source={createStorageImageSource(
                          profileAvatarBucket,
                          member.avatarPath ?? '',
                          member.avatarUrl,
                        )}
                      />
                    </View>
                  ))}
                </View>
                <View style={styles.familyCopy}>
                  <AppText style={styles.familyTitle} variant="headline">
                    {t('home.familyCount', {
                      count: membersQuery.data?.length ?? 0,
                    })}
                  </AppText>
                  <AppText style={styles.secondary} variant="footnote">
                    {t('home.viewFamily')}
                  </AppText>
                </View>
                <Ionicons
                  accessible={false}
                  color={homeColors.controlSecondaryText}
                  name="chevron-forward"
                  size={18}
                />
              </Pressable>
            )}
          </HomeSection>

          {authorsQuery.isError ||
          carePerformersQuery.isError ||
          petQuery.isError ||
          (membersQuery.isError && membersQuery.data) ? (
            <HomeError
              text={t('home.errors.refresh')}
              onRetry={() => void refreshHome()}
            />
          ) : null}

          <PetSwitcherModal
            canAddPet={petsState.canAddPet}
            currentPetId={petId}
            onAddPet={() => {
              setIsSwitcherOpen(false);
              router.push('/pets/new');
            }}
            onClose={() => setIsSwitcherOpen(false)}
            onSelectPet={(selectedPetId) => {
              petsState.setCurrentPetId(selectedPetId);
              setIsSwitcherOpen(false);
            }}
            pets={petsState.pets}
            visible={isSwitcherOpen}
          />
        </>
      ) : null}
    </Screen>
  );
}

function HomeAction({
  label,
  onPress,
  variant = 'sage',
}: {
  label: string;
  onPress: () => void;
  variant?: 'sage' | 'neutral';
}) {
  const isNeutral = variant === 'neutral';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        isNeutral && styles.actionNeutral,
        pressed && styles.pressed,
      ]}
    >
      <AppText
        style={[styles.actionText, isNeutral && styles.actionNeutralText]}
        variant="subheadline"
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function HomeError({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.message}>
      <AppText
        accessibilityLiveRegion="polite"
        style={styles.errorText}
        variant="subheadline"
      >
        {text}
      </AppText>
      <HomeAction label={t('common.retry')} onPress={onRetry} />
    </View>
  );
}

function CareHero({
  children,
  count,
  pendingCount,
  todos,
  isError,
  isPending,
  onHistory,
  onRecord,
  onRetry,
  species,
}: {
  children: ReactNode;
  count: number;
  pendingCount: number | null;
  todos: ReactNode;
  isError: boolean;
  isPending: boolean;
  onHistory: () => void;
  onRecord: () => void;
  onRetry: () => void;
  species: string | null | undefined;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [failedCovers, setFailedCovers] = useState<number[]>([]);
  const localCover = getCareCoverAssets(species).find(
    (asset) => !failedCovers.includes(asset),
  );

  return (
    <View style={styles.card}>
      <View style={styles.hero}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {localCover !== undefined ? (
            <>
              <Image
                key={localCover}
                accessible={false}
                contentFit="cover"
                contentPosition="right center"
                source={localCover}
                style={StyleSheet.absoluteFill}
                onError={() =>
                  setFailedCovers((failed) => [...failed, localCover])
                }
              />
              <Image
                accessible={false}
                contentFit="fill"
                source={require('@/assets/home/care-hero-scrim.png')}
                style={StyleSheet.absoluteFill}
              />
            </>
          ) : null}
        </View>
        <View style={styles.careHeroContent}>
          <View style={styles.careHeroHeader}>
            <AppText
              accessibilityRole="header"
              style={styles.heroHeading}
              variant="title2"
            >
              {t('care.home.title')}
            </AppText>
            <Pressable
              accessibilityLabel={t('home.careHistory')}
              accessibilityRole="button"
              onPress={onHistory}
              style={({ pressed }) => [
                styles.careHistoryLink,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.careHistoryCaption}>
                <AppText style={styles.careHistoryLabel} variant="footnote">
                  {t('home.careHistory')}
                </AppText>
                <Ionicons
                  accessible={false}
                  color={homeColors.surface}
                  name="chevron-forward"
                  size={14}
                />
              </View>
            </Pressable>
          </View>
          <View style={styles.photoCopy}>
            <View style={styles.summary}>
              {count > 0 && !isError && !isPending ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  hitSlop={6}
                  style={styles.summaryLink}
                  onPress={() => setExpanded((value) => !value)}
                >
                  <AppText style={styles.heroStatus} variant="subheadline">
                    {t('home.careCount', { count })}
                  </AppText>
                  <Ionicons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color={homeColors.surface}
                  />
                </Pressable>
              ) : (
                <AppText style={styles.heroStatus} variant="subheadline">
                  {isPending
                    ? t('home.loadingCare')
                    : isError
                      ? t('home.errors.care')
                      : t('home.noCare')}
                </AppText>
              )}
              {pendingCount !== null ? (
                <AppText
                  accessibilityLiveRegion="polite"
                  style={styles.heroStatus}
                  variant="subheadline"
                >
                  · {t('home.pendingCount', { count: pendingCount })}
                </AppText>
              ) : null}
            </View>
            <HomeAction
              label={t('care.home.add')}
              onPress={onRecord}
              variant="neutral"
            />
          </View>
        </View>
      </View>
      {(expanded && count > 0) || isError ? (
        <View style={styles.careDetails}>
          {expanded && !isError ? children : null}
          {isError ? (
            <HomeAction label={t('common.retry')} onPress={onRetry} />
          ) : null}
        </View>
      ) : null}
      {todos}
    </View>
  );
}

function HomeSection({
  action,
  children,
  icon,
  onAction,
  title,
}: {
  action?: string;
  children: ReactNode;
  icon: ComponentProps<typeof Ionicons>['name'];
  onAction?: () => void;
  title: string;
}) {
  return (
    <View style={[styles.card, styles.section]}>
      <HomeSectionHeader
        action={action}
        icon={icon}
        onAction={onAction}
        title={title}
      />
      {children}
    </View>
  );
}

function RecentActivity({
  authorName,
  currentYear,
  largeText,
  mediaUrls,
  videoThumbnailUrls,
  onPhotoError,
  onVideoThumbnailError,
  onPress,
  post,
}: {
  authorName: string;
  currentYear: number;
  largeText: boolean;
  mediaUrls: Record<string, string>;
  videoThumbnailUrls: Record<string, string>;
  onPhotoError: (storagePath: string) => void;
  onVideoThumbnailError: () => void;
  onPress: () => void;
  post: PostWithMedia;
}) {
  const { i18n, t } = useTranslation();
  const [failedUri, setFailedUri] = useState<string>();
  const firstMedia = post.post_media[0];
  const video = post.post_videos;
  const thumbnailUrl = video ? videoThumbnailUrls[video.thumbnail_path] : null;
  const source = firstMedia
    ? createStorageImageSource(
        postMediaBucket,
        firstMedia.storage_path,
        mediaUrls[firstMedia.storage_path],
      )
    : thumbnailUrl
      ? { uri: thumbnailUrl }
      : null;
  const title = post.content?.trim() || t(`posts.tags.${post.tag ?? 'other'}`);
  const date = formatDateOnly(post.event_date, i18n.language);
  const eventDate = parseDateOnly(post.event_date);
  const shortDate = eventDate
    ? new Intl.DateTimeFormat(i18n.language, {
        day: 'numeric',
        month: 'short',
        ...(eventDate.getFullYear() === currentYear ? {} : { year: 'numeric' }),
      }).format(eventDate)
    : null;
  return (
    <Pressable
      accessibilityLabel={t('home.activityPreview', {
        title,
        author: authorName,
        date,
        kind: t(
          video
            ? 'home.videoEntry'
            : firstMedia
              ? 'home.photoEntry'
              : 'home.textEntry',
        ),
      })}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.activity, pressed && styles.pressed]}
    >
      <View style={styles.activityFrame}>
        {source?.uri && source.uri !== failedUri ? (
          <Image
            accessible={false}
            cachePolicy="memory-disk"
            contentFit="cover"
            recyclingKey={firstMedia?.id ?? video?.id ?? post.id}
            source={source}
            style={StyleSheet.absoluteFill}
            transition={140}
            onError={() => {
              setFailedUri(source.uri);
              if (firstMedia) onPhotoError(firstMedia.storage_path);
              else onVideoThumbnailError();
            }}
          />
        ) : (
          <Ionicons
            accessible={false}
            color={homeColors.sageInk}
            name={
              video
                ? 'videocam-outline'
                : firstMedia
                  ? 'image-outline'
                  : 'document-text-outline'
            }
            size={22}
          />
        )}
        {video && !firstMedia && source?.uri && source.uri !== failedUri ? (
          <View style={styles.activityPlay} pointerEvents="none">
            <Ionicons
              accessible={false}
              color={homeColors.surface}
              name="play"
              size={12}
            />
          </View>
        ) : null}
      </View>
      <AppText
        ellipsizeMode="tail"
        numberOfLines={largeText ? 2 : 1}
        style={styles.activityTitle}
        variant="footnote"
      >
        {title}
      </AppText>
      <View style={[styles.activityMeta, largeText && styles.activityMetaWrap]}>
        <AppText
          ellipsizeMode="tail"
          numberOfLines={largeText ? 2 : 1}
          style={[styles.activityCaption, styles.activityAuthor]}
          variant="caption"
        >
          {authorName}
        </AppText>
        {shortDate ? (
          <AppText
            numberOfLines={largeText ? 0 : 1}
            style={[styles.activityCaption, styles.activityDate]}
            variant="caption"
          >
            {`\u00a0·\u00a0${shortDate}`}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

function TodayCareRow({
  log,
  performerName,
}: {
  log: CareLog;
  performerName: string;
}) {
  const { i18n, t } = useTranslation();
  return (
    <View style={styles.careRow}>
      <Ionicons
        accessible={false}
        color={homeColors.sageInk}
        name={careTypeIcons[log.care_type]}
        size={20}
      />
      <View style={styles.careCopy}>
        <AppText style={styles.careTitle} variant="subheadline">
          {careLogLabel(log, t)}
        </AppText>
        <AppText style={styles.secondary} variant="footnote">
          {t('care.home.meta', {
            name: performerName,
            time: formatCareTime(log.occurred_at, log.time_zone, i18n.language),
          })}
        </AppText>
        {log.duration_minutes ? (
          <AppText style={styles.secondary} variant="footnote">
            {t('care.durationMinutes', { count: log.duration_minutes })}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

function SectionSkeleton({ height, label }: { height: number; label: string }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={[styles.skeleton, { height }]}
    />
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  screenContent: {
    paddingHorizontal: homeLayout.screenPadding,
    gap: homeLayout.sectionGap,
    paddingTop: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
  },
  reminderButton: {
    width: 44,
    height: 44,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    minWidth: 17,
    minHeight: 17,
    borderRadius: 10,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: homeColors.text,
  },
  badgeText: { fontSize: 10, lineHeight: 14, color: homeColors.surface },
  petHeader: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 2,
  },
  petDetails: { flex: 1, gap: 2 },
  petNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  petName: { color: homeColors.text, flexShrink: 1 },
  secondary: { color: homeColors.secondaryText },
  emptyWrap: { alignItems: 'center', gap: 8 },
  message: { alignItems: 'flex-start', gap: 6 },
  errorText: { color: homeColors.danger },
  action: {
    alignSelf: 'flex-start',
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 24,
    backgroundColor: homeColors.sageSoft,
  },
  actionText: {
    color: homeColors.sageInk,
    fontWeight: '600',
    textAlign: 'center',
  },
  actionNeutral: { backgroundColor: homeColors.surface },
  actionNeutralText: { color: homeColors.controlText },
  card: {
    backgroundColor: homeColors.surface,
    borderRadius: homeLayout.cardRadius,
    borderCurve: 'continuous',
    ...homeCardShadow,
  },
  section: {
    paddingHorizontal: homeLayout.cardPadding,
    paddingBottom: 12,
    paddingTop: 6,
    gap: 6,
  },
  hero: {
    position: 'relative',
    minHeight: 156,
    overflow: 'hidden',
    backgroundColor: '#3A3835',
    borderRadius: homeLayout.cardRadius,
    borderCurve: 'continuous',
  },
  careHeroContent: { padding: homeLayout.cardPadding, gap: 6 },
  careHeroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  photoCopy: { alignSelf: 'flex-start', maxWidth: '72%', gap: 8 },
  summary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 5,
  },
  summaryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    maxWidth: '100%',
  },
  careHistoryLink: {
    minHeight: 44,
    minWidth: 44,
    maxWidth: '45%',
    flexShrink: 1,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  careHistoryCaption: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 14,
    backgroundColor: 'rgba(16,16,16,0.58)',
  },
  careHistoryLabel: {
    color: homeColors.surface,
    flexShrink: 1,
    textAlign: 'right',
  },
  heroHeading: {
    color: homeColors.surface,
    fontWeight: '700',
    flexShrink: 1,
    maxWidth: '58%',
  },
  heroStatus: { color: homeColors.surface, flexShrink: 1 },
  careDetails: { gap: 10, padding: homeLayout.cardPadding },
  careRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  careCopy: { flex: 1, gap: 2 },
  careTitle: { color: homeColors.text, fontWeight: '600' },
  activityList: { flexDirection: 'row', gap: 10 },
  activity: { flex: 1, minWidth: 0, maxWidth: '33.333%', gap: 2 },
  activityFrame: {
    alignItems: 'center',
    aspectRatio: 1.3,
    backgroundColor: homeColors.sageSoft,
    borderRadius: homeLayout.imageRadius,
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 3,
  },
  activityTitle: {
    color: homeColors.text,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 17,
  },
  activityMeta: { marginTop: 'auto', flexDirection: 'row' },
  activityMetaWrap: { flexWrap: 'wrap' },
  activityAuthor: { flexShrink: 1 },
  activityDate: { flexShrink: 0, maxWidth: '100%' },
  activityCaption: {
    color: homeColors.secondaryText,
    fontSize: 11,
    fontWeight: '400',
    lineHeight: 14,
  },
  activityPlay: {
    position: 'absolute',
    right: 5,
    bottom: 5,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(23,23,23,0.78)',
  },
  familyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: homeLayout.imageRadius,
    backgroundColor: homeColors.controlSurface,
  },
  familyAvatars: { flexDirection: 'row', paddingLeft: 5 },
  memberAvatar: { marginLeft: -5 },
  familyCopy: { flex: 1, gap: 2 },
  familyTitle: { color: homeColors.text, fontSize: 15 },
  skeleton: {
    backgroundColor: homeColors.neutral,
    borderRadius: homeLayout.imageRadius,
  },
  pressed: { opacity: 0.68 },
});

import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
import { lightColors, radius, spacing } from '@/theme';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';
import type { Cursor } from './interaction-rpc';
import type { Journal, LikeSession } from './use-journal-likes';

export function PostLikersSheet({
  session,
  post,
  onClose,
}: {
  session: LikeSession;
  post: Journal;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { height, isWide } = useContentLayout('modal');
  const client = useQueryClient();
  const query = useInfiniteQuery({
    queryKey: [...session.peopleKey(post.id), 'sheet'],
    initialPageParam: null as Cursor | null,
    queryFn: ({ pageParam }) => session.likers(post, pageParam),
    getNextPageParam: (page) => page.next,
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    refetchOnWindowFocus: false,
  });
  // A revoked roster must also disappear from the currently visible sheet.
  useEffect(
    () =>
      client.getQueryCache().subscribe((event) => {
        if (event.type !== 'removed') return;
        const key = event.query.queryKey;
        if (
          key.at(-1) === 'sheet' &&
          session.peopleKey(post.id).every((value, i) => key[i] === value)
        )
          onClose();
      }),
    [session, client, post.id, onClose],
  );
  const members = [
    ...new Map(
      query.data?.pages.flatMap((page) =>
        page.members.map((m) => [m.user_id, m] as const),
      ),
    ).values(),
  ];
  const retry = () =>
    query.isFetchNextPageError ? query.fetchNextPage() : query.refetch();
  return (
    <Modal
      visible
      transparent
      animationType={isWide ? 'fade' : 'slide'}
      onRequestClose={onClose}
      supportedOrientations={modalSupportedOrientations}
    >
      <View style={[styles.overlay, isWide && styles.wide]}>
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
            { maxHeight: height * 0.65 },
          ]}
        >
          <View style={styles.header}>
            <AppText
              accessibilityRole="header"
              variant="title2"
              style={styles.title}
            >
              {t('posts.likes.title')}
            </AppText>
            <IconButton
              accessibilityLabel={t('common.close')}
              icon="close"
              color={homeColors.text}
              onPress={onClose}
            />
          </View>
          <ScrollView
            alwaysBounceVertical={false}
            style={styles.scroll}
            contentContainerStyle={styles.list}
          >
            {members.map((member, index) => {
              const name =
                member.display_name?.trim() || t('family.roles.member');
              return (
                <View
                  key={member.user_id}
                  style={[styles.row, index > 0 && styles.divider]}
                >
                  <Avatar
                    accessibilityLabel={t('family.members.avatar', { name })}
                    name={name}
                    size={42}
                    fallbackColors={journalAvatarColors}
                    source={createStorageImageSource(
                      profileAvatarBucket,
                      member.avatar_path ?? '',
                      member.avatarUrl,
                    )}
                  />
                  <AppText variant="headline" style={styles.name}>
                    {name}
                  </AppText>
                </View>
              );
            })}
            {query.isFetching ? (
              <ActivityIndicator
                accessibilityLabel={t('posts.likes.loading')}
                color={homeColors.secondaryText}
                style={styles.status}
              />
            ) : query.isError ? (
              <View style={styles.status}>
                <AppText style={styles.secondary}>
                  {t('posts.likes.error')}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void retry()}
                  style={styles.action}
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
                  {t('posts.likes.more')}
                </AppText>
              </Pressable>
            ) : !members.length ? (
              <AppText style={[styles.status, styles.secondary]}>
                {t('posts.likes.empty')}
              </AppText>
            ) : null}
          </ScrollView>
          <SafeAreaView edges={isWide ? [] : ['bottom']} />
        </View>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: lightColors.overlay,
    paddingHorizontal: spacing.md,
  },
  wide: { justifyContent: 'center', paddingHorizontal: spacing.xl },
  sheet: {
    backgroundColor: homeColors.surface,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { fontSize: 18, color: homeColors.text, flex: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  list: { paddingTop: spacing.sm, paddingBottom: spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 62,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeColors.border,
  },
  name: { color: homeColors.text, fontSize: 16, flexShrink: 1 },
  secondary: { color: homeColors.secondaryText, textAlign: 'center' },
  status: { paddingVertical: spacing.lg, alignItems: 'center' },
  action: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

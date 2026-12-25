import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { type Href, useRouter, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { contentStyles } from '@/components/content-container';
import { useFeedback } from '@/components/feedback-provider';
import { IconButton } from '@/components/icon-button';
import { useAuth } from '@/features/auth/auth-context';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import {
  profileAvatarBucket,
  useProfileAvatarUrl,
} from '@/features/profile/profile-avatar';
import { homeColors as colors, homeLayout } from '@/theme/home-and-tabs';
import {
  inboxKey,
  readNotifications,
  useInbox,
  useUnreadNotifications,
  type Notice,
} from './notification-queries';

function NotificationRow({
  item,
  first,
  last,
  disabled,
  onOpen,
}: {
  item: Notice;
  first: boolean;
  last: boolean;
  disabled: boolean;
  onOpen: () => void;
}) {
  const { t, i18n } = useTranslation();
  const avatar = useProfileAvatarUrl(item.avatar_path);
  const name =
    item.actor_state === 'deleted'
      ? t('common.deletedUser')
      : item.actor_state === 'former'
        ? t('family.members.formerMember')
        : item.actor_name?.trim() || t('family.roles.member');
  const label = { name, pet: item.pet_name, count: item.actor_count };
  const text =
    item.kind === 'comment'
      ? t('inbox.comment', label)
      : item.actor_count > 1
        ? t('inbox.likes', label)
        : t('inbox.like', label);
  const date = new Intl.DateTimeFormat(i18n.language, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(item.created_at));
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={[
        item.unread ? t('inbox.unread') : null,
        text,
        item.preview,
        date,
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={onOpen}
      style={({ pressed }) => [
        styles.row,
        first && styles.first,
        last && styles.last,
        pressed && styles.pressed,
      ]}
    >
      <Avatar
        name={name}
        accessibilityLabel={name}
        size={42}
        source={
          item.avatar_path && avatar.data
            ? createStorageImageSource(
                profileAvatarBucket,
                item.avatar_path,
                avatar.data,
              )
            : undefined
        }
      />
      <View style={styles.copy}>
        <AppText style={[styles.message, item.unread && styles.strong]}>
          {text}
        </AppText>
        {item.preview ? (
          <AppText numberOfLines={2} style={styles.preview}>
            {item.preview}
          </AppText>
        ) : null}
        <View style={styles.meta}>
          <Ionicons
            name={item.kind === 'like' ? 'heart-outline' : 'chatbubble-outline'}
            size={15}
            color={colors.secondaryText}
          />
          <AppText style={styles.date}>{date}</AppText>
        </View>
      </View>
      {item.unread ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

export default function NotificationScreen() {
  const { user } = useAuth();
  return user ? <AccountInbox userId={user.id} key={user.id} /> : null;
}
function AccountInbox({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useQueryClient();
  const { showFeedback } = useFeedback();
  const inbox = useInbox(userId);
  const unread = useUnreadNotifications(userId);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const focused = useRef(false);
  const { refetch } = inbox;
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      void refetch({ cancelRefetch: false });
      return () => {
        focused.current = false;
      };
    }, [refetch]),
  );
  const seen = new Set<string>();
  const rows = (inbox.data?.pages.flat() ?? []).filter((item) => {
    const key = item.kind === 'like' ? 'like:' + item.post_id : item.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const refresh = () =>
    client.invalidateQueries({ queryKey: inboxKey(userId) });
  async function read(item?: Notice) {
    if (locked.current || !focused.current) return;
    locked.current = true;
    setBusy(true);
    try {
      const postId = await readNotifications(item);
      if (!focused.current) return;
      void refresh();
      if (!item) return;
      if (postId === item.post_id) router.push(`/posts/${postId}` as Href);
      else showFeedback(t('inbox.gone'), 'error');
    } catch {
      if (focused.current) showFeedback(t('inbox.failed'), 'error');
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const retry = (action: () => void) => (
    <Pressable
      accessibilityRole="button"
      onPress={action}
      style={styles.action}
    >
      <AppText style={styles.link}>{t('common.retry')}</AppText>
    </Pressable>
  );
  const failed = inbox.isError && !inbox.isFetchNextPageError;
  return (
    <SafeAreaView style={styles.screen}>
      <View style={[contentStyles.readable, styles.header]}>
        <IconButton
          icon="chevron-back"
          size={24}
          color={colors.text}
          style={styles.clear}
          accessibilityLabel={t('common.back')}
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace('/')
          }
        />
        <AppText
          accessibilityRole="header"
          variant="title2"
          style={styles.heading}
        >
          {t('inbox.title')}
        </AppText>
        {!failed && (unread.data || rows.some((item) => item.unread)) ? (
          <Pressable
            disabled={busy}
            accessibilityRole="button"
            onPress={() => void read()}
            style={styles.action}
          >
            <AppText style={styles.link}>{t('inbox.all')}</AppText>
          </Pressable>
        ) : null}
      </View>
      <FlatList
        style={contentStyles.readable}
        contentContainerStyle={styles.list}
        data={failed ? [] : rows}
        keyExtractor={(item) => item.id}
        refreshing={inbox.isRefetching}
        onRefresh={() => void refresh()}
        onEndReachedThreshold={0.35}
        onEndReached={() => {
          if (inbox.hasNextPage && !inbox.isFetching && !inbox.isError)
            void inbox.fetchNextPage();
        }}
        renderItem={({ item, index }) => (
          <NotificationRow
            first={index === 0}
            last={index === rows.length - 1}
            item={item}
            disabled={busy}
            onOpen={() => void read(item)}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            {inbox.isPending ? (
              <ActivityIndicator color={colors.secondaryText} />
            ) : (
              <>
                <Ionicons
                  name={
                    failed ? 'cloud-offline-outline' : 'notifications-outline'
                  }
                  size={30}
                  color={colors.secondaryText}
                />
                <AppText style={styles.message}>
                  {failed ? t('inbox.failed') : t('inbox.empty')}
                </AppText>
                {failed ? retry(() => void refresh()) : null}
              </>
            )}
          </View>
        }
        ListFooterComponent={
          inbox.isFetchingNextPage ? (
            <ActivityIndicator />
          ) : inbox.isFetchNextPageError ? (
            retry(() => void inbox.fetchNextPage())
          ) : null
        }
      />
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    minHeight: 58,
    gap: 6,
  },
  clear: { backgroundColor: 'transparent' },
  heading: { flex: 1, color: colors.text, fontWeight: '700' },
  action: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 10,
    maxWidth: '46%',
    alignSelf: 'center',
  },
  link: { color: colors.controlSecondaryText, fontSize: 14, fontWeight: '600' },
  list: {
    flexGrow: 1,
    paddingHorizontal: homeLayout.screenPadding,
    paddingTop: 8,
    paddingBottom: 24,
  },
  first: {
    borderTopLeftRadius: homeLayout.cardRadius,
    borderTopRightRadius: homeLayout.cardRadius,
  },
  last: {
    borderBottomLeftRadius: homeLayout.cardRadius,
    borderBottomRightRadius: homeLayout.cardRadius,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: colors.surface,
  },
  copy: { flex: 1, gap: 4 },
  message: { color: colors.text, fontSize: 16, lineHeight: 22 },
  strong: { fontWeight: '600' },
  preview: { fontSize: 15, lineHeight: 21, color: colors.secondaryText },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  date: { color: colors.secondaryText, fontSize: 13, flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#B55343' },
  pressed: { opacity: 0.68 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: 68,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 90,
    gap: 12,
  },
});

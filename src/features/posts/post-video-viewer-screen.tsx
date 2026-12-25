import Ionicons from '@expo/vector-icons/Ionicons';
import { useEvent, useEventListener } from 'expo';
import { File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useEffect, useId, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { contentStyles } from '@/components/content-container';
import { homeColors } from '@/theme/home-and-tabs';

import { usePost, usePostVideoUrl } from './post-queries';
import { isPostReadAccessError } from './post-read-state';
import { usePostReadReceipt } from './post-read-queries';
import { sanitizeJournalVideoLogText } from './video/post-video-publish-debug';

const sourceLoadTimeoutMs = 20_000;

type SourceBinding = {
  state: 'bound' | 'error';
  url: string;
};

function logViewerError(
  event: string,
  error: unknown,
  details?: Record<string, unknown>,
) {
  if (!__DEV__) return;
  const record =
    error && typeof error === 'object'
      ? (error as Record<string, unknown>)
      : null;
  const normalized =
    error instanceof Error
      ? error
      : new Error(
          typeof record?.message === 'string' ? record.message : String(error),
        );
  console.error('[JournalVideo][Viewer]', event, {
    code: sanitizeJournalVideoLogText(record?.code),
    ...details,
    message: sanitizeJournalVideoLogText(normalized.message),
    name: sanitizeJournalVideoLogText(normalized.name),
    stack: sanitizeJournalVideoLogText(normalized.stack),
  });
}

export default function PostVideoViewerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const postQuery = usePost(id);
  const post = postQuery.data ?? null;
  const video = post?.post_videos ?? null;
  usePostReadReceipt(post, postQuery.isSuccess && Boolean(video));
  const videoUrl = usePostVideoUrl(
    video?.storage_path ?? null,
    post?.pet_id ?? null,
    Boolean(video),
  );
  const player = useVideoPlayer(null, (instance) => {
    instance.loop = false;
    instance.staysActiveInBackground = false;
  });
  const status = useEvent(player, 'statusChange', { status: player.status });
  const playback = useEvent(player, 'playingChange', {
    isPlaying: player.playing,
  });
  const playerInstanceId = useId();
  const hasEnded = useRef(false);
  const sourceLoadTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sourceBindAttempt, setSourceBindAttempt] = useState(0);
  const [sourceBinding, setSourceBinding] = useState<SourceBinding | null>(
    null,
  );
  useEventListener(player, 'playToEnd', () => {
    player.pause();
    hasEnded.current = true;
  });
  const [saveState, setSaveState] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');

  useEffect(() => {
    const signedUrl = videoUrl.data;
    if (!signedUrl) return;

    let isCurrentBinding = true;
    hasEnded.current = false;
    if (sourceLoadTimeout.current) {
      clearTimeout(sourceLoadTimeout.current);
    }
    sourceLoadTimeout.current = setTimeout(() => {
      if (!isCurrentBinding) return;
      sourceLoadTimeout.current = null;
      setSourceBinding({ state: 'error', url: signedUrl });
      logViewerError(
        'source_bind_timeout',
        new Error('VIDEO_SOURCE_LOAD_TIMEOUT'),
        { playerInstanceId },
      );
    }, sourceLoadTimeoutMs);

    void player
      .replaceAsync({ uri: signedUrl })
      .then(() => {
        if (!isCurrentBinding) return;
        setSourceBinding({ state: 'bound', url: signedUrl });
      })
      .catch((error: unknown) => {
        if (!isCurrentBinding) return;
        if (sourceLoadTimeout.current) {
          clearTimeout(sourceLoadTimeout.current);
          sourceLoadTimeout.current = null;
        }
        setSourceBinding({ state: 'error', url: signedUrl });
        logViewerError('source_bind_failed', error, { playerInstanceId });
      });

    return () => {
      isCurrentBinding = false;
      if (sourceLoadTimeout.current) {
        clearTimeout(sourceLoadTimeout.current);
        sourceLoadTimeout.current = null;
      }
    };
  }, [player, playerInstanceId, sourceBindAttempt, videoUrl.data]);

  useEffect(() => {
    if (!videoUrl.data) return;
    if (status.status === 'error') {
      if (sourceLoadTimeout.current) {
        clearTimeout(sourceLoadTimeout.current);
        sourceLoadTimeout.current = null;
      }
      logViewerError('playback_error', status.error ?? 'VIDEO_PLAYBACK_ERROR', {
        playerInstanceId,
      });
      return;
    }
    if (status.status === 'readyToPlay') {
      if (sourceLoadTimeout.current) {
        clearTimeout(sourceLoadTimeout.current);
        sourceLoadTimeout.current = null;
      }
    }
  }, [playerInstanceId, status.error, status.status, videoUrl.data]);

  useEffect(() => {
    if (videoUrl.error) {
      logViewerError('signed_url_error', videoUrl.error, {
        playerInstanceId,
      });
    }
  }, [playerInstanceId, videoUrl.error]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') player.pause();
    });
    return () => subscription.remove();
  }, [player]);

  const leaveViewer = () => {
    player.pause();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/journal');
    }
  };

  const saveVideo = async () => {
    if (!video || !videoUrl.data || saveState === 'saving') return;
    setSaveState('saving');
    let downloaded: File | null = null;
    try {
      const permission = await MediaLibrary.requestPermissionsAsync(true, [
        'video',
      ]);
      if (!permission.granted) throw new Error('VIDEO_SAVE_PERMISSION_DENIED');
      const destination = new File(Paths.cache, `homeypaw-${video.id}.mp4`);
      if (destination.exists) destination.delete();
      const signedUrl =
        Date.now() - videoUrl.dataUpdatedAt >= 540_000
          ? (await videoUrl.refetch()).data
          : videoUrl.data;
      if (!signedUrl) throw new Error('VIDEO_SIGNED_URL_UNAVAILABLE');
      downloaded = await File.downloadFileAsync(signedUrl, destination);
      await MediaLibrary.Asset.create(downloaded.uri);
      setSaveState('saved');
    } catch (error) {
      logViewerError('save_error', error);
      setSaveState('error');
    } finally {
      try {
        if (downloaded?.exists) downloaded.delete();
      } catch {
        // A cache file can be reclaimed by the operating system.
      }
    }
  };

  const togglePlayback = () => {
    if (playback.isPlaying) {
      player.pause();
    } else {
      if (hasEnded.current) {
        player.replay();
        hasEnded.current = false;
      }
      player.play();
    }
  };

  const retryPlayback = async () => {
    try {
      const previousUrl = videoUrl.data;
      setSourceBinding(null);
      const result = await videoUrl.refetch();
      if (!result.data) {
        throw new Error('VIDEO_SIGNED_URL_UNAVAILABLE');
      }
      if (result.data === previousUrl) {
        setSourceBindAttempt((attempt) => attempt + 1);
      }
    } catch (error) {
      if (videoUrl.data) {
        setSourceBinding({ state: 'error', url: videoUrl.data });
      }
      logViewerError('retry_error', error, { playerInstanceId });
    }
  };

  const postUnavailable =
    postQuery.isError || (!postQuery.isPending && (!post || !video));
  const isCurrentSourceBound =
    sourceBinding?.url === videoUrl.data && sourceBinding?.state === 'bound';
  const hasSourceBindingError =
    sourceBinding?.url === videoUrl.data && sourceBinding?.state === 'error';
  const isCurrentSourceReady =
    isCurrentSourceBound && status.status === 'readyToPlay';

  const saveDisabled = !videoUrl.data || saveState === 'saving';
  const playbackDisabled =
    !isCurrentSourceReady || videoUrl.isError || status.status === 'error';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={styles.toolbar}>
        <Pressable
          accessibilityLabel={t('posts.video.save')}
          accessibilityRole="button"
          accessibilityState={{
            busy: saveState === 'saving',
            disabled: saveDisabled,
          }}
          disabled={saveDisabled}
          onPress={() => void saveVideo()}
          style={({ pressed }) => [
            styles.action,
            !videoUrl.data && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          {saveState === 'saving' ? (
            <ActivityIndicator color={homeColors.surface} />
          ) : (
            <Ionicons
              color={homeColors.surface}
              name="download-outline"
              size={24}
            />
          )}
        </Pressable>
        <Pressable
          accessibilityLabel={t('common.close')}
          accessibilityRole="button"
          onPress={leaveViewer}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Ionicons color={homeColors.surface} name="close" size={26} />
        </Pressable>
      </View>

      <View style={styles.content}>
        {postQuery.isPending && !post ? (
          <ViewerLoading label={t('posts.video.loading')} />
        ) : postUnavailable ? (
          <ViewerFailure
            message={t(
              postQuery.isError && !isPostReadAccessError(postQuery.error)
                ? 'posts.errors.load'
                : 'posts.errors.notFound',
            )}
            busy={postQuery.isFetching}
            onRetry={() => void postQuery.refetch()}
            onBack={leaveViewer}
          />
        ) : videoUrl.isPending ? (
          <ViewerLoading label={t('posts.video.loading')} />
        ) : videoUrl.isError ||
          status.status === 'error' ||
          hasSourceBindingError ? (
          <ViewerFailure
            message={t('posts.video.playbackError')}
            busy={videoUrl.isFetching}
            onRetry={() => void retryPlayback()}
          />
        ) : !isCurrentSourceReady ? (
          <ViewerLoading
            label={
              isCurrentSourceBound && status.status === 'loading'
                ? t('posts.video.buffering')
                : t('posts.video.loading')
            }
          />
        ) : (
          <View style={styles.videoContent}>
            <View style={styles.videoFrame}>
              <VideoView
                contentFit="contain"
                nativeControls={false}
                pointerEvents="none"
                player={player}
                style={styles.video}
              />
            </View>
          </View>
        )}
      </View>

      <View style={styles.playbackControls}>
        <Pressable
          accessibilityLabel={t(
            playback.isPlaying ? 'posts.video.pause' : 'posts.video.play',
          )}
          accessibilityRole="button"
          accessibilityState={{ disabled: playbackDisabled }}
          disabled={playbackDisabled}
          onPress={togglePlayback}
          style={({ pressed }) => [
            styles.playbackAction,
            playbackDisabled && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            color={homeColors.text}
            name={playback.isPlaying ? 'pause' : 'play'}
            size={26}
          />
        </Pressable>
      </View>

      {saveState === 'saved' || saveState === 'error' ? (
        <AppText
          accessibilityLiveRegion="polite"
          style={styles.saveStatus}
          tone="onPrimary"
        >
          {t(
            saveState === 'saved'
              ? 'posts.video.saveSuccess'
              : 'posts.video.saveError',
          )}
        </AppText>
      ) : null}
    </SafeAreaView>
  );
}

function ViewerLoading({ label }: { label: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={homeColors.surface} />
      <AppText
        accessibilityLiveRegion="polite"
        style={styles.loadingLabel}
        variant="subheadline"
      >
        {label}
      </AppText>
    </View>
  );
}

function ViewerFailure({
  message,
  busy,
  onRetry,
  onBack,
}: {
  message: string;
  busy: boolean;
  onRetry: () => void;
  onBack?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ScrollView
      style={contentStyles.readable}
      contentContainerStyle={styles.failure}
      bounces={false}
    >
      <AppText accessibilityRole="alert" style={styles.message}>
        {message}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.retry')}
        accessibilityState={{ busy, disabled: busy }}
        disabled={busy}
        onPress={onRetry}
        style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
      >
        {busy ? (
          <ActivityIndicator color={homeColors.text} />
        ) : (
          <AppText style={styles.retryLabel}>{t('common.retry')}</AppText>
        )}
      </Pressable>
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          onPress={onBack}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <AppText style={styles.backLabel}>{t('common.back')}</AppText>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#000000' },
  toolbar: {
    alignItems: 'center',
    flexShrink: 0,
    flexDirection: 'row',
    minHeight: 56,
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  action: {
    minHeight: 48,
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    minHeight: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoContent: { flex: 1, minHeight: 0, width: '100%' },
  videoFrame: { flex: 1, minHeight: 0, width: '100%' },
  video: { flex: 1, width: '100%' },
  playbackControls: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
    minHeight: 72,
    justifyContent: 'center',
  },
  playbackAction: {
    alignItems: 'center',
    backgroundColor: homeColors.surface,
    borderRadius: 24,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  loading: { alignItems: 'center', gap: 12, paddingHorizontal: 20 },
  loadingLabel: { color: '#D8D8D8', textAlign: 'center' },
  failure: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 8,
  },
  message: {
    color: homeColors.surface,
    textAlign: 'center',
    marginBottom: 12,
    fontSize: 16,
    lineHeight: 23,
  },
  retry: {
    minWidth: 112,
    minHeight: 44,
    paddingHorizontal: 24,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: homeColors.surface,
    borderRadius: 24,
  },
  retryLabel: {
    color: homeColors.text,
    fontWeight: '600',
    fontSize: 16,
    textAlign: 'center',
  },
  back: { minHeight: 44, minWidth: 88, justifyContent: 'center' },
  backLabel: { color: '#D8D8D8', fontSize: 15, textAlign: 'center' },
  saveStatus: {
    ...contentStyles.readable,
    paddingHorizontal: 20,
    paddingBottom: 12,
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
  },
  disabled: { opacity: 0.36 },
  pressed: { opacity: 0.62 },
});

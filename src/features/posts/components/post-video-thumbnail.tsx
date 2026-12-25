import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { lightColors, radius, spacing } from '@/theme';
import { homeColors } from '@/theme/home-and-tabs';
import type { PostVideo } from '@/types/database';

export function PostVideoThumbnail({
  onImageError,
  onPress,
  thumbnailUrl,
  video,
  journalStyle,
  detailMaxHeight,
  library,
  hasLoadError,
  onRetry,
}: {
  onImageError?: () => void;
  onPress: () => void;
  thumbnailUrl: string | null;
  video: PostVideo;
  journalStyle?: boolean;
  detailMaxHeight?: number;
  library?: boolean;
  hasLoadError?: boolean;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = Boolean(
    journalStyle && (thumbnailUrl ? failedUrl === thumbnailUrl : hasLoadError),
  );
  const aspectRatio = Math.min(
    1.78,
    Math.max(0.72, video.width / Math.max(video.height, 1)),
  );

  const preview = (
    <Pressable
      accessibilityLabel={t('posts.video.play')}
      accessibilityRole="button"
      onPress={(event) => {
        event.stopPropagation();
        onPress();
      }}
      style={({ pressed }) => [
        styles.container,
        library ? styles.library : { aspectRatio, maxHeight: 420 },
        journalStyle && styles.journal,
        detailMaxHeight !== undefined && {
          borderRadius: 0,
          maxHeight: detailMaxHeight,
        },
        pressed && styles.pressed,
      ]}
    >
      <Image
        accessibilityElementsHidden
        cachePolicy="memory-disk"
        contentFit="cover"
        recyclingKey={video.id}
        source={failed ? null : thumbnailUrl}
        style={styles.image}
        transition={160}
        {...(journalStyle
          ? {
              onError: () => {
                setFailedUrl(thumbnailUrl);
                onImageError?.();
              },
            }
          : onImageError
            ? { onError: onImageError }
            : {})}
      />
      <View style={styles.play} pointerEvents="none">
        <Ionicons color={lightColors.onPrimary} name="play" size={28} />
      </View>
      {!library ||
      (Number.isFinite(video.duration_ms) && video.duration_ms > 0) ? (
        <View style={styles.duration} pointerEvents="none">
          <AppText tone="onPrimary" variant="caption">
            {formatVideoDuration(video.duration_ms)}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
  if (!failed || !onRetry) return preview;

  return (
    <View>
      {preview}
      <Pressable
        accessibilityLabel={t('common.retry')}
        accessibilityRole="button"
        onPress={(event) => {
          event.stopPropagation();
          setFailedUrl(null);
          onRetry();
        }}
        style={styles.retry}
      >
        <Ionicons
          accessible={false}
          name="refresh-outline"
          size={19}
          color={homeColors.text}
        />
      </Pressable>
    </View>
  );
}

function formatVideoDuration(durationMs: number) {
  const seconds = Math.max(0, Math.round(durationMs / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    backgroundColor: lightColors.surfaceSecondary,
    borderRadius: radius.md,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: { height: '100%', width: '100%' },
  journal: { backgroundColor: homeColors.controlSurface, borderRadius: 12 },
  library: { aspectRatio: 3 / 4 },
  retry: {
    position: 'absolute',
    top: 6,
    end: 6,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: homeColors.surface,
  },
  play: {
    position: 'absolute',
    height: 58,
    width: 58,
    alignItems: 'center',
    backgroundColor: lightColors.overlay,
    borderRadius: radius.full,
    justifyContent: 'center',
  },
  duration: {
    position: 'absolute',
    backgroundColor: lightColors.overlay,
    borderRadius: radius.sm,
    bottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    right: spacing.sm,
  },
  pressed: { opacity: 0.78 },
});

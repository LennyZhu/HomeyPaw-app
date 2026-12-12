import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { homeColors } from '@/theme/home-and-tabs';
import type { PostMedia } from '@/types/database';

import { postMediaBucket } from '../post-media';

type PostMediaPreviewProps = {
  media: PostMedia[];
  mediaUrls: Record<string, string>;
  onImageError?: (storagePath: string) => void;
  hasLoadError?: boolean | undefined;
  onRetry?: (storagePath: string) => void;
  onPhotoPress: (index: number) => void;
};

export function PostMediaPreview({
  media,
  mediaUrls,
  onImageError,
  onPhotoPress,
  onRetry,
  hasLoadError,
}: PostMediaPreviewProps) {
  const visible = media.slice(0, 4);

  if (visible.length === 0) {
    return null;
  }

  const renderImage = (item: PostMedia, index: number, style: object) => (
    <PhotoTile
      key={item.id}
      index={index}
      item={item}
      remaining={index === 3 ? media.length - 4 : 0}
      source={createStorageImageSource(
        postMediaBucket,
        item.storage_path,
        mediaUrls[item.storage_path],
      )}
      style={style}
      hasLoadError={hasLoadError}
      onImageError={onImageError}
      onPhotoPress={onPhotoPress}
      onRetry={onRetry}
    />
  );

  if (visible.length === 1) {
    const item = visible[0]!;
    const sourceRatio = item.width / Math.max(item.height, 1);
    const aspectRatio = Math.min(1.9, Math.max(1.1, sourceRatio));
    return (
      <View style={styles.singleOuter}>
        {renderImage(item, 0, [styles.single, { aspectRatio }])}
      </View>
    );
  }

  if (visible.length === 2) {
    return (
      <View style={styles.row}>
        {visible.map((item, index) => renderImage(item, index, styles.square))}
      </View>
    );
  }

  if (visible.length === 3) {
    const first = visible[0]!;
    const second = visible[1]!;
    const third = visible[2]!;
    return (
      <View style={styles.threeGrid}>
        {renderImage(first, 0, styles.threeLarge)}
        <View style={styles.threeColumn}>
          {renderImage(second, 1, styles.threeSmall)}
          {renderImage(third, 2, styles.threeSmall)}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.fourGrid}>
      <View style={styles.row}>
        {visible
          .slice(0, 2)
          .map((item, index) => renderImage(item, index, styles.square))}
      </View>
      <View style={styles.row}>
        {visible
          .slice(2)
          .map((item, index) => renderImage(item, index + 2, styles.square))}
      </View>
    </View>
  );
}

export function PhotoTile({
  item,
  index,
  remaining,
  source,
  style,
  hasLoadError,
  onImageError,
  onPhotoPress,
  onOpenEntry,
  onRetry,
}: {
  item: PostMedia;
  index: number;
  remaining: number;
  source: ReturnType<typeof createStorageImageSource>;
  style: object;
  hasLoadError?: boolean | undefined;
  onImageError?: PostMediaPreviewProps['onImageError'];
  onPhotoPress: PostMediaPreviewProps['onPhotoPress'];
  onOpenEntry?: () => void;
  onRetry?: PostMediaPreviewProps['onRetry'];
}) {
  const { t } = useTranslation();
  const [failedUri, setFailedUri] = useState<string>();
  const failed = source?.uri ? source.uri === failedUri : Boolean(hasLoadError);
  const label = t('posts.photos.openFullscreen', { position: index + 1 });
  return (
    <View style={[styles.imageWrap, style]}>
      <Pressable
        {...(onOpenEntry
          ? {
              onLongPress: onOpenEntry,
              accessibilityHint: t('journal.openEntryHint'),
              accessibilityActions: [
                { name: 'openEntry', label: t('journal.openEntry') },
              ],
              onAccessibilityAction: (event) => {
                if (event.nativeEvent.actionName === 'openEntry') onOpenEntry();
              },
            }
          : {})}
        accessibilityLabel={
          remaining > 0
            ? `${label}, ${t('journal.morePhotos', { count: remaining })}`
            : label
        }
        accessibilityRole="button"
        onPress={(event) => {
          event.stopPropagation();
          onPhotoPress(index);
        }}
        style={({ pressed }) => [
          StyleSheet.absoluteFill,
          pressed && styles.pressed,
        ]}
      >
        {source?.uri && !failed ? (
          <Image
            accessible={false}
            cachePolicy="memory-disk"
            contentFit="cover"
            recyclingKey={item.id}
            source={source}
            style={StyleSheet.absoluteFill}
            transition={160}
            onError={() => {
              setFailedUri(source.uri);
              onImageError?.(item.storage_path);
            }}
          />
        ) : null}
        {remaining > 0 ? (
          <View style={styles.moreOverlay} pointerEvents="none">
            <AppText tone="onPrimary" variant="title2">
              +{remaining}
            </AppText>
          </View>
        ) : null}
      </Pressable>
      {failed && onRetry ? (
        <Pressable
          accessibilityLabel={t('common.retry')}
          accessibilityRole="button"
          onPress={(event) => {
            event.stopPropagation();
            setFailedUri(undefined);
            onRetry(item.storage_path);
          }}
          style={styles.retry}
        >
          <Ionicons
            accessible={false}
            name="refresh-outline"
            color={homeColors.text}
            size={20}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  imageWrap: {
    backgroundColor: homeColors.controlSurface,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  singleOuter: { maxHeight: 420, overflow: 'hidden' },
  single: { maxHeight: 420, width: '100%' },
  row: { flexDirection: 'row', gap: 4 },
  square: { aspectRatio: 1, flex: 1 },
  threeGrid: {
    aspectRatio: 1.73,
    maxHeight: 400,
    flexDirection: 'row',
    gap: 4,
  },
  threeLarge: { flex: 2 },
  threeColumn: { flex: 1, gap: 4 },
  threeSmall: { flex: 1 },
  fourGrid: { gap: 4 },
  moreOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.42)',
    justifyContent: 'center',
  },
  retry: {
    position: 'absolute',
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: homeColors.surface,
  },
  pressed: { opacity: 0.72 },
});

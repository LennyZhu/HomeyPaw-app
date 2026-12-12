import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { homeColors } from '@/theme/home-and-tabs';
import type { PostMedia } from '@/types/database';

import {
  clampPhotoViewerIndex,
  getPhotoViewerIndexFromOffset,
  getPhotoViewerPageLayout,
} from '../photo-viewer-state';
import { postMediaBucket } from '../post-media';

type Props = {
  maxHeight: number;
  media: PostMedia[];
  urls: Record<string, string>;
  loading: boolean;
  onOpen: (index: number) => void;
  onImageError: (path: string) => void;
  onRetry: (path: string) => Promise<unknown>;
};

function photoLayout(item: PostMedia, width: number, maxHeight: number) {
  const sourceRatio = item.width / item.height;
  const valid = Number.isFinite(sourceRatio) && sourceRatio > 0;
  const ratio = valid ? sourceRatio : 1;
  const fullWidth =
    Platform.OS === 'ios' &&
    !Platform.isPad &&
    valid &&
    ratio >= 9 / 16 &&
    ratio <= 3;
  // A 1.6 × width viewport retains at least 90% of a 9:16 portrait.
  const height = fullWidth
    ? Math.min(width / ratio, Math.max(maxHeight, width * 1.6))
    : Math.min(maxHeight, Math.max(112, width / ratio));
  return { ratio, height, fullWidth };
}

export function DetailPhotoCarousel({
  maxHeight,
  media,
  urls,
  loading,
  onOpen,
  onImageError,
  onRetry,
}: Props) {
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const [settledPage, setSettledPage] = useState(0);
  const reducedMotion = useReducedMotion();
  const total = media.length;
  const current = clampPhotoViewerIndex(page, total);
  if (!total) return null;

  // Keep the viewport stable while dragging, even when reversing across the midpoint.
  const settled = clampPhotoViewerIndex(settledPage, total);
  const { ratio, height, fullWidth } = photoLayout(
    media[settled]!,
    width,
    maxHeight,
  );
  const settle = (offset: number) => {
    const next = getPhotoViewerIndexFromOffset(offset, width, total);
    setPage(next);
    setSettledPage(next);
  };

  return (
    <View>
      <Animated.View
        style={[
          styles.frame,
          width > 0
            ? {
                height,
                transitionProperty: 'height',
                transitionDuration: reducedMotion ? 0 : 220,
                transitionTimingFunction: 'ease-out',
              }
            : fullWidth
              ? { aspectRatio: Math.max(ratio, 1 / 1.6) }
              : { aspectRatio: ratio, maxHeight },
        ]}
        onLayout={(event) => {
          const nextWidth = event.nativeEvent.layout.width;
          if (nextWidth > 0 && nextWidth !== width) setWidth(nextWidth);
        }}
      >
        {width > 0 ? (
          <FlatList
            key={width}
            style={StyleSheet.absoluteFill}
            horizontal
            directionalLockEnabled
            pagingEnabled
            scrollEnabled={total > 1}
            showsHorizontalScrollIndicator={false}
            data={media}
            keyExtractor={(item) => item.id}
            initialScrollIndex={settled}
            initialNumToRender={2}
            windowSize={3}
            getItemLayout={(_, index) => getPhotoViewerPageLayout(index, width)}
            scrollEventThrottle={16}
            onScroll={({ nativeEvent }) => {
              const offset = nativeEvent.contentOffset.x;
              const next = getPhotoViewerIndexFromOffset(offset, width, total);
              setPage(next);
              if (Platform.OS === 'web' && Math.abs(offset - next * width) < 1)
                setSettledPage(next);
            }}
            onScrollEndDrag={({ nativeEvent }) => {
              // A slow drag ending on a page boundary can finish without momentum.
              const offset = nativeEvent.contentOffset.x;
              if (Math.abs(offset - Math.round(offset / width) * width) < 1)
                settle(offset);
            }}
            onMomentumScrollEnd={({ nativeEvent }) =>
              settle(nativeEvent.contentOffset.x)
            }
            renderItem={({ item, index }) => (
              <PhotoPage
                item={item}
                index={index}
                total={total}
                width={width}
                maxHeight={maxHeight}
                uri={urls[item.storage_path]}
                loading={loading}
                onOpen={onOpen}
                onImageError={onImageError}
                onRetry={onRetry}
              />
            )}
          />
        ) : null}
        {total > 1 ? (
          <View
            style={styles.counter}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <AppText variant="caption" style={styles.counterText}>
              {current + 1}/{total}
            </AppText>
          </View>
        ) : null}
      </Animated.View>
      {total > 1 ? (
        <View style={styles.dots} pointerEvents="none">
          {media.map((item, index) => (
            <View
              key={item.id}
              style={[styles.dot, index === current && styles.activeDot]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function PhotoPage({
  item,
  index,
  total,
  width,
  maxHeight,
  uri,
  loading,
  onOpen,
  onImageError,
  onRetry,
}: Pick<
  Props,
  'maxHeight' | 'loading' | 'onOpen' | 'onImageError' | 'onRetry'
> & {
  item: PostMedia;
  index: number;
  total: number;
  width: number;
  uri: string | undefined;
}) {
  const { t } = useTranslation();
  const [loadedUri, setLoadedUri] = useState<string>();
  const [failedUri, setFailedUri] = useState<string>();
  const [retrying, setRetrying] = useState(false);
  const failed = uri ? failedUri === uri : !loading;
  // Size each image to its own page, not the previous photo's animated viewport.
  const { fullWidth, height } = photoLayout(item, width, maxHeight);
  const retry = async () => {
    setRetrying(true);
    try {
      await onRetry(item.storage_path);
      setFailedUri(undefined);
    } catch {
      // Keep the retry action available when signing fails.
    } finally {
      setRetrying(false);
    }
  };
  return (
    <View style={{ width, height: '100%' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('posts.photos.openFullscreenPosition', {
          position: index + 1,
          total,
        })}
        style={({ pressed }) => [styles.page, pressed && styles.pressed]}
        onPress={() => onOpen(index)}
      >
        {uri && !failed ? (
          <Image
            accessible={false}
            cachePolicy="memory-disk"
            contentFit={fullWidth ? 'cover' : 'contain'}
            recyclingKey={item.id}
            source={createStorageImageSource(
              postMediaBucket,
              item.storage_path,
              uri,
            )}
            style={fullWidth ? { width, height } : StyleSheet.absoluteFill}
            transition={160}
            onLoad={() => setLoadedUri(uri)}
            onError={() => {
              setFailedUri(uri);
              onImageError(item.storage_path);
            }}
          />
        ) : null}
        {retrying || (!failed && (!uri || loadedUri !== uri)) ? (
          <ActivityIndicator
            style={StyleSheet.absoluteFill}
            color={homeColors.secondaryText}
          />
        ) : null}
      </Pressable>
      {failed && !retrying ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.retry')}
          onPress={retry}
          style={styles.retry}
        >
          <Ionicons
            accessible={false}
            name="refresh-outline"
            size={20}
            color={homeColors.text}
          />
          <AppText variant="footnote" style={styles.retryText}>
            {t('common.retry')}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    overflow: 'hidden',
    backgroundColor: homeColors.surface,
  },
  page: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8 },
  counter: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 20,
  },
  counterText: { color: homeColors.surface, fontVariant: ['tabular-nums'] },
  dots: {
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'center',
    paddingTop: 10,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D8D8D8' },
  activeDot: { backgroundColor: homeColors.controlText },
  retry: {
    alignSelf: 'center',
    marginVertical: 'auto',
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    backgroundColor: homeColors.surface,
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: 16,
    maxWidth: '95%',
  },
  retryText: { color: homeColors.text, flexShrink: 1 },
});

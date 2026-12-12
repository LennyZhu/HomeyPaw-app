import { Image, type ImageSource } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { getUserAvatarInitial } from '@/components/avatar-initial';
import { AppText } from '@/components/app-text';
import { homeColors } from '@/theme/home-and-tabs';

type Props = {
  compact?: boolean;
  name: string;
  size: number;
  source: ImageSource | null;
  onError?: () => void;
};

export function HomeAvatar({ compact, name, size, source, onError }: Props) {
  const [failedUri, setFailedUri] = useState<string>();
  const uri = source?.uri;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.frame,
        compact && styles.compactFrame,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <AppText
        maxFontSizeMultiplier={1.4}
        style={
          compact ? [styles.initial, styles.compactInitial] : styles.initial
        }
        variant="headline"
      >
        {getUserAvatarInitial(name)}
      </AppText>
      {uri && uri !== failedUri ? (
        <Image
          cachePolicy="memory-disk"
          contentFit="cover"
          recyclingKey={source.cacheKey ?? uri}
          source={source}
          style={StyleSheet.absoluteFill}
          onError={() => {
            setFailedUri(uri);
            onError?.();
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    backgroundColor: homeColors.surface,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initial: { color: homeColors.avatarInitial },
  compactFrame: { backgroundColor: homeColors.controlSurface },
  compactInitial: { fontSize: 11, lineHeight: 14 },
});

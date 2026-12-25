import { type ComponentProps, useRef } from 'react';

import { Avatar } from '@/components/avatar';
import { createStorageImageSource } from '@/features/media/storage-signed-url';

import { petAvatarBucket } from '../pet-avatar';
import { usePetAvatarUrl } from '../pet-queries';

type PetAvatarProps = {
  accessibilityLabel: string;
  avatarPath: string | null;
  name: string;
  localUri?: string | null | undefined;
  size?: number | undefined;
  fallbackColors?: ComponentProps<typeof Avatar>['fallbackColors'];
};

export function PetAvatar({
  accessibilityLabel,
  avatarPath,
  name,
  localUri,
  fallbackColors,
  size,
}: PetAvatarProps) {
  const signedUrl = usePetAvatarUrl(localUri ? null : avatarPath);
  const uri = localUri ?? signedUrl.data;
  const lastRecoveryAt = useRef(0);

  const recoverExpiredUrl = () => {
    if (localUri || Date.now() - lastRecoveryAt.current < 60_000) {
      return;
    }
    lastRecoveryAt.current = Date.now();
    void signedUrl.refetch();
  };

  return (
    <Avatar
      accessibilityLabel={accessibilityLabel}
      name={name}
      {...(fallbackColors ? { fallbackColors } : {})}
      {...(size === undefined ? {} : { size })}
      {...(uri
        ? {
            onError: recoverExpiredUrl,
            source:
              localUri || !avatarPath
                ? { uri }
                : createStorageImageSource(petAvatarBucket, avatarPath, uri),
          }
        : {})}
    />
  );
}

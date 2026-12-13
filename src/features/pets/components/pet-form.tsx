import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { PetGender, PetSpecies } from '@/types/database';

import { pickAndPreparePetAvatar, type PreparedPetAvatar } from '../pet-avatar';
import {
  createPetFormSchema,
  defaultPetFormValues,
  type PetFormValues,
} from '../pet-schema';
export type PetAvatarChange =
  | { type: 'keep' }
  | { type: 'remove' }
  | { avatar: PreparedPetAvatar; type: 'replace' };

export type PetFormProps = {
  onSubmit: (
    values: PetFormValues,
    avatarChange: PetAvatarChange,
  ) => Promise<void>;
  submitLabel: string;
  avatarPath?: string | null;
  initialValues?: PetFormValues;
  submitError?: string | null;
};

export const speciesOptions: PetSpecies[] = ['dog', 'cat', 'other'];
export const genderOptions: PetGender[] = ['male', 'female', 'unknown'];

export function usePetFormState({
  onSubmit,
  initialValues = defaultPetFormValues,
}: Pick<PetFormProps, 'onSubmit' | 'initialValues'>) {
  const { t } = useTranslation();
  const schema = useMemo(() => createPetFormSchema(t), [t]);
  const [selectedAvatar, setSelectedAvatar] =
    useState<PreparedPetAvatar | null>(null);
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [showPhotoSettings, setShowPhotoSettings] = useState(false);
  const [isPickingAvatar, setIsPickingAvatar] = useState(false);
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<PetFormValues>({
    defaultValues: initialValues,
    resolver: zodResolver(schema),
  });
  const petName = useWatch({ control, name: 'name' });

  // The profile cache may refresh while the avatar is still uploading.
  // A reset at that point would clear the form's submitting state.
  const syncValues = useEffectEvent((values: PetFormValues) => {
    if (!isSubmitting) reset(values);
  });
  useEffect(() => {
    syncValues(initialValues);
  }, [initialValues]);

  const selectAvatar = async () => {
    setAvatarError(null);
    setShowPhotoSettings(false);
    setIsPickingAvatar(true);

    try {
      const avatar = await pickAndPreparePetAvatar();

      if (avatar) {
        setSelectedAvatar(avatar);
        setAvatarRemoved(false);
      }
    } catch (error) {
      const permissionDenied =
        error instanceof Error && error.message === 'PHOTO_PERMISSION_DENIED';
      setAvatarError(
        permissionDenied
          ? t('pets.avatar.permissionDenied')
          : t('pets.avatar.prepareError'),
      );
      setShowPhotoSettings(permissionDenied);
    } finally {
      setIsPickingAvatar(false);
    }
  };

  const submit = handleSubmit(async (values) => {
    const avatarChange: PetAvatarChange = selectedAvatar
      ? { avatar: selectedAvatar, type: 'replace' }
      : avatarRemoved
        ? { type: 'remove' }
        : { type: 'keep' };

    await onSubmit(values, avatarChange);
  });

  const removeAvatar = () => {
    setSelectedAvatar(null);
    setAvatarRemoved(true);
  };
  return {
    control,
    petName,
    submit,
    isSubmitting,
    selectedAvatar,
    avatarRemoved,
    selectAvatar,
    removeAvatar,
    isPickingAvatar,
    avatarError,
    showPhotoSettings,
  };
}

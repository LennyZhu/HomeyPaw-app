import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { AppButton } from '@/components/app-button';
import { Screen } from '@/components/screen';
import { useAuth } from '@/features/auth/auth-context';
import { usePetMembers } from '@/features/family/family-queries';
import { homeColors } from '@/theme/home-and-tabs';

import type { PetAvatarChange } from './components/pet-form';
import { PetProfileEditor } from './components/pet-profile-editor';
import { removePetAvatar, uploadPetAvatar } from './pet-avatar';
import {
  petKeys,
  updatePetAvatarPath,
  usePet,
  useUpdatePet,
} from './pet-queries';
import type { PetFormValues } from './pet-schema';

export default function EditPetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const petQuery = usePet(id);
  const membersQuery = usePetMembers(id);
  const updatePet = useUpdatePet(id);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const initialValues = useMemo<PetFormValues | undefined>(() => {
    const pet = petQuery.data;

    if (!pet) {
      return undefined;
    }

    return {
      adoptionDate: pet.adoption_date ?? '',
      birthday: pet.birthday ?? '',
      breed: pet.breed ?? '',
      description: pet.description ?? '',
      gender: pet.gender,
      name: pet.name,
      species: pet.species,
      weight: pet.weight === null ? '' : String(pet.weight),
    };
  }, [petQuery.data]);

  const handleSubmit = async (
    values: PetFormValues,
    avatarChange: PetAvatarChange,
  ) => {
    const originalAvatarPath = petQuery.data?.avatar_path ?? null;
    let uploadedPath: string | null = null;
    let avatarUpdated = false;
    setSubmitError(null);

    try {
      await updatePet.mutateAsync(values);

      if (avatarChange.type === 'replace' && user) {
        uploadedPath = await uploadPetAvatar({
          avatar: avatarChange.avatar,
          petId: id,
          userId: user.id,
        });
        await updatePetAvatarPath(id, uploadedPath);
        avatarUpdated = true;
      } else if (avatarChange.type === 'remove' && originalAvatarPath) {
        await updatePetAvatarPath(id, null);
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: petKeys.all(user?.id) }),
        queryClient.invalidateQueries({
          queryKey: petKeys.detail(user?.id, id),
        }),
      ]);
      router.back();
    } catch {
      if (uploadedPath && !avatarUpdated) {
        await removePetAvatar(uploadedPath).catch(() => undefined);
      }
      setSubmitError(t('pets.errors.update'));
    }
  };

  const goBack = () =>
    router.canGoBack() ? router.back() : router.navigate('/pets');
  const isOwner = membersQuery.data?.some(
    (member) => member.userId === user?.id && member.role === 'owner',
  );
  const denied = [petQuery.error, membersQuery.error].some(
    (error) => error && 'code' in error && error.code === '42501',
  );
  const failed = petQuery.isError || membersQuery.isError;
  const loading = !failed && (petQuery.isPending || membersQuery.isPending);
  if (
    loading ||
    !petQuery.data ||
    !initialValues ||
    !isOwner ||
    membersQuery.isError
  ) {
    return (
      <Screen style={styles.screen} contentContainerStyle={styles.state} scroll>
        {loading ? (
          <ActivityIndicator color={homeColors.secondaryText} />
        ) : null}
        <AppText accessibilityLiveRegion="polite" style={styles.message}>
          {t(
            loading
              ? 'pets.loading.detail'
              : failed && !denied
                ? 'pets.errors.load'
                : !petQuery.data || denied
                  ? 'pets.errors.notFound'
                  : 'pets.errors.ownerOnly',
          )}
        </AppText>
        {failed ? (
          <AppButton
            label={t('common.retry')}
            style={styles.back}
            onPress={() => {
              if (petQuery.isError) void petQuery.refetch();
              if (membersQuery.isError) void membersQuery.refetch();
            }}
          />
        ) : null}
        <AppButton
          variant={failed ? 'secondary' : 'primary'}
          style={failed ? styles.secondaryBack : styles.back}
          label={t('common.back')}
          onPress={goBack}
        />
      </Screen>
    );
  }

  return (
    <PetProfileEditor
      key={id}
      onBack={goBack}
      avatarPath={petQuery.data.avatar_path}
      initialValues={initialValues}
      onSubmit={handleSubmit}
      submitError={submitError}
      submitLabel={t('common.save')}
    />
  );
}

const styles = StyleSheet.create({
  secondaryBack: { backgroundColor: homeColors.controlSurface },
  screen: { backgroundColor: homeColors.background },
  state: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  message: { color: homeColors.secondaryText, textAlign: 'center' },
  back: { backgroundColor: homeColors.controlText },
});

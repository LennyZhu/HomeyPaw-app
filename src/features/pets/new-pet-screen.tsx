import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { AppButton } from '@/components/app-button';
import { useFeedback } from '@/components/feedback-provider';
import {
  AuthScreen,
  AuthSubmit,
  AuthSecondaryAction,
} from '@/features/auth/components/auth-screen';
import { FormMessage } from '@/features/auth/components/form-message';
import { Screen } from '@/components/screen';
import { useAuth } from '@/features/auth/auth-context';
import { familyLabel } from '@/features/family/family-label';
import { isAlreadyInFamilyError } from '@/features/family/family-single-membership';
import { familyKeys } from '@/features/family/family-queries';
import { useCurrentFamily } from '@/features/family/use-current-family';
import { useCurrentFamilyStore } from '@/stores/current-family-store';
import { useCurrentPetStore } from '@/stores/current-pet-store';
import { homeColors } from '@/theme/home-and-tabs';

import { removePetAvatar, uploadPetAvatar } from './pet-avatar';
import {
  usePetFormState,
  type PetFormProps,
  type PetAvatarChange,
} from './components/pet-form';
import {
  PetProfileEditor,
  PetProfileFields,
} from './components/pet-profile-editor';
import {
  petKeys,
  updatePetAvatarPath,
  useCreateFamilyPet,
  useCreateFamilyWithFirstPet,
} from './pet-queries';
import type { PetFormValues } from './pet-schema';

export default function NewPetScreen() {
  return <PetCreationScreen createNewFamily={false} />;
}

export function NewFamilyScreen() {
  return <PetCreationScreen createNewFamily />;
}

function PetCreationScreen({ createNewFamily }: { createNewFamily: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { showFeedback } = useFeedback();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const familyContext = useCurrentFamily();
  const currentFamilyId = familyContext.currentFamilyId;
  const createNewFamilyWithPet = useCreateFamilyWithFirstPet();
  const createExistingFamilyPet = useCreateFamilyPet(currentFamilyId);
  const setCurrentFamilyId = useCurrentFamilyStore(
    (state) => state.setCurrentFamilyId,
  );
  const setCurrentPetId = useCurrentPetStore((state) => state.setCurrentPetId);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (
    values: PetFormValues,
    avatarChange: PetAvatarChange,
  ) => {
    setSubmitError(null);

    try {
      if (
        familyContext.backendCapability === 'LEGACY_PET' &&
        familyContext.pets.length
      ) {
        throw new Error('LEGACY_SECOND_PET_UNAVAILABLE');
      }
      if (createNewFamily && currentFamilyId) {
        throw new Error('ALREADY_IN_FAMILY');
      }
      if (
        familyContext.backendCapability === 'FAMILY_MULTI_PET' &&
        !createNewFamily &&
        (!currentFamilyId || familyContext.currentMembership?.role !== 'owner')
      ) {
        throw new Error('FAMILY_OWNER_REQUIRED');
      }
      const pet =
        createNewFamily || familyContext.backendCapability === 'LEGACY_PET'
          ? await createNewFamilyWithPet.mutateAsync(values)
          : await createExistingFamilyPet.mutateAsync(values);
      if (
        createNewFamily &&
        familyContext.backendCapability === 'FAMILY_MULTI_PET'
      ) {
        await queryClient.invalidateQueries({
          queryKey: familyKeys.list(user?.id),
        });
        setCurrentFamilyId(pet.family_id, user?.id ?? null);
      }
      setCurrentPetId(pet.id, user?.id ?? null);
      let avatarWarning = false;

      if (avatarChange.type === 'replace' && user) {
        let uploadedPath: string | null = null;

        try {
          uploadedPath = await uploadPetAvatar({
            avatar: avatarChange.avatar,
            petId: pet.id,
            userId: user.id,
          });
          const petWithAvatar = await updatePetAvatarPath(pet.id, uploadedPath);
          queryClient.setQueryData(
            petKeys.detail(user.id, pet.id),
            petWithAvatar,
          );
        } catch {
          if (uploadedPath) {
            await removePetAvatar(uploadedPath).catch(() => undefined);
          }
          avatarWarning = true;
        }
      }

      await queryClient.invalidateQueries({ queryKey: petKeys.all(user?.id) });
      showFeedback(
        avatarWarning
          ? t('pets.errors.avatarUploadAfterCreate')
          : t(createNewFamily ? 'family.create.saved' : 'pets.create.saved'),
        avatarWarning ? 'error' : 'success',
      );
      router.replace({ pathname: '/pets/[id]', params: { id: pet.id } });
    } catch (error) {
      setSubmitError(
        t(
          isAlreadyInFamilyError(error)
            ? 'family.single.alreadyInFamily'
            : 'pets.errors.create',
        ),
      );
    }
  };

  const goBack = () =>
    router.canGoBack() ? router.back() : router.navigate('/pets');
  const familyMode = familyContext.backendCapability === 'FAMILY_MULTI_PET';
  const loading =
    familyContext.capabilityQuery.isPending ||
    familyContext.petsQuery.isPending ||
    (familyMode && familyContext.familiesQuery.isPending);
  const failed =
    familyContext.capabilityQuery.isError ||
    familyContext.petsQuery.isError ||
    (familyMode && familyContext.familiesQuery.isError);

  // A failed capability check also leaves the dependent pet query pending.
  if (loading && !failed) {
    const label = t('family.lifecycle.loading');
    return createNewFamily ? (
      <AuthScreen
        account="family"
        title={t('family.create.title')}
        subtitle={label}
      >
        <ActivityIndicator color={homeColors.secondaryText} />
      </AuthScreen>
    ) : (
      <Screen style={styles.screen} contentContainerStyle={styles.state} scroll>
        <ActivityIndicator color={homeColors.secondaryText} />
        <AppText style={styles.message} accessibilityLiveRegion="polite">
          {label}
        </AppText>
        <AppButton
          label={t('common.back')}
          onPress={goBack}
          style={styles.primary}
        />
      </Screen>
    );
  }

  if (failed) {
    const retry = () => {
      void familyContext.capabilityQuery.refetch();
      if (familyContext.capabilityQuery.isError) return;
      if (familyMode) void familyContext.familiesQuery.refetch();
      void familyContext.petsQuery.refetch();
    };
    if (!createNewFamily) {
      return (
        <PetCreationNotice
          body={t('family.lifecycle.loadError')}
          label={t('common.retry')}
          onPress={retry}
          secondaryLabel={t('common.back')}
          onSecondary={goBack}
        />
      );
    }
    return (
      <AuthScreen account="family" title={t('family.create.title')}>
        <FormMessage account message={t('family.lifecycle.loadError')} />
        <AuthSubmit label={t('common.retry')} onPress={retry} />
      </AuthScreen>
    );
  }

  if (
    familyContext.backendCapability === 'LEGACY_PET' &&
    familyContext.pets.length
  ) {
    if (!createNewFamily) {
      return (
        <PetCreationNotice
          body={t('family.bridge.secondPetUnavailable')}
          label={t('common.back')}
          onPress={() => router.replace('/pets')}
        />
      );
    }
    return (
      <AuthScreen
        account="family"
        title={t('family.create.title')}
        subtitle={t('family.bridge.secondPetUnavailable')}
      >
        <AuthSubmit
          label={t('common.back')}
          onPress={() => router.replace('/pets')}
        />
      </AuthScreen>
    );
  }

  if (createNewFamily && currentFamilyId) {
    return (
      <AuthScreen
        account="family"
        title={t('family.create.title')}
        subtitle={t('family.single.alreadyInFamily')}
      >
        <AuthSubmit
          label={t('family.lifecycle.manage')}
          onPress={() => router.replace('/families')}
        />
      </AuthScreen>
    );
  }

  if (
    !createNewFamily &&
    !currentFamilyId &&
    familyContext.backendCapability !== 'LEGACY_PET'
  ) {
    return (
      <PetCreationNotice
        body={t('pets.create.noFamily')}
        label={t('family.create.action')}
        onPress={() => router.replace('/families/new')}
        secondaryLabel={t('family.join.action')}
        onSecondary={() => router.push('/join-family')}
      />
    );
  }

  if (
    !createNewFamily &&
    familyContext.backendCapability !== 'LEGACY_PET' &&
    familyContext.currentMembership?.role !== 'owner'
  ) {
    return (
      <PetCreationNotice
        body={t('pets.create.ownerOnly')}
        label={t('profile.manageFamilies')}
        onPress={() => router.replace('/families')}
        secondaryLabel={t('common.back')}
        onSecondary={goBack}
      />
    );
  }

  if (!createNewFamily) {
    const subtitle = familyContext.currentFamily
      ? t('pets.create.existingFamilySubtitle', {
          name: familyLabel(familyContext.currentFamily, familyContext.pets, t),
        })
      : t('pets.create.subtitle');
    return (
      <PetProfileEditor
        key={currentFamilyId}
        creation={{ subtitle }}
        onBack={goBack}
        onSubmit={handleSubmit}
        submitError={submitError}
        submitLabel={t('pets.create.submit')}
      />
    );
  }

  return (
    <AuthScreen
      account="family"
      title={t('family.create.title')}
      subtitle={t('family.create.subtitle')}
    >
      <FirstPetForm
        onBack={goBack}
        onSubmit={handleSubmit}
        submitError={submitError}
        submitLabel={t('family.create.submit')}
      />
    </AuthScreen>
  );
}

function FirstPetForm(props: PetFormProps & { onBack: () => void }) {
  const { t } = useTranslation();
  const form = usePetFormState(props);
  return (
    <>
      <View pointerEvents={form.isSubmitting ? 'none' : 'auto'}>
        <PetProfileFields form={form} creating />
      </View>
      {props.submitError ? (
        <FormMessage account message={props.submitError} />
      ) : null}
      <AuthSubmit
        label={props.submitLabel}
        disabled={form.isPickingAvatar}
        loading={form.isSubmitting}
        onPress={() => {
          Keyboard.dismiss();
          void form.submit();
        }}
      />
      <AuthSecondaryAction
        label={t('common.cancel')}
        disabled={form.isSubmitting || form.isPickingAvatar}
        onPress={props.onBack}
      />
    </>
  );
}

function PetCreationNotice({
  body,
  label,
  onPress,
  secondaryLabel,
  onSecondary,
}: {
  body: string;
  label: string;
  onPress: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Screen style={styles.screen} contentContainerStyle={styles.state} scroll>
      <AppText accessibilityRole="header" style={styles.title}>
        {t('pets.create.title')}
      </AppText>
      <AppText style={styles.message}>{body}</AppText>
      <AppButton label={label} onPress={onPress} style={styles.primary} />
      {secondaryLabel && onSecondary ? (
        <AppButton
          variant="secondary"
          label={secondaryLabel}
          onPress={onSecondary}
          style={styles.secondary}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  state: { alignItems: 'center', justifyContent: 'center', gap: 14 },
  title: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: homeColors.text,
    textAlign: 'center',
  },
  message: {
    maxWidth: 320,
    textAlign: 'center',
    fontSize: 15,
    lineHeight: 22,
    color: homeColors.secondaryText,
  },
  primary: { backgroundColor: homeColors.controlText },
  secondary: { backgroundColor: homeColors.surface },
});

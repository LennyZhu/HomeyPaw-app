import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { useFeedback } from '@/components/feedback-provider';
import { LoadingView } from '@/components/loading-view';
import { Screen } from '@/components/screen';
import { PetSwitcherModal } from '@/features/pets/components/pet-switcher-modal';
import { useCurrentPet } from '@/features/pets/use-current-pet';
import { logError } from '@/lib/logger';
import { spacing } from '@/theme';
import { homeColors } from '@/theme/home-and-tabs';

import type { CareFormValues } from './care-schema';
import { isCareType, isHealthObservationType } from './care-types';
import { useCreateCareLog } from './care-queries';
import { checkInAppearance } from './check-in-appearance';
import {
  CareEditor,
  CareEditorPet,
  CareActivityHeader,
} from './components/care-editor';
import { CareForm } from './components/care-form';

function createCareSession() {
  return {
    careId: Crypto.randomUUID(),
    initialValues: {
      durationMinutes: '',
      note: '',
      occurredAt: new Date().toISOString(),
    } satisfies CareFormValues,
  };
}

export default function NewCareScreen() {
  const { subtype, type } = useLocalSearchParams<{
    subtype?: string;
    type?: string;
  }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { showFeedback } = useFeedback();
  const petsState = useCurrentPet();
  const createCare = useCreateCareLog();
  const [session, setSession] = useState(createCareSession);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setSession(createCareSession());
      setSubmitError(null);
    }, []),
  );

  if (petsState.isPending)
    return <LoadingView label={t('pets.loading.list')} />;

  const healthSubtype =
    type === 'health' && isHealthObservationType(subtype) ? subtype : null;
  const validType = isCareType(type);
  const kind = validType && type !== 'health' ? type : healthSubtype;
  if (!validType || !kind) {
    return (
      <Screen modal style={styles.screen} contentContainerStyle={styles.empty}>
        <AppText tone="error">{t('care.errors.invalidType')}</AppText>
        <AppButton
          style={styles.button}
          label={t('common.back')}
          onPress={() => router.back()}
        />
      </Screen>
    );
  }

  if (petsState.isError) {
    return (
      <Screen modal style={styles.screen} contentContainerStyle={styles.empty}>
        <AppText tone="error">{t('pets.errors.load')}</AppText>
        <AppButton
          label={t('common.retry')}
          onPress={() => void petsState.refetch()}
          style={styles.button}
        />
      </Screen>
    );
  }

  if (!petsState.currentPet) {
    return (
      <Screen modal style={styles.screen} contentContainerStyle={styles.empty}>
        <EmptyState
          actionLabel={t('pets.empty.action')}
          body={t('care.empty.noPetBody')}
          icon="paw-outline"
          onActionPress={() => router.push('/pets/new')}
          title={t('care.empty.noPetTitle')}
        />
      </Screen>
    );
  }
  const appearance = checkInAppearance[kind];
  const pet = petsState.currentPet;
  const switchable = petsState.pets.length > 1;
  const activity = healthSubtype
    ? t(`care.health.subtypes.${healthSubtype}`)
    : t(`care.types.${type}`);
  const subtitle =
    type === 'health' ? t('care.health.subtitle') : t('care.create.subtitle');
  return (
    <>
      <CareEditor
        title={type === 'health' ? t('care.health.record') : t('care.home.add')}
      >
        <CareEditorPet
          pet={pet}
          onSwitch={switchable ? () => setIsSwitcherOpen(true) : undefined}
        />
        <CareForm
          checkInHeader={
            <CareActivityHeader
              appearance={appearance}
              label={activity}
              hint={subtitle}
            />
          }
          careType={type}
          healthSubtype={healthSubtype}
          initialValues={session.initialValues}
          key={session.careId}
          onSubmit={async (values) => {
            setSubmitError(null);
            try {
              await createCare.mutateAsync({
                careId: session.careId,
                careType: type,
                healthSubtype,
                petId: petsState.currentPet!.id,
                values,
              });
              showFeedback(t('care.create.saved'));
              router.replace('/');
            } catch (error) {
              logError('care-create', error);
              setSubmitError(t('care.errors.create'));
            }
          }}
          petName={petsState.currentPet.name}
          submitError={submitError}
          submitLabel={
            type === 'health'
              ? t('care.health.submit')
              : t('care.create.submit')
          }
        />
      </CareEditor>
      <PetSwitcherModal
        canAddPet={petsState.canAddPet}
        currentPetId={petsState.currentPetId}
        onAddPet={() => {
          setIsSwitcherOpen(false);
          router.push('/pets/new');
        }}
        onClose={() => setIsSwitcherOpen(false)}
        onSelectPet={(petId) => {
          petsState.setCurrentPetId(petId);
          setSession(createCareSession());
          setSubmitError(null);
          setIsSwitcherOpen(false);
        }}
        pets={petsState.pets}
        visible={isSwitcherOpen}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  empty: {
    gap: spacing.lg,
    justifyContent: 'center',
    paddingBottom: spacing.huge,
  },
  button: { backgroundColor: homeColors.controlText },
});

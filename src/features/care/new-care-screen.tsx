import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { useFeedback } from '@/components/feedback-provider';
import { IconButton } from '@/components/icon-button';
import { LoadingView } from '@/components/loading-view';
import { Screen } from '@/components/screen';
import { PetSwitcherModal } from '@/features/pets/components/pet-switcher-modal';
import { useCurrentPet } from '@/features/pets/use-current-pet';
import { logError } from '@/lib/logger';
import { spacing } from '@/theme';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';
import { PetAvatar } from '@/features/pets/components/pet-avatar';

import type { CareFormValues } from './care-schema';
import { isCareType, isHealthObservationType } from './care-types';
import { useCreateCareLog } from './care-queries';
import { checkInAppearance } from './check-in-appearance';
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
    <Screen
      modal
      style={styles.screen}
      contentContainerStyle={styles.container}
    >
      <View style={styles.header}>
        <IconButton
          accessibilityLabel={t('common.back')}
          icon="chevron-back"
          size={24}
          color={homeColors.text}
          style={styles.back}
          onPress={() => router.back()}
        />
        <AppText accessibilityRole="header" style={styles.title}>
          {type === 'health' ? t('care.health.record') : t('care.home.add')}
        </AppText>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <Pressable
          accessible
          accessibilityRole={switchable ? 'button' : 'text'}
          accessibilityLabel={
            switchable ? `${pet.name}, ${t('care.form.changePet')}` : pet.name
          }
          disabled={!switchable}
          onPress={() => setIsSwitcherOpen(true)}
          style={({ pressed }) => [
            styles.petSelector,
            pressed && styles.pressed,
          ]}
        >
          <PetAvatar
            name={pet.name}
            avatarPath={pet.avatar_path}
            size={52}
            accessibilityLabel={pet.name}
            fallbackColors={journalAvatarColors}
          />
          <View style={styles.petCopy}>
            <AppText style={styles.forPet}>{t('care.form.forPet')}</AppText>
            <View style={styles.petRow}>
              <AppText style={styles.name}>{pet.name}</AppText>
              {switchable ? (
                <Ionicons
                  name="chevron-down"
                  size={17}
                  color={homeColors.controlText}
                />
              ) : null}
            </View>
          </View>
        </Pressable>
        <CareForm
          checkInHeader={
            <View style={styles.activity}>
              <MaterialCommunityIcons
                name={appearance.icon}
                size={26}
                color={appearance.ink}
                accessible={false}
              />
              <AppText
                accessibilityRole="header"
                accessibilityHint={subtitle}
                style={styles.activityTitle}
              >
                {activity}
              </AppText>
            </View>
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
      </ScrollView>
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  container: { paddingHorizontal: 0 },
  content: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
    gap: 16,
  },
  empty: {
    gap: spacing.lg,
    justifyContent: 'center',
    paddingBottom: spacing.huge,
  },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingRight: 52,
  },
  back: { backgroundColor: 'transparent' },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: homeColors.text,
  },
  petSelector: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  petCopy: { flex: 1, gap: 2 },
  petRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  forPet: { fontSize: 13, lineHeight: 18, color: homeColors.secondaryText },
  name: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '600',
    color: homeColors.text,
    flexShrink: 1,
  },
  activity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: homeColors.border,
  },
  activityTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: homeColors.text,
    flexShrink: 1,
  },
  button: { backgroundColor: homeColors.controlText },
  pressed: { opacity: 0.62 },
});

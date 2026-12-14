import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentProps, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { useFeedback } from '@/components/feedback-provider';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { useAuth } from '@/features/auth/auth-context';
import { usePetMembers } from '@/features/family/family-queries';
import { useBackendCapability } from '@/features/family/backend-capability';
import { useCurrentPetStore } from '@/stores/current-pet-store';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';

import { PetAvatar } from './components/pet-avatar';
import { formatDateOnly, getCompanionDays } from './pet-dates';
import { getPetAgeLabel, getPetBreedSpeciesLabel } from './pet-display';
import { useDeletePet, usePet } from './pet-queries';

export default function PetDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { i18n, t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 310 || fontScale > 1.4;
  const { showFeedback } = useFeedback();
  const { user } = useAuth();
  const capabilityQuery = useBackendCapability();
  const petQuery = usePet(id);
  const membersQuery = usePetMembers(id);
  const deletePet = useDeletePet();
  const currentPetId = useCurrentPetStore((state) => state.currentPetId);
  const setCurrentPetId = useCurrentPetStore((state) => state.setCurrentPetId);
  const [showWebConfirmation, setShowWebConfirmation] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const performDelete = async () => {
    setDeleteError(null);

    try {
      const result = await deletePet.mutateAsync(id);
      if (currentPetId === id) {
        setCurrentPetId(result.nextPetId ?? null, user?.id ?? null);
      }
      router.replace('/pets');

      if (result.avatarCleanupPending) {
        showFeedback(t('pets.errors.avatarCleanupPending'), 'error');
      }
    } catch {
      setDeleteError(t('pets.errors.delete'));
    }
  };

  const confirmDelete = () => {
    const pet = petQuery.data;

    if (!pet) {
      return;
    }

    if (Platform.OS === 'web') {
      setShowWebConfirmation(true);
      return;
    }

    Alert.alert(
      t('pets.delete.title', { name: pet.name }),
      t('pets.delete.body', { name: pet.name }),
      [
        { style: 'cancel', text: t('common.cancel') },
        {
          style: 'destructive',
          text: t('pets.delete.action'),
          onPress: () => void performDelete(),
        },
      ],
    );
  };

  const goBack = () =>
    router.canGoBack() ? router.back() : router.navigate('/pets');
  const pet = petQuery.data;
  const denied = [petQuery.error, membersQuery.error].some(
    (error) => error && 'code' in error && error.code === '42501',
  );
  const failed =
    capabilityQuery.isError || petQuery.isError || membersQuery.isError;
  const loading = !failed && (capabilityQuery.isPending || petQuery.isPending);
  if (loading || capabilityQuery.isError || membersQuery.isError || !pet) {
    return (
      <Screen style={styles.screen} contentContainerStyle={styles.state} scroll>
        {loading ? (
          <ActivityIndicator color={homeColors.secondaryText} />
        ) : (
          <Ionicons
            accessible={false}
            name="alert-circle-outline"
            color={homeColors.secondaryText}
            size={34}
          />
        )}
        <AppText accessibilityLiveRegion="polite" style={styles.subtitle}>
          {t(
            loading
              ? 'pets.loading.detail'
              : failed && !denied
                ? 'pets.errors.load'
                : 'pets.errors.notFound',
          )}
        </AppText>
        {failed ? (
          <AppButton
            label={t('common.retry')}
            style={styles.backAction}
            onPress={() => {
              if (capabilityQuery.isError) void capabilityQuery.refetch();
              if (petQuery.isError) void petQuery.refetch();
              if (membersQuery.isError) void membersQuery.refetch();
            }}
          />
        ) : null}
        <AppButton
          label={t('common.back')}
          onPress={loading ? goBack : () => router.replace('/pets')}
          variant={failed ? 'secondary' : 'primary'}
          style={failed ? styles.secondaryBack : styles.backAction}
        />
      </Screen>
    );
  }

  const age = getPetAgeLabel(pet, t);
  const companionDays = getCompanionDays(pet.adoption_date);
  const birthday = formatDateOnly(pet.birthday, i18n.language);
  const adoptionDate = formatDateOnly(pet.adoption_date, i18n.language);
  const members = membersQuery.data ?? [];
  const isOwner = members.some(
    (member) => member.userId === user?.id && member.role === 'owner',
  );

  const details = [
    [t('pets.fields.species'), t(`pets.codes.${pet.species}`)],
    [t('pets.fields.breed'), pet.breed],
    [t('pets.fields.gender'), t(`pets.codes.${pet.gender}`)],
    [t('pets.fields.birthday'), birthday],
    [t('pets.fields.adoptionDate'), adoptionDate],
    [
      t('pets.detail.weight'),
      pet.weight === null
        ? null
        : t('pets.detail.weightValue', { weight: pet.weight }),
    ],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));

  return (
    <Screen style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <IconButton
          accessibilityLabel={t('common.back')}
          icon="chevron-back"
          color={homeColors.text}
          style={styles.backIcon}
          size={26}
          onPress={goBack}
        />
        <AppText accessibilityRole="header" style={styles.title}>
          {t('pets.detail.title')}
        </AppText>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 24 },
        ]}
      >
        <View style={styles.hero}>
          <PetAvatar
            accessibilityLabel={t('pets.avatar.accessibility', {
              name: pet.name,
            })}
            avatarPath={pet.avatar_path}
            name={pet.name}
            size={104}
            fallbackColors={journalAvatarColors}
          />
          <AppText style={styles.name} variant="title2">
            {pet.name}
          </AppText>
          <AppText style={styles.subtitle}>
            {getPetBreedSpeciesLabel(pet, t)} · {t(`pets.codes.${pet.gender}`)}
          </AppText>
          {age || companionDays !== null ? (
            <View style={[styles.metrics, stacked && styles.stacked]}>
              {age ? (
                <View style={[styles.metric, !stacked && styles.metricColumn]}>
                  <AppText style={styles.metricValue}>{age}</AppText>
                  <AppText style={styles.metricLabel}>
                    {t('pets.fields.age')}
                  </AppText>
                </View>
              ) : null}
              {age && companionDays !== null && !stacked ? (
                <View style={styles.metricDivider} />
              ) : null}
              {companionDays !== null ? (
                <View style={[styles.metric, !stacked && styles.metricColumn]}>
                  <AppText style={styles.metricValue}>
                    {new Intl.NumberFormat(i18n.language).format(companionDays)}
                  </AppText>
                  <AppText style={styles.metricLabel}>
                    {t('pets.detail.companionDays')}
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        <AppText accessibilityRole="header" style={styles.sectionTitle}>
          {t('pets.detail.info')}
        </AppText>
        <View style={styles.settingsCard}>
          {details.map(([label, value], index) => (
            <View
              key={label}
              style={[
                styles.detailRow,
                index > 0 && styles.divider,
                stacked && styles.stacked,
              ]}
            >
              <AppText style={styles.detailLabel}>{label}</AppText>
              <AppText
                style={[styles.detailValue, !stacked && styles.trailing]}
              >
                {value}
              </AppText>
            </View>
          ))}
          {pet.description ? (
            <View style={[styles.description, styles.divider]}>
              <AppText style={styles.detailLabel}>
                {t('pets.fields.description')}
              </AppText>
              <AppText style={styles.detailValue}>{pet.description}</AppText>
            </View>
          ) : null}
          {isOwner ? (
            <View style={styles.editSection}>
              <ProfileAction
                icon="create-outline"
                label={t('pets.edit.action')}
                onPress={() =>
                  router.push({
                    pathname: '/pets/[id]/edit',
                    params: { id: pet.id },
                  })
                }
              />
            </View>
          ) : null}
        </View>

        <View>
          <AppText accessibilityRole="header" style={styles.sectionTitle}>
            {t('pets.detail.familySection')}
          </AppText>
          <View style={styles.settingsCard}>
            <ProfileAction
              icon="people-outline"
              label={t('family.members.detailAction', {
                count: membersQuery.isSuccess ? members.length : '…',
              })}
              onPress={() => router.push(`/pets/${pet.id}/members` as Href)}
            />
            {pet.family_id ? (
              <ProfileAction
                divider
                icon="settings-outline"
                label={t('family.lifecycle.manage')}
                onPress={() =>
                  router.push({
                    pathname: '/families/[id]',
                    params: { id: pet.family_id! },
                  })
                }
              />
            ) : null}
          </View>
        </View>

        {isOwner ? (
          <View style={styles.dangerZone}>
            <AppText style={styles.sectionTitle} accessibilityRole="header">
              {t('accountSecurity.dangerZone')}
            </AppText>
            <View style={styles.settingsCard}>
              {showWebConfirmation ? (
                <View style={styles.webConfirmation}>
                  <AppText style={styles.actionLabel} variant="headline">
                    {t('pets.delete.title', { name: pet.name })}
                  </AppText>
                  <AppText style={styles.descriptionText}>
                    {t('pets.delete.body', { name: pet.name })}
                  </AppText>
                  <AppButton
                    disabled={deletePet.isPending}
                    label={t('common.cancel')}
                    onPress={() => setShowWebConfirmation(false)}
                    variant="secondary"
                    style={styles.cancel}
                  />
                  <ProfileAction
                    busy={deletePet.isPending}
                    danger
                    label={t('pets.delete.action')}
                    onPress={() => void performDelete()}
                  />
                </View>
              ) : (
                <ProfileAction
                  danger
                  icon="trash-outline"
                  label={t('pets.delete.action')}
                  busy={deletePet.isPending}
                  onPress={confirmDelete}
                />
              )}
            </View>
            {deleteError ? <AppText tone="error">{deleteError}</AppText> : null}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function ProfileAction({
  icon,
  label,
  onPress,
  busy = false,
  danger = false,
  divider = false,
}: {
  icon?: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  busy?: boolean;
  danger?: boolean;
  divider?: boolean;
}) {
  const color = danger ? homeColors.danger : homeColors.controlText;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      accessibilityState={{ busy, disabled: busy }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        divider && styles.divider,
        (pressed || busy) && styles.pressed,
      ]}
    >
      {icon ? (
        <Ionicons accessible={false} color={color} name={icon} size={21} />
      ) : null}
      <AppText style={[styles.actionLabel, { color }]}>{label}</AppText>
      {busy ? (
        <ActivityIndicator color={color} />
      ) : !danger ? (
        <Ionicons
          accessible={false}
          name="chevron-forward"
          size={17}
          color="#909094"
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  secondaryBack: { backgroundColor: homeColors.controlSurface },
  screen: { backgroundColor: homeColors.background },
  content: { paddingHorizontal: 0 },
  header: {
    minHeight: 56,
    paddingVertical: 6,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backIcon: { backgroundColor: 'transparent' },
  spacer: { width: 44 },
  title: {
    flex: 1,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    textAlign: 'center',
    color: homeColors.text,
  },
  scroll: { paddingHorizontal: 20 },
  state: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  backAction: { backgroundColor: homeColors.controlText },
  hero: { alignItems: 'center', paddingTop: 12, paddingBottom: 4 },
  name: {
    textAlign: 'center',
    color: homeColors.text,
    fontSize: 25,
    lineHeight: 32,
    fontWeight: '600',
    marginTop: 12,
  },
  subtitle: {
    textAlign: 'center',
    color: homeColors.secondaryText,
    fontSize: 15,
    lineHeight: 21,
    marginTop: 4,
  },
  metrics: {
    marginTop: 20,
    width: '100%',
    maxWidth: 340,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricColumn: { flex: 1 },
  metric: {
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
  },
  metricValue: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600',
    color: homeColors.text,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontSize: 13,
    lineHeight: 18,
    color: homeColors.secondaryText,
    textAlign: 'center',
  },
  metricDivider: {
    height: 32,
    width: StyleSheet.hairlineWidth,
    backgroundColor: '#C8C8C8',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    color: homeColors.secondaryText,
    marginLeft: 16,
    marginBottom: 7,
    marginTop: 22,
  },
  settingsCard: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  detailRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeColors.border,
  },
  detailLabel: {
    fontSize: 15,
    lineHeight: 21,
    color: homeColors.secondaryText,
    flexShrink: 1,
  },
  detailValue: { fontSize: 16, lineHeight: 23, color: homeColors.text },
  trailing: { textAlign: 'right', flexShrink: 1 },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 6 },
  description: { paddingVertical: 14, gap: 6 },
  editSection: {
    borderTopColor: homeColors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingVertical: 12,
  },
  actionLabel: {
    flexShrink: 1,
    flexGrow: 1,
    fontSize: 16,
    lineHeight: 23,
    color: homeColors.text,
  },
  dangerZone: { marginBottom: 8 },
  webConfirmation: { gap: 12, paddingTop: 16 },
  descriptionText: { color: homeColors.secondaryText },
  cancel: { backgroundColor: homeColors.controlSurface },
  pressed: { opacity: 0.55 },
});

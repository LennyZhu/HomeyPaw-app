import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { useCurrentFamily } from '@/features/family/use-current-family';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';

import { PetAvatar } from './components/pet-avatar';
import { PetsCreateActionsModal } from './components/pets-create-actions-modal';
import { getPetSummaryLabel } from './pet-display';

export default function PetsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    backendCapability,
    capabilityQuery,
    currentFamilyId,
    currentMembership,
    familiesQuery,
    petsQuery,
  } = useCurrentFamily();
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const canAddPet = Boolean(
    backendCapability === 'FAMILY_MULTI_PET' &&
    currentFamilyId &&
    currentMembership?.role === 'owner',
  );

  const needsFamily = backendCapability === 'FAMILY_MULTI_PET';
  const failedQuery = capabilityQuery.isError
    ? capabilityQuery
    : petsQuery.isError
      ? petsQuery
      : needsFamily && familiesQuery.isError
        ? familiesQuery
        : null;
  const loading =
    !petsQuery.data?.length &&
    (capabilityQuery.isPending ||
      petsQuery.isPending ||
      (needsFamily && familiesQuery.isPending));

  return (
    <Screen style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <IconButton
          accessibilityLabel={t('common.back')}
          color={homeColors.text}
          size={26}
          icon="chevron-back"
          style={styles.iconButton}
          onPress={() =>
            router.canGoBack() ? router.back() : router.navigate('/profile')
          }
        />
        <AppText
          accessibilityRole="header"
          style={styles.headerTitle}
          variant="title3"
        >
          {t('pets.list.title')}
        </AppText>
        {(
          backendCapability === 'LEGACY_PET'
            ? petsQuery.isSuccess && petsQuery.data.length === 0
            : familiesQuery.isSuccess &&
              (!currentFamilyId || currentMembership?.role === 'owner')
        ) ? (
          <IconButton
            accessibilityLabel={t('pets.list.createActions')}
            icon="add"
            style={styles.iconButton}
            size={26}
            color={homeColors.text}
            onPress={() => setIsCreateMenuOpen(true)}
          />
        ) : (
          <View style={styles.headerSpacer} />
        )}
      </View>

      <PetsCreateActionsModal
        canAddPet={canAddPet}
        canCreateOrJoinFamily={
          backendCapability === 'LEGACY_PET'
            ? petsQuery.isSuccess && petsQuery.data.length === 0
            : familiesQuery.isSuccess && !currentFamilyId
        }
        onAddPet={() => {
          setIsCreateMenuOpen(false);
          router.push('/pets/new');
        }}
        onCancel={() => setIsCreateMenuOpen(false)}
        onCreateFamily={() => {
          setIsCreateMenuOpen(false);
          router.push('/families/new');
        }}
        onJoinFamily={() => {
          setIsCreateMenuOpen(false);
          router.push('/join-family' as Href);
        }}
        visible={isCreateMenuOpen}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 24 },
        ]}
      >
        {failedQuery ? (
          <View
            style={[
              styles.state,
              !!petsQuery.data?.length && styles.inlineError,
            ]}
          >
            <Ionicons
              accessible={false}
              name="cloud-offline-outline"
              color={homeColors.secondaryText}
              size={34}
            />
            <AppText style={styles.description}>
              {t('pets.errors.load')}
            </AppText>
            <AppButton
              label={t('common.retry')}
              style={styles.primary}
              onPress={() => void failedQuery.refetch()}
            />
          </View>
        ) : loading ? (
          <View style={styles.state} accessibilityLiveRegion="polite">
            <ActivityIndicator color={homeColors.secondaryText} />
            <AppText style={styles.description}>
              {t('pets.loading.list')}
            </AppText>
          </View>
        ) : petsQuery.isSuccess && petsQuery.data.length === 0 ? (
          <View style={styles.state}>
            <PetsEmptyState
              {...(!currentFamilyId || canAddPet
                ? {
                    actionLabel: t(
                      currentFamilyId
                        ? 'pets.empty.action'
                        : 'family.create.action',
                    ),
                    onActionPress: () =>
                      router.push(
                        currentFamilyId ? '/pets/new' : '/families/new',
                      ),
                  }
                : {})}
              body={t(
                !currentFamilyId
                  ? 'pets.empty.noFamilyBody'
                  : canAddPet
                    ? 'pets.empty.body'
                    : 'pets.empty.memberBody',
              )}
              title={t('pets.empty.title')}
            />
            {!currentFamilyId ? (
              <AppButton
                label={t('family.join.action')}
                onPress={() => router.push('/join-family' as Href)}
                variant="secondary"
                style={styles.join}
              />
            ) : null}
          </View>
        ) : null}

        {petsQuery.data?.length ? (
          <View style={styles.list}>
            {petsQuery.data.map((pet) => (
              <Pressable
                accessibilityRole="button"
                key={pet.id}
                onPress={() =>
                  router.push({
                    pathname: '/pets/[id]',
                    params: { id: pet.id },
                  })
                }
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <PetAvatar
                  accessibilityLabel={t('pets.avatar.accessibility', {
                    name: pet.name,
                  })}
                  avatarPath={pet.avatar_path}
                  name={pet.name}
                  size={60}
                  fallbackColors={journalAvatarColors}
                />
                <View
                  style={[
                    styles.rowContent,
                    pet.id !== petsQuery.data[0]?.id && styles.divider,
                  ]}
                >
                  <View style={styles.rowCopy}>
                    <AppText style={styles.petName} variant="headline">
                      {pet.name}
                    </AppText>
                    <AppText style={styles.summary} variant="subheadline">
                      {getPetSummaryLabel(pet, t)}
                    </AppText>
                  </View>
                  <Ionicons
                    accessible={false}
                    color="#909094"
                    name="chevron-forward"
                    size={17}
                  />
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function PetsEmptyState({
  title,
  body,
  actionLabel,
  onActionPress,
}: {
  title: string;
  body: string;
  actionLabel?: string;
  onActionPress?: () => void;
}) {
  return (
    <>
      <Ionicons
        accessible={false}
        name="paw-outline"
        size={38}
        color={homeColors.controlSecondaryText}
      />
      <AppText accessibilityRole="header" style={styles.emptyTitle}>
        {title}
      </AppText>
      <AppText style={styles.description}>{body}</AppText>
      {actionLabel && onActionPress ? (
        <AppButton
          label={actionLabel}
          onPress={onActionPress}
          style={styles.primary}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  content: { paddingHorizontal: 0 },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: homeColors.text,
  },
  iconButton: { backgroundColor: 'transparent' },
  headerSpacer: { width: 44 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12 },
  list: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowContent: {
    flex: 1,
    minHeight: 92,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeColors.border,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 4 },
  petName: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: homeColors.text,
  },
  summary: { fontSize: 14, lineHeight: 20, color: homeColors.secondaryText },
  state: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 24,
  },
  inlineError: { flexGrow: 0 },
  emptyTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: homeColors.text,
    textAlign: 'center',
    marginTop: 6,
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
    color: homeColors.secondaryText,
    textAlign: 'center',
    maxWidth: 310,
  },
  primary: { backgroundColor: homeColors.controlText, marginTop: 10 },
  join: { backgroundColor: homeColors.surface },
  pressed: { opacity: 0.55 },
});

import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { IconButton } from '@/components/icon-button';
import { SettingsRow } from '@/components/settings-row';
import { useAuth } from '@/features/auth/auth-context';
import {
  isFamilyPlusAvailable,
  isFamilyPlusRelease,
  isFamilyPlusSandbox,
} from '@/features/billing/family-plus-environment';
import { FamilyPlusBadge } from '@/features/billing/components/family-plus-badge';
import { useFamilyPlus } from '@/features/billing/use-family-plus';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';
import { PetAvatar } from '@/features/pets/components/pet-avatar';
import { getPetSummaryLabel } from '@/features/pets/pet-display';

import { clearRevokedFamilyAccess } from './family-access-cleanup';
import {
  FamilyActionSheet,
  FamilyManagementPage,
  FamilyNotice,
} from './family-management-layout';
import { familyLabel } from './family-label';
import { useFamilyMemberCapacity } from './use-family-member-capacity';
import {
  deleteFamily,
  useFamilyMemberSummaries,
  useFamilyPets,
  useLeaveFamily,
  useRemoveFamilyMember,
  useTransferFamilyOwnership,
} from './family-queries';
import { useCurrentFamily } from './use-current-family';

export default function FamilySettingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const context = useCurrentFamily();
  const membersQuery = useFamilyMemberSummaries(id);
  const capacityQuery = useFamilyMemberCapacity(id);
  const familyPetsQuery = useFamilyPets(id);
  const leave = useLeaveFamily();
  const transfer = useTransferFamilyOwnership(id);
  const remove = useRemoveFamilyMember(id);
  const [deleting, setDeleting] = useState(false);
  const [webDeleteStep, setWebDeleteStep] = useState<0 | 1 | 2>(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [menu, setMenu] = useState<{
    familyId: string;
    ownerId: string;
    memberId: string;
    step: 'options' | 'transfer' | 'remove';
  } | null>(null);
  const familyAccess = context.families.find(
    (access) => access.family.id === id,
  );
  const role = familyAccess?.membership.role;
  const isOwner = role === 'owner';
  const familyPlan = useFamilyPlus({
    userId: user?.id ?? null,
    familyId: familyAccess?.family.id ?? null,
    role: role ?? null,
    loading: context.familiesQuery.isPending,
    error: context.familiesQuery.isError,
  });
  const pets = familyPetsQuery.data ?? [];
  const members = membersQuery.data ?? [];
  const busy =
    deleting || leave.isPending || transfer.isPending || remove.isPending;
  const name = familyAccess
    ? familyLabel(familyAccess.family, context.pets, t)
    : '';
  const { refetch: refetchFamilies } = context.familiesQuery;
  const { refetch: refetchPets } = context.petsQuery;
  const { refetch: refetchMembers } = membersQuery;
  const { refetch: refetchFamilyPets } = familyPetsQuery;

  useFocusEffect(
    useCallback(() => {
      if (context.backendCapability !== 'FAMILY_MULTI_PET') return;
      void refetchFamilies();
      void refetchPets();
      void refetchMembers();
      void refetchFamilyPets();
    }, [
      context.backendCapability,
      refetchFamilies,
      refetchPets,
      refetchMembers,
      refetchFamilyPets,
    ]),
  );

  useEffect(() => {
    if (
      context.backendCapability !== 'FAMILY_MULTI_PET' ||
      !user ||
      !context.familiesQuery.isSuccess ||
      familyAccess
    )
      return;
    clearRevokedFamilyAccess({
      familyId: id,
      queryClient,
      setCurrentFamilyId: context.setCurrentFamilyId,
      setCurrentPetId: context.setCurrentPetId,
      userId: user.id,
    });
    router.replace('/families');
  }, [
    context.backendCapability,
    context.familiesQuery.isSuccess,
    familyAccess,
    id,
    queryClient,
    router,
    user,
    context.setCurrentFamilyId,
    context.setCurrentPetId,
  ]);

  const reconcileAfterExit = () => {
    if (!user) return;
    clearRevokedFamilyAccess({
      familyId: id,
      queryClient,
      setCurrentFamilyId: context.setCurrentFamilyId,
      setCurrentPetId: context.setCurrentPetId,
      userId: user.id,
    });
    router.replace('/families');
  };

  const confirmAction = (
    title: string,
    body: string,
    label: string,
    action: () => void,
  ) => {
    if (busy) return;
    if (Platform.OS === 'web') {
      if (globalThis.confirm(`${title}\n\n${body}`)) action();
      return;
    }
    Alert.alert(title, body, [
      { style: 'cancel', text: t('common.cancel') },
      { style: 'destructive', text: label, onPress: action },
    ]);
  };

  const doTransfer = (memberUserId: string) => {
    setActionError(null);
    void transfer.mutateAsync(memberUserId).catch(() => {
      setActionError(t('family.lifecycle.transferError'));
      void context.familiesQuery.refetch();
      void membersQuery.refetch();
    });
  };
  const doRemove = (memberUserId: string) => {
    setActionError(null);
    void remove.mutateAsync(memberUserId).catch(() => {
      setActionError(t('family.lifecycle.removeError'));
      void context.familiesQuery.refetch();
      void membersQuery.refetch();
    });
  };
  const doLeave = () => {
    setActionError(null);
    void leave
      .mutateAsync(id)
      .then(reconcileAfterExit)
      .catch(() => {
        setActionError(t('family.lifecycle.leaveError'));
        void context.familiesQuery.refetch();
      });
  };
  const doDelete = async () => {
    if (deleting || !isOwner) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteFamily(id);
      reconcileAfterExit();
    } catch {
      setActionError(t('family.lifecycle.deleteError'));
      void context.familiesQuery.refetch();
      void membersQuery.refetch();
    } finally {
      setDeleting(false);
      setWebDeleteStep(0);
    }
  };
  const confirmDelete = () => {
    if (Platform.OS === 'web') {
      setWebDeleteStep(1);
      return;
    }
    Alert.alert(
      t('family.lifecycle.deleteTitle', { name }),
      t('family.lifecycle.deleteBody', { name }),
      [
        { style: 'cancel', text: t('common.cancel') },
        {
          text: t('common.continue'),
          style: 'destructive',
          onPress: () =>
            Alert.alert(
              t('family.lifecycle.finalDeleteTitle'),
              t('family.lifecycle.finalDeleteBody', { name }),
              [
                { style: 'cancel', text: t('common.cancel') },
                {
                  style: 'destructive',
                  text: t('family.lifecycle.deleteAction'),
                  onPress: () => void doDelete(),
                },
              ],
            ),
        },
      ],
    );
  };

  if (context.capabilityQuery.isError) {
    return (
      <FamilyNotice
        icon="cloud-offline-outline"
        body={t('family.lifecycle.loadError')}
        primary={{
          label: t('common.retry'),
          onPress: () => void context.capabilityQuery.refetch(),
        }}
      />
    );
  }
  if (
    context.capabilityQuery.isPending ||
    context.petsQuery.isPending ||
    (context.backendCapability === 'FAMILY_MULTI_PET' &&
      context.familiesQuery.isPending)
  ) {
    return <FamilyNotice body={t('family.lifecycle.loading')} />;
  }
  if (context.backendCapability === 'LEGACY_PET') {
    return (
      <FamilyNotice
        icon="people-outline"
        body={t('family.bridge.legacyNotice')}
        primary={{
          label: t('profile.myPets'),
          onPress: () => router.replace('/pets'),
        }}
      />
    );
  }

  if (!familyAccess || context.familiesQuery.isError) {
    return (
      <FamilyNotice
        icon="lock-closed-outline"
        body={t('family.lifecycle.unavailable')}
        primary={{
          label: t('common.back'),
          onPress: () => router.replace('/families'),
        }}
      />
    );
  }

  const memberCount =
    capacityQuery.capacity?.count ??
    (membersQuery.data ? members.length : undefined);
  const familyPetCount =
    familyPetsQuery.data?.length ??
    (context.petsQuery.isError
      ? undefined
      : context.pets.filter((pet) => pet.family_id === id).length);

  const target =
    isOwner &&
    menu?.familyId === id &&
    menu.ownerId === user?.id &&
    !membersQuery.isError
      ? members.find(
          (member) =>
            member.userId === menu.memberId &&
            member.userId !== user?.id &&
            (member.role === 'member' || member.role === 'viewer'),
        )
      : undefined;
  const closeMenu = () => setMenu(null);
  const transferring = menu?.step === 'transfer';
  const options = menu?.step === 'options';

  return (
    <FamilyManagementPage>
      <View style={styles.identity}>
        <View style={styles.familyIdentity}>
          <AppText accessibilityRole="header" style={styles.familyName}>
            {name}
          </AppText>
          <FamilyPlusBadge
            snapshot={familyPlan.snapshot}
            colors={{
              background: homeColors.controlText,
              text: homeColors.surface,
            }}
          />
        </View>
        <AppText style={styles.identityDetail}>
          {t(`family.roles.${role}`)}
          {familyPetCount !== undefined
            ? ' · ' + t('family.lifecycle.petCount', { count: familyPetCount })
            : null}
        </AppText>
        {familyPlan.enabled ? (
          <AppText style={styles.identityDetail}>{familyPlan.label}</AppText>
        ) : null}
      </View>

      {isFamilyPlusAvailable() ? (
        <View style={styles.card}>
          <SettingsRow
            neutral
            icon="diamond-outline"
            label={t('familyPlus.entry')}
            subtitle={t(
              isFamilyPlusRelease()
                ? 'familyPlus.entryServer'
                : isFamilyPlusSandbox()
                  ? 'familyPlus.entrySandbox'
                  : 'familyPlus.entryPreview',
            )}
            last
            onPress={() => router.push('/family-plus')}
          />
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={styles.memberHeader}>
          <AppText accessibilityRole="header" style={styles.memberHeading}>
            {t('family.members.title')}
          </AppText>
          {memberCount !== undefined ? (
            <AppText style={styles.capacity}>
              {t('family.members.capacity', {
                count: memberCount,
                maximum: capacityQuery.capacity?.limit ?? '—',
              })}
            </AppText>
          ) : null}
        </View>
        <View style={styles.card}>
          {membersQuery.isPending ? (
            <ListLoading label={t('family.members.loading')} />
          ) : null}
          {membersQuery.isError ? (
            <AppText accessibilityRole="alert" style={styles.error}>
              {t('family.errors.loadMembers')}
            </AppText>
          ) : null}
          {members.map((member, index) => (
            <View key={member.userId}>
              <View style={[styles.memberRow, index > 0 && styles.divider]}>
                <Avatar
                  name={member.displayName}
                  fallbackColors={journalAvatarColors}
                  size={44}
                  accessibilityLabel={t('family.members.avatar', {
                    name: member.displayName,
                  })}
                  source={createStorageImageSource(
                    profileAvatarBucket,
                    member.avatarPath ?? '',
                    member.avatarUrl,
                  )}
                />
                <View style={styles.memberCopy}>
                  <AppText style={styles.memberName}>
                    {member.displayName}
                  </AppText>
                  <AppText style={styles.role}>
                    {t(`family.roles.${member.role}`)}
                  </AppText>
                </View>
                {isOwner &&
                member.userId !== user?.id &&
                (member.role === 'member' || member.role === 'viewer') ? (
                  <IconButton
                    accessibilityLabel={t('family.lifecycle.memberActions', {
                      name: member.displayName,
                    })}
                    color={homeColors.controlText}
                    icon="ellipsis-horizontal"
                    onPress={() => {
                      if (!busy && user)
                        setMenu({
                          familyId: id,
                          ownerId: user.id,
                          memberId: member.userId,
                          step: 'options',
                        });
                    }}
                    style={styles.memberActionButton}
                  />
                ) : null}
              </View>
            </View>
          ))}
          {isOwner ? (
            pets[0] ? (
              <View style={members.length > 0 && styles.divider}>
                <SettingsRow
                  neutral
                  icon="mail-outline"
                  label={t('family.lifecycle.manageInvites')}
                  last
                  onPress={() => router.push(`/pets/${pets[0]?.id}/members`)}
                  subtitle={t('family.invite.fixedRules', {
                    maximum: capacityQuery.capacity?.limit ?? '—',
                  })}
                />
              </View>
            ) : familyPetsQuery.isSuccess ? (
              <AppText
                style={styles.cardNote}
                tone="secondary"
                variant="subheadline"
              >
                {t('family.lifecycle.invitesNeedPet')}
              </AppText>
            ) : null
          ) : null}
        </View>
      </View>

      <View style={styles.section}>
        <AppText accessibilityRole="header" style={styles.sectionTitle}>
          {t('family.lifecycle.petsTitle')}
        </AppText>
        <View style={styles.card}>
          {familyPetsQuery.isPending ? (
            <ListLoading label={t('pets.loading.list')} />
          ) : null}
          {familyPetsQuery.isError ? (
            <AppText accessibilityRole="alert" style={styles.error}>
              {t('pets.errors.load')}
            </AppText>
          ) : null}
          {pets.length === 0 && familyPetsQuery.isSuccess ? (
            <AppText
              style={styles.cardNote}
              tone="secondary"
              variant="subheadline"
            >
              {t('family.lifecycle.zeroPets')}
            </AppText>
          ) : null}
          {pets.map((pet, index) => (
            <SettingsRow
              neutral
              key={pet.id}
              last={!isOwner && index === pets.length - 1}
              leading={
                <PetAvatar
                  name={pet.name}
                  avatarPath={pet.avatar_path}
                  accessibilityLabel={t('pets.avatar.accessibility', {
                    name: pet.name,
                  })}
                  size={48}
                  fallbackColors={journalAvatarColors}
                />
              }
              subtitle={getPetSummaryLabel(pet, t)}
              label={pet.name}
              onPress={() => router.push(`/pets/${pet.id}`)}
            />
          ))}
          {isOwner ? (
            <SettingsRow
              neutral
              icon="add-outline"
              label={t('pets.list.addPet')}
              last
              onPress={() => {
                context.setCurrentFamilyId(id);
                router.push('/pets/new');
              }}
            />
          ) : null}
        </View>
      </View>

      <View style={styles.section}>
        <AppText accessibilityRole="header" style={styles.sectionTitle}>
          {t('family.lifecycle.managementTitle')}
        </AppText>
        <View style={styles.card}>
          {isOwner ? (
            <AppText
              style={styles.cardNote}
              tone="secondary"
              variant="footnote"
            >
              {t('family.lifecycle.ownerLeaveGuidance')}
            </AppText>
          ) : (
            <SettingsRow
              neutral
              busy={leave.isPending}
              danger
              disabled={busy}
              icon="exit-outline"
              label={t('family.lifecycle.leaveAction')}
              last
              onPress={() =>
                confirmAction(
                  t('family.lifecycle.leaveTitle', { name }),
                  t('family.lifecycle.leaveBody', { name }),
                  t('family.lifecycle.leaveAction'),
                  doLeave,
                )
              }
            />
          )}
        </View>
      </View>

      {isOwner ? (
        <View style={styles.dangerZone}>
          <AppText accessibilityRole="header" style={styles.sectionTitle}>
            {t('accountSecurity.dangerZone')}
          </AppText>
          <View style={styles.card}>
            {webDeleteStep > 0 ? (
              <View style={styles.confirmation}>
                <AppText style={styles.memberName}>
                  {webDeleteStep === 1
                    ? t('family.lifecycle.deleteTitle', { name })
                    : t('family.lifecycle.finalDeleteTitle')}
                </AppText>
                <AppText style={styles.role}>
                  {webDeleteStep === 1
                    ? t('family.lifecycle.deleteBody', { name })
                    : t('family.lifecycle.finalDeleteBody', { name })}
                </AppText>
                <View style={styles.confirmationActions}>
                  <AppButton
                    disabled={busy}
                    label={t('common.cancel')}
                    onPress={() => setWebDeleteStep(0)}
                    style={styles.cancel}
                    variant="secondary"
                  />
                  <SettingsRow
                    neutral
                    danger={webDeleteStep === 2}
                    disabled={busy}
                    busy={deleting}
                    label={
                      webDeleteStep === 1
                        ? t('common.continue')
                        : t('family.lifecycle.deleteAction')
                    }
                    last
                    onPress={() =>
                      webDeleteStep === 1
                        ? setWebDeleteStep(2)
                        : void doDelete()
                    }
                  />
                </View>
              </View>
            ) : (
              <SettingsRow
                neutral
                danger
                disabled={busy}
                icon="trash-outline"
                label={t('family.lifecycle.deleteAction')}
                last
                onPress={confirmDelete}
              />
            )}
          </View>
        </View>
      ) : null}
      {target && menu && (!transferring || target.role === 'member') ? (
        <FamilyActionSheet
          onClose={closeMenu}
          title={
            options
              ? target.displayName
              : t(
                  transferring
                    ? 'family.lifecycle.transferTitle'
                    : 'family.lifecycle.removeTitle',
                  { name: target.displayName },
                )
          }
          body={
            options
              ? t(`family.roles.${target.role}`)
              : transferring
                ? t('family.lifecycle.transferBody', {
                    name: target.displayName,
                  })
                : t('family.lifecycle.removeBody', {
                    name: target.displayName,
                    role: t(`family.roles.${target.role}`),
                  })
          }
          {...(options
            ? {
                leading: (
                  <Avatar
                    name={target.displayName}
                    size={48}
                    fallbackColors={journalAvatarColors}
                    accessibilityLabel={t('family.members.avatar', {
                      name: target.displayName,
                    })}
                    source={createStorageImageSource(
                      profileAvatarBucket,
                      target.avatarPath ?? '',
                      target.avatarUrl,
                    )}
                  />
                ),
              }
            : {
                confirm: {
                  label: t(
                    transferring
                      ? 'family.lifecycle.transferAction'
                      : 'family.members.remove',
                  ),
                  disabled: busy,
                  danger: true,
                  onPress: () => {
                    if (busy) return;
                    closeMenu();
                    if (transferring) doTransfer(target.userId);
                    else doRemove(target.userId);
                  },
                },
              })}
        >
          {options ? (
            <View style={styles.card}>
              {target.role === 'member' ? (
                <SettingsRow
                  neutral
                  disabled={busy}
                  icon="swap-horizontal-outline"
                  label={t('family.lifecycle.transferAction')}
                  onPress={() => setMenu({ ...menu, step: 'transfer' })}
                />
              ) : null}
              <SettingsRow
                neutral
                danger
                last
                disabled={busy}
                icon="person-remove-outline"
                label={t('family.members.remove')}
                onPress={() => setMenu({ ...menu, step: 'remove' })}
              />
            </View>
          ) : null}
        </FamilyActionSheet>
      ) : null}
      {actionError ? (
        <AppText accessibilityRole="alert" style={styles.error}>
          {actionError}
        </AppText>
      ) : null}
    </FamilyManagementPage>
  );
}

function ListLoading({ label }: { label: string }) {
  return (
    <View style={styles.loading} accessibilityLiveRegion="polite">
      <ActivityIndicator color={homeColors.secondaryText} />
      <AppText style={styles.role}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  identity: { gap: 4, paddingHorizontal: 4 },
  familyIdentity: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  familyName: {
    fontSize: 24,
    lineHeight: 31,
    fontWeight: '600',
    color: homeColors.text,
    flexShrink: 1,
    maxWidth: '100%',
  },
  identityDetail: {
    fontSize: 14,
    lineHeight: 20,
    color: homeColors.secondaryText,
  },
  section: { gap: 7 },
  sectionTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: homeColors.secondaryText,
    marginLeft: 16,
  },
  memberHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 4,
    paddingHorizontal: 16,
  },
  memberHeading: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: homeColors.secondaryText,
  },
  capacity: { fontSize: 12, lineHeight: 18, color: homeColors.secondaryText },
  card: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  memberRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  memberCopy: { flex: 1, minWidth: 0, gap: 2 },
  memberName: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
    color: homeColors.text,
  },
  role: {
    fontSize: 14,
    lineHeight: 20,
    color: homeColors.secondaryText,
    flexShrink: 1,
  },
  memberActionButton: { backgroundColor: 'transparent', marginRight: -8 },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeColors.border,
  },
  cardNote: {
    paddingVertical: 14,
    fontSize: 14,
    lineHeight: 21,
    color: homeColors.secondaryText,
  },
  dangerZone: { gap: 7, marginTop: 4 },
  confirmation: { gap: 12, paddingVertical: 14 },
  confirmationActions: { gap: 4 },
  cancel: { backgroundColor: homeColors.controlSurface },
  error: {
    paddingVertical: 14,
    fontSize: 14,
    lineHeight: 20,
    color: homeColors.danger,
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 18,
  },
});

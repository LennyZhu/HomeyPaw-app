import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { useFeedback } from '@/components/feedback-provider';
import { Avatar } from '@/components/avatar';
import { SettingsRow } from '@/components/settings-row';
import { useAuth } from '@/features/auth/auth-context';
import { useBackendCapability } from '@/features/family/backend-capability';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { usePet } from '@/features/pets/pet-queries';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';

import { FamilyManagementPage, FamilyNotice } from './family-management-layout';

import {
  useActivePetInvite,
  useCreatePetInvite,
  usePetMembers,
  useRemovePetMember,
  useRevokePetInvite,
} from './family-queries';
import {
  isFamilyInvitePermissionError,
  isFamilyMemberLimitError,
  isFreeFamilyMemberLimitError,
} from './family-member-limit';
import { useFamilyMemberCapacity } from './use-family-member-capacity';

export default function PetMembersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { i18n, t } = useTranslation();
  const router = useRouter();
  const { showFeedback } = useFeedback();
  const { user } = useAuth();
  const capabilityQuery = useBackendCapability();
  const petQuery = usePet(id);
  const membersQuery = usePetMembers(id);
  const members = membersQuery.data ?? [];
  const capacityQuery = useFamilyMemberCapacity(
    petQuery.data?.family_id ?? null,
  );
  const capacity = capacityQuery.capacity;
  const capacityCount = capacity?.count;
  const activeMemberCount = capacity?.count ?? members.length;
  const memberLimit = capacity?.limit ?? '—';
  const isOwner = members.some(
    (member) => member.userId === user?.id && member.role === 'owner',
  );
  const activeInviteQuery = useActivePetInvite(id, isOwner);
  const createInvite = useCreatePetInvite(id);
  const revokeInvite = useRevokePetInvite(id);
  const removeMember = useRemovePetMember(id);
  const [openedAt] = useState(() => Date.now());
  const [createdInvite, setCreatedInvite] = useState<{
    id: string;
    code: string;
  } | null>(null);
  const visibleCode =
    createdInvite?.id === activeInviteQuery.data?.id
      ? (createdInvite?.code ?? null)
      : null;
  const [actionError, setActionError] = useState<string | null>(null);

  const { refetch: refetchMembers } = membersQuery;
  const { refetch: refetchInvite } = activeInviteQuery;
  useFocusEffect(
    useCallback(() => {
      if (!id || !capabilityQuery.data) return;
      void refetchMembers();
      if (isOwner) void refetchInvite();
    }, [id, capabilityQuery.data, isOwner, refetchMembers, refetchInvite]),
  );
  useEffect(() => {
    if (!capacityQuery.dataUpdatedAt || capacityCount === undefined) return;
    if (capacityCount !== members.length) void refetchMembers();
    if (isOwner) void refetchInvite();
  }, [
    capacityQuery.dataUpdatedAt,
    capacityCount,
    members.length,
    isOwner,
    refetchMembers,
    refetchInvite,
  ]);

  const inviteState = (() => {
    const invite = activeInviteQuery.data;
    if (!invite) {
      return null;
    }

    if (
      new Date(invite.expires_at).getTime() <=
      (capacityQuery.serverNow ?? openedAt)
    ) {
      return 'expired' as const;
    }

    if (invite.used_count >= invite.max_uses) {
      return 'fullyUsed' as const;
    }

    return 'active' as const;
  })();

  const handleCreateInvite = async () => {
    if (!isOwner || !capacityQuery.canCreate) return;
    const perform = async () => {
      setActionError(null);
      try {
        const invite = await createInvite.mutateAsync();
        setCreatedInvite({ id: invite.id, code: invite.code });
      } catch (error) {
        setActionError(
          isFreeFamilyMemberLimitError(error)
            ? t('family.invite.freeLimit')
            : isFamilyMemberLimitError(error)
              ? t('family.invite.memberLimit', { maximum: 10 })
              : isFamilyInvitePermissionError(error)
                ? t('family.errors.invitePermission')
                : t('family.errors.createInvite'),
        );
        void capacityQuery.refetch();
      }
    };
    if (capacity && capacity.legacyRemaining > 0) {
      if (Platform.OS === 'web') {
        if (globalThis.confirm(t('family.invite.replaceLegacyBody')))
          await perform();
      } else {
        Alert.alert(
          t('family.invite.replaceLegacyTitle'),
          t('family.invite.replaceLegacyBody'),
          [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('common.continue'), onPress: () => void perform() },
          ],
        );
      }
      return;
    }
    await perform();
  };

  const handleRevokeInvite = async () => {
    const perform = async () => {
      setActionError(null);
      try {
        await revokeInvite.mutateAsync();
        setCreatedInvite(null);
      } catch (error) {
        setActionError(
          isFamilyInvitePermissionError(error)
            ? t('family.errors.invitePermission')
            : t('family.errors.revokeInvite'),
        );
      }
    };

    if (Platform.OS === 'web') {
      if (globalThis.confirm(t('family.invite.revokeConfirm'))) {
        await perform();
      }
      return;
    }

    Alert.alert(
      t('family.invite.revokeTitle'),
      t('family.invite.revokeConfirm'),
      [
        { style: 'cancel', text: t('common.cancel') },
        {
          onPress: () => void perform(),
          style: 'destructive',
          text: t('family.invite.revoke'),
        },
      ],
    );
  };

  const handleRemoveMember = (memberUserId: string, displayName: string) => {
    const perform = async () => {
      setActionError(null);
      try {
        await removeMember.mutateAsync(memberUserId);
      } catch {
        setActionError(t('family.errors.removeMember'));
      }
    };

    if (Platform.OS === 'web') {
      if (
        globalThis.confirm(
          t('family.members.removeConfirm', { name: displayName }),
        )
      ) {
        void perform();
      }
      return;
    }

    Alert.alert(
      t('family.members.removeTitle', { name: displayName }),
      t('family.members.removeConfirm', { name: displayName }),
      [
        { style: 'cancel', text: t('common.cancel') },
        {
          onPress: () => void perform(),
          style: 'destructive',
          text: t('family.members.remove'),
        },
      ],
    );
  };

  const navigation = {
    pageTitle: t('family.members.title'),
    onBack: () => router.replace(`/pets/${id}`),
  };
  if (capabilityQuery.isError || petQuery.isError || membersQuery.isError) {
    return (
      <FamilyNotice
        {...navigation}
        icon="cloud-offline-outline"
        body={t('family.errors.loadMembers')}
        primary={{ label: t('common.back'), onPress: navigation.onBack }}
      />
    );
  }
  if (
    capabilityQuery.isPending ||
    petQuery.isPending ||
    membersQuery.isPending
  ) {
    return <FamilyNotice {...navigation} body={t('family.members.loading')} />;
  }
  if (!petQuery.data) {
    return (
      <FamilyNotice
        {...navigation}
        icon="lock-closed-outline"
        body={t('family.errors.loadMembers')}
        primary={{ label: t('common.back'), onPress: navigation.onBack }}
      />
    );
  }

  const pet = petQuery.data;
  const invite = activeInviteQuery.data;
  const formattedExpiration = invite
    ? new Intl.DateTimeFormat(i18n.language, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(invite.expires_at))
    : null;

  return (
    <FamilyManagementPage {...navigation}>
      <View style={styles.section}>
        <AppText style={styles.sectionTitle}>
          {t('family.members.subtitle', {
            count: activeMemberCount,
            maximum: memberLimit,
            name: pet.name,
          })}
        </AppText>
        <View style={styles.memberList}>
          {members.map((member, index) => (
            <View
              key={member.userId}
              style={[styles.memberRow, index > 0 && styles.divider]}
            >
              <Avatar
                accessibilityLabel={t('family.members.avatar', {
                  name: member.displayName,
                })}
                name={member.displayName}
                size={44}
                fallbackColors={journalAvatarColors}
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
                <AppText style={styles.secondary}>
                  {t(`family.roles.${member.role}`)}
                </AppText>
              </View>
              {isOwner &&
              member.userId !== user?.id &&
              (member.role === 'member' || member.role === 'viewer') ? (
                <RemoveAction
                  name={member.displayName}
                  disabled={removeMember.isPending}
                  label={t('family.members.remove')}
                  onPress={() =>
                    handleRemoveMember(member.userId, member.displayName)
                  }
                />
              ) : null}
            </View>
          ))}
        </View>
      </View>
      {isOwner ? (
        <View style={styles.section}>
          <AppText accessibilityRole="header" style={styles.sectionTitle}>
            {t('family.invite.title', { name: pet.name })}
          </AppText>
          <View style={styles.inviteCard}>
            <AppText style={styles.secondary}>
              {t('family.invite.fixedRules', { maximum: memberLimit })}
            </AppText>
            {activeInviteQuery.isPending ? (
              <View style={styles.loading}>
                <ActivityIndicator color={homeColors.secondaryText} />
                <AppText style={styles.secondary}>
                  {t('family.invite.loading')}
                </AppText>
              </View>
            ) : null}
            {invite ? (
              <View style={styles.inviteDetails}>
                {visibleCode ? (
                  <View style={styles.codeBlock}>
                    <AppText style={styles.secondary}>
                      {t('family.invite.codeLabel')}
                    </AppText>
                    <AppText
                      selectable
                      style={styles.code}
                      variant="largeTitle"
                    >
                      {visibleCode}
                    </AppText>
                  </View>
                ) : (
                  <AppText style={styles.secondary}>
                    {t('family.invite.codeHidden')}
                  </AppText>
                )}

                <AppText style={styles.note}>
                  {inviteState === 'active'
                    ? t('family.invite.activeDetails', {
                        expiresAt: formattedExpiration,
                        maxUses: invite.max_uses,
                        usedCount: invite.used_count,
                      })
                    : t(`family.invite.${inviteState}`)}
                </AppText>

                {visibleCode ? (
                  <View style={styles.buttonRow}>
                    <AppButton
                      icon={
                        <Ionicons
                          name="copy-outline"
                          size={18}
                          color={homeColors.controlText}
                        />
                      }
                      label={t('family.invite.copy')}
                      onPress={() => {
                        void Clipboard.setStringAsync(visibleCode).then(() => {
                          showFeedback(t('family.invite.copiedBody'));
                        });
                      }}
                      style={styles.rowButton}
                      variant="secondary"
                    />
                    <AppButton
                      icon={
                        <Ionicons
                          name="share-outline"
                          size={18}
                          color={homeColors.controlText}
                        />
                      }
                      label={t('family.invite.share')}
                      onPress={() => {
                        void Share.share({
                          message: t('family.invite.shareMessage', {
                            code: visibleCode,
                            name: pet.name,
                          }),
                        });
                      }}
                      style={styles.rowButton}
                      variant="secondary"
                    />
                  </View>
                ) : null}

                <View style={styles.divider}>
                  <SettingsRow
                    neutral
                    icon="refresh-outline"
                    disabled={!capacityQuery.canCreate || !isOwner}
                    label={t('family.invite.regenerate')}
                    busy={createInvite.isPending}
                    onPress={() => void handleCreateInvite()}
                  />
                  <SettingsRow
                    neutral
                    danger
                    last
                    icon="close-circle-outline"
                    label={t('family.invite.revoke')}
                    busy={revokeInvite.isPending}
                    onPress={() => void handleRevokeInvite()}
                  />
                </View>
              </View>
            ) : (
              <AppButton
                disabled={!capacityQuery.canCreate || !isOwner}
                style={styles.primary}
                label={t('family.invite.create')}
                loading={createInvite.isPending}
                onPress={() => void handleCreateInvite()}
              />
            )}
          </View>

          {capacity?.reserved ? (
            <AppText style={styles.note}>
              {t('family.invite.reserved', { count: capacity.reserved })}
            </AppText>
          ) : null}
          {capacity && capacity.legacyRemaining > 0 ? (
            <AppText style={styles.note}>
              {t('family.invite.legacy', { count: capacity.legacyRemaining })}
            </AppText>
          ) : null}
          {capacity?.full ? (
            <View style={styles.inviteCard}>
              <AppText style={styles.secondary}>
                {capacity.plus
                  ? t('family.invite.memberLimit', { maximum: capacity.limit })
                  : t('family.invite.freeLimit')}
              </AppText>
              {!capacity.plus ? (
                <AppButton
                  style={styles.secondaryButton}
                  label={t('family.invite.upgrade')}
                  onPress={() => router.push('/family-plus')}
                  variant="secondary"
                />
              ) : null}
            </View>
          ) : null}
          {!capacity ? (
            <View style={styles.inviteCard}>
              <AppText style={styles.note}>
                {t('family.invite.capacityUnavailable')}
              </AppText>
              <AppButton
                label={t('familyPlus.retry')}
                onPress={() => void capacityQuery.refetch()}
                variant="secondary"
                style={styles.secondaryButton}
              />
            </View>
          ) : null}
        </View>
      ) : null}
      {actionError ? (
        <AppText accessibilityRole="alert" style={styles.error}>
          {actionError}
        </AppText>
      ) : null}
    </FamilyManagementPage>
  );
}

function RemoveAction({
  label,
  name,
  disabled,
  onPress,
}: {
  label: string;
  name: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label + ' ' + name}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.remove,
        (disabled || pressed) && styles.dim,
      ]}
    >
      <AppText style={styles.error}>{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 7 },
  sectionTitle: {
    marginHorizontal: 16,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
    color: homeColors.secondaryText,
  },
  memberList: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  memberRow: {
    minHeight: 68,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 12,
  },
  divider: {
    borderTopColor: homeColors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  memberCopy: { flex: 1, minWidth: 0, gap: 2 },
  memberName: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
    color: homeColors.text,
  },
  secondary: {
    fontSize: 14,
    lineHeight: 20,
    color: homeColors.secondaryText,
    flexShrink: 1,
  },
  remove: {
    minWidth: 44,
    minHeight: 44,
    maxWidth: '38%',
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  dim: { opacity: 0.5 },
  error: { fontSize: 14, lineHeight: 20, color: homeColors.danger },
  inviteCard: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    padding: 16,
    gap: 14,
  },
  inviteDetails: { gap: 12 },
  loading: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  note: {
    fontSize: 13,
    lineHeight: 19,
    color: homeColors.secondaryText,
    marginHorizontal: 12,
  },
  codeBlock: {
    alignItems: 'center',
    backgroundColor: homeColors.background,
    borderRadius: 12,
    gap: 4,
    padding: 14,
  },
  code: {
    fontSize: 26,
    lineHeight: 34,
    fontWeight: '600',
    letterSpacing: 3,
    textAlign: 'center',
    color: homeColors.text,
  },
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  rowButton: {
    flexGrow: 1,
    flexBasis: 120,
    paddingHorizontal: 8,
    backgroundColor: homeColors.controlSurface,
  },
  primary: { backgroundColor: homeColors.controlText },
  secondaryButton: { backgroundColor: homeColors.controlSurface },
});

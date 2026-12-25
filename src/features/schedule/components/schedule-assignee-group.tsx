import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import type { PetMemberSummary } from '@/features/family/family-queries';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';
import { checkInAppearance } from '@/features/care/check-in-appearance';

import type {
  CareScheduleAssigneeGroup,
  CareScheduleShift,
} from '../care-schedule-model';
import type { CareScheduleItem } from '../care-schedule-types';
import { ScheduleShiftCard } from './schedule-shift-card';

type Props = {
  currentRole: PetMemberSummary['role'] | null;
  currentUserId: string | undefined;
  expanded: boolean;
  group: CareScheduleAssigneeGroup;
  isClaimingShiftId: string | null;
  isCompletingId: string | null;
  onClaim: (shift: CareScheduleShift) => void;
  onComplete: (item: CareScheduleItem) => void;
  onEdit: (shift: CareScheduleShift) => void;
  onToggle: () => void;
};

export function ScheduleAssigneeGroup({
  currentRole,
  currentUserId,
  expanded,
  group,
  isClaimingShiftId,
  isCompletingId,
  onClaim,
  onComplete,
  onEdit,
  onToggle,
}: Props) {
  const { t } = useTranslation();
  const isUnassigned = group.assigneeUserId === null;
  const name = isUnassigned
    ? t('schedule.unassigned')
    : (group.assigneeDisplayName ?? t('family.members.formerMember'));
  const statusSummary = [
    group.pendingCount > 0
      ? t('schedule.groupStatusCount', {
          count: group.pendingCount,
          status: t('schedule.pending'),
        })
      : null,
    group.completedCount > 0
      ? t('schedule.groupStatusCount', {
          count: group.completedCount,
          status: t('schedule.completed'),
        })
      : null,
    group.canceledCount > 0
      ? t('schedule.groupStatusCount', {
          count: group.canceledCount,
          status: t('schedule.canceled'),
        })
      : null,
  ]
    .filter((value): value is string => Boolean(value))
    .join(t('schedule.groupStatusSeparator'));

  return (
    <View style={styles.group}>
      <Pressable
        accessibilityLabel={`${name}, ${t('schedule.groupItemCount', {
          count: group.items.length,
        })}. ${statusSummary}`}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={onToggle}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        {isUnassigned ? (
          <View style={styles.unassignedAvatar}>
            <Ionicons
              color={checkInAppearance.feeding.ink}
              name="hand-left-outline"
              size={20}
            />
          </View>
        ) : (
          <Avatar
            accessibilityLabel={name}
            name={name}
            fallbackColors={journalAvatarColors}
            size={38}
            source={createStorageImageSource(
              profileAvatarBucket,
              group.assigneeAvatarPath ?? '',
              group.assigneeAvatarUrl,
            )}
          />
        )}
        <View style={styles.headerCopy}>
          <View style={styles.nameRow}>
            <AppText numberOfLines={2} style={styles.name} variant="headline">
              {name}
            </AppText>
            <AppText style={styles.detail} tone="secondary" variant="footnote">
              {t('schedule.groupItemCount', { count: group.items.length })}
            </AppText>
          </View>
          <AppText style={styles.detail} tone="secondary" variant="footnote">
            {statusSummary}
          </AppText>
        </View>
        <Ionicons
          color={homeColors.secondaryText}
          name={expanded ? 'chevron-down' : 'chevron-forward'}
          size={20}
        />
      </Pressable>

      {expanded ? (
        <View style={styles.shifts}>
          {group.shifts.map((shift, index) => (
            <View key={shift.shiftId} style={index > 0 && styles.shiftDivider}>
              <ScheduleShiftCard
                currentRole={currentRole}
                currentUserId={currentUserId}
                embedded
                isClaiming={isClaimingShiftId === shift.shiftId}
                isCompletingId={isCompletingId}
                onClaim={onClaim}
                onComplete={onComplete}
                onEdit={onEdit}
                shift={shift}
                showAssigneeHeader={false}
              />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    overflow: 'hidden',
  },
  header: {
    minHeight: 68,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  unassignedAvatar: {
    width: 38,
    height: 38,
    alignItems: 'center',
    backgroundColor: checkInAppearance.feeding.tint,
    borderRadius: 19,
    justifyContent: 'center',
  },
  headerCopy: { flex: 1, gap: 3 },
  nameRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 8,
    rowGap: 2,
  },
  name: {
    flexShrink: 1,
    fontSize: 16,
    lineHeight: 22,
    color: homeColors.text,
    fontWeight: '600',
  },
  detail: {
    color: homeColors.secondaryText,
    fontSize: 13,
    lineHeight: 18,
    maxWidth: '100%',
  },
  shifts: {
    borderTopColor: homeColors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginHorizontal: 14,
  },
  shiftDivider: {
    borderTopColor: homeColors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.65 },
});

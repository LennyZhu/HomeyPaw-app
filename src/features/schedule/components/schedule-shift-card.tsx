import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { IconButton } from '@/components/icon-button';
import type { PetMemberSummary } from '@/features/family/family-queries';
import { resolveHistoricalActorDisplayName } from '@/features/family/historical-actor';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';
import { checkInAppearance } from '@/features/care/check-in-appearance';

import { formatScheduleTime } from '../calendar-date';
import {
  canCompleteCareScheduleItem,
  canManageCareShift,
  isCareScheduleItemCompleted,
  isCareScheduleItemMutable,
  type CareScheduleShift,
} from '../care-schedule-model';
import type { CareScheduleItem } from '../care-schedule-types';

type Props = {
  currentRole: PetMemberSummary['role'] | null;
  currentUserId: string | undefined;
  embedded?: boolean;
  isClaiming?: boolean;
  isCompletingId?: string | null;
  onClaim: (shift: CareScheduleShift) => void;
  onComplete: (item: CareScheduleItem) => void;
  onEdit: (shift: CareScheduleShift) => void;
  shift: CareScheduleShift;
  showAssigneeHeader?: boolean;
};

export function ScheduleShiftCard({
  currentRole,
  currentUserId,
  embedded = false,
  isClaiming = false,
  isCompletingId = null,
  onClaim,
  onComplete,
  onEdit,
  shift,
  showAssigneeHeader = true,
}: Props) {
  const { i18n, t } = useTranslation();
  const isUnassigned = !shift.assigneeUserId;
  const assigneeName = isUnassigned
    ? t('schedule.unassigned')
    : (shift.assigneeDisplayName ?? t('family.members.formerMember'));
  const hasMutableItem = shift.items.some((item) =>
    isCareScheduleItemMutable(item),
  );
  const canManage =
    canManageCareShift(shift, currentRole, currentUserId) && hasMutableItem;
  const canClaim =
    isUnassigned &&
    shift.status === 'scheduled' &&
    hasMutableItem &&
    (currentRole === 'owner' || currentRole === 'member');

  return (
    <View style={[styles.card, embedded && styles.embeddedCard]}>
      {showAssigneeHeader ? (
        <View style={styles.header}>
          {isUnassigned ? (
            <View style={[styles.avatar, styles.unassignedAvatar]}>
              <Ionicons
                color={checkInAppearance.feeding.ink}
                name="hand-left-outline"
                size={20}
              />
            </View>
          ) : (
            <Avatar
              accessibilityLabel={assigneeName}
              name={assigneeName}
              fallbackColors={journalAvatarColors}
              size={44}
              source={createStorageImageSource(
                profileAvatarBucket,
                shift.assigneeAvatarPath ?? '',
                shift.assigneeAvatarUrl,
              )}
            />
          )}
          <View style={styles.headerCopy}>
            <AppText style={styles.assigneeName} variant="headline">
              {assigneeName}
            </AppText>
            <AppText tone="secondary" variant="footnote">
              {shift.status === 'canceled'
                ? t('schedule.canceled')
                : isUnassigned
                  ? t('schedule.claimable')
                  : shift.claimedAt
                    ? t('schedule.claimed')
                    : t('schedule.assigned')}
            </AppText>
          </View>
          {canManage ? (
            <IconButton
              accessibilityLabel={t('schedule.edit')}
              color={homeColors.secondaryText}
              icon="pencil-outline"
              onPress={() => onEdit(shift)}
              style={styles.editAction}
            />
          ) : null}
        </View>
      ) : null}

      {shift.note ? (
        <View style={styles.note}>
          <Ionicons
            color={homeColors.secondaryText}
            name="document-text-outline"
            size={16}
          />
          <AppText style={styles.noteCopy} tone="secondary" variant="footnote">
            {shift.note}
          </AppText>
        </View>
      ) : null}

      <View>
        {shift.items.map((item, index) => {
          const completed = isCareScheduleItemCompleted(item);
          const canceled =
            shift.status === 'canceled' ||
            item.shift_task_status === 'canceled';
          const canComplete =
            (currentRole === 'owner' || currentRole === 'member') &&
            canCompleteCareScheduleItem(item);
          const state = canceled
            ? 'canceled'
            : completed
              ? 'completed'
              : 'pending';

          const kind = item.task_care_type;
          const appearance =
            kind && kind !== 'health' ? checkInAppearance[kind] : null;
          const showEdit = !showAssigneeHeader && canManage && index === 0;
          const done = state === 'completed';
          const plannedTime = formatScheduleTime(
            item.source_scheduled_for,
            item.task_time_zone,
            i18n.language,
          );
          return (
            <View
              key={item.shift_task_id}
              style={[styles.itemRow, index > 0 && styles.itemDivider]}
            >
              <View
                style={[
                  styles.taskIcon,
                  {
                    backgroundColor:
                      appearance?.tint ?? homeColors.controlSurface,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  accessible={false}
                  size={22}
                  color={appearance?.ink ?? homeColors.controlSecondaryText}
                  name={
                    appearance?.icon ??
                    (kind === 'health'
                      ? 'heart-outline'
                      : 'calendar-clock-outline')
                  }
                />
              </View>
              <View style={styles.itemCopy}>
                <View style={styles.line}>
                  <AppText
                    style={[styles.taskTitle, canceled && styles.canceledText]}
                  >
                    {item.task_title}
                  </AppText>
                  <AppText style={styles.time}>{plannedTime}</AppText>
                </View>
                <View style={styles.detailRow}>
                  <View style={styles.statusCopy}>
                    <View style={styles.status}>
                      <Ionicons
                        accessible={false}
                        color={
                          done
                            ? checkInAppearance.walk.ink
                            : homeColors.secondaryText
                        }
                        name={
                          done
                            ? 'checkmark-circle'
                            : canceled
                              ? 'close-circle-outline'
                              : 'time-outline'
                        }
                        size={15}
                      />
                      <AppText style={[styles.secondary, done && styles.done]}>
                        {t(`schedule.status.${state}`)}
                      </AppText>
                    </View>
                    {completed ? (
                      <AppText style={styles.secondary}>
                        {canceled
                          ? t('schedule.status.completedOutsideSchedule', {
                              name: resolveHistoricalActorDisplayName({
                                actorId: item.completed_by,
                                displayName: item.completer_display_name,
                                t,
                              }),
                            })
                          : t('schedule.completedBy', {
                              name: resolveHistoricalActorDisplayName({
                                actorId: item.completed_by,
                                displayName: item.completer_display_name,
                                t,
                              }),
                            })}
                      </AppText>
                    ) : null}
                  </View>
                  {showEdit || canComplete ? (
                    <View style={styles.actions}>
                      {showEdit ? (
                        <IconButton
                          accessibilityLabel={t('schedule.edit')}
                          accessibilityValue={{ text: item.task_title }}
                          color={homeColors.secondaryText}
                          icon="pencil-outline"
                          size={18}
                          onPress={() => onEdit(shift)}
                          style={styles.editAction}
                        />
                      ) : null}
                      {canComplete ? (
                        <AppButton
                          label={t('schedule.complete')}
                          accessibilityLabel={`${t('schedule.complete')}, ${item.task_title}, ${plannedTime}`}
                          loading={isCompletingId === item.shift_task_id}
                          onPress={() => onComplete(item)}
                          style={styles.completeAction}
                          variant="secondary"
                        />
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </View>
            </View>
          );
        })}
      </View>

      {canClaim ? (
        <AppButton
          icon={
            <Ionicons
              color={homeColors.surface}
              name="hand-left-outline"
              size={20}
            />
          }
          style={styles.claim}
          label={t('schedule.claim')}
          loading={isClaiming}
          onPress={() => onClaim(shift)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: homeColors.surface, borderRadius: 18, padding: 14 },
  embeddedCard: { padding: 0, borderRadius: 0, backgroundColor: 'transparent' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  avatar: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  unassignedAvatar: { backgroundColor: checkInAppearance.feeding.tint },
  headerCopy: { flex: 1, gap: 2 },
  assigneeName: { flexShrink: 1, color: homeColors.text },
  editAction: { backgroundColor: 'transparent' },
  note: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    paddingTop: 12,
  },
  noteCopy: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: homeColors.secondaryText,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
  },
  itemDivider: {
    borderTopColor: homeColors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  taskIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 3,
  },
  itemCopy: { flex: 1, gap: 3 },
  line: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: 8,
    rowGap: 3,
  },
  taskTitle: {
    flexBasis: '50%',
    flexGrow: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: homeColors.text,
  },
  time: {
    fontVariant: ['tabular-nums'],
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
    color: homeColors.controlText,
    marginLeft: 'auto',
    maxWidth: '100%',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: 6,
    rowGap: 2,
  },
  statusCopy: { flexGrow: 1, flexBasis: 78, gap: 2, maxWidth: '100%' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  secondary: {
    fontSize: 13,
    lineHeight: 19,
    color: homeColors.secondaryText,
    flexShrink: 1,
  },
  done: { color: checkInAppearance.walk.ink },
  actions: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    maxWidth: '100%',
  },
  canceledText: { textDecorationLine: 'line-through' },
  completeAction: {
    minHeight: 44,
    minWidth: 70,
    maxWidth: '100%',
    paddingHorizontal: 14,
    backgroundColor: homeColors.controlSurface,
  },
  claim: { backgroundColor: homeColors.controlText, marginBottom: 14 },
});

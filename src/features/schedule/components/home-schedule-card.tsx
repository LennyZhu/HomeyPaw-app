import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { resolveHistoricalActorDisplayName } from '@/features/family/historical-actor';
import { useAuth } from '@/features/auth/auth-context';
import { checkInAppearance } from '@/features/care/check-in-appearance';
import { HomeAvatar } from '@/features/home/components/home-avatar';
import { HomeSectionHeader } from '@/features/home/components/home-section-header';
import { homeCardShadow, homeColors, homeLayout } from '@/theme/home-and-tabs';

import {
  formatCalendarDate,
  formatScheduleTime,
  getCalendarMonthRange,
} from '../calendar-date';
import {
  groupCareScheduleByAssignee,
  groupCareScheduleByShift,
  isCareScheduleItemCompleted,
  isScheduleAccessDenied,
  selectCurrentCareScheduleItems,
  truncateCareScheduleGroups,
} from '../care-schedule-model';
import {
  clearCareSchedulePetCache,
  useCareScheduleRange,
} from '../care-schedule-queries';
import { isScheduleBackendUnavailable } from '../care-schedule-api';
import { parseDateOnly } from '@/features/pets/pet-dates';
import { ScheduleMonthCalendar } from './schedule-month-calendar';

const homeItemLimit = 4;

type Props = {
  canAddSchedule: boolean;
  onAccessLoss: () => void;
  petId: string;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  today: string;
};

export function HomeScheduleCard({
  canAddSchedule,
  onAccessLoss,
  petId,
  selectedDate,
  setSelectedDate,
  today,
}: Props) {
  const { i18n, t } = useTranslation();
  const { width, fontScale } = useWindowDimensions();
  const wrapRows = width < 340 || fontScale > 1.2;
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const previousPetId = useRef(petId);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const range = useMemo(() => getCalendarMonthRange(today), [today]);
  const scheduleQuery = useCareScheduleRange({
    endLocalDate: range.end,
    petId,
    startLocalDate: range.start,
  });
  const refetchSchedule = scheduleQuery.refetch;
  const currentItems = useMemo(
    () => selectCurrentCareScheduleItems(scheduleQuery.data ?? []),
    [scheduleQuery.data],
  );
  const selectedShifts = useMemo(
    () =>
      groupCareScheduleByShift(
        currentItems.filter((item) => item.local_date === selectedDate),
      ),
    [currentItems, selectedDate],
  );
  const selectedGroups = useMemo(
    () => groupCareScheduleByAssignee(selectedShifts),
    [selectedShifts],
  );
  const homeSummary = useMemo(() => {
    return truncateCareScheduleGroups(selectedGroups, homeItemLimit);
  }, [selectedGroups]);

  useEffect(() => {
    const previous = previousPetId.current;
    if (previous !== petId) {
      void clearCareSchedulePetCache(queryClient, user?.id, previous);
      previousPetId.current = petId;
      setSelectedDate(today);
    }
  }, [petId, queryClient, setSelectedDate, today, user?.id]);

  useEffect(() => {
    if (scheduleQuery.error && isScheduleAccessDenied(scheduleQuery.error)) {
      void clearCareSchedulePetCache(queryClient, user?.id, petId);
      onAccessLoss();
    }
  }, [onAccessLoss, petId, queryClient, scheduleQuery.error, user?.id]);

  useFocusEffect(
    useCallback(() => {
      void refetchSchedule();
    }, [refetchSchedule]),
  );

  const openSchedule = (date = selectedDate) =>
    router.push(`/schedule?date=${encodeURIComponent(date)}` as Href);
  const openNewSchedule = () =>
    router.push(
      `/schedule/new?date=${encodeURIComponent(selectedDate)}` as Href,
    );

  const selectedDay = parseDateOnly(selectedDate);
  const dateLabel = formatCalendarDate(selectedDate, i18n.language);
  const shortDate = selectedDay
    ? new Intl.DateTimeFormat(i18n.language, {
        month: 'numeric',
        day: 'numeric',
      }).format(selectedDay)
    : dateLabel;
  const weekday = selectedDay
    ? new Intl.DateTimeFormat(i18n.language, { weekday: 'short' }).format(
        selectedDay,
      )
    : null;
  const canBrowse = canAddSchedule && !scheduleQuery.isError;
  const hasMultipleItems =
    !scheduleQuery.isPending &&
    !scheduleQuery.isError &&
    (homeSummary.visibleGroups.length > 1 ||
      (homeSummary.visibleGroups[0]?.items.length ?? 0) > 1);
  const summary = (
    <>
      {scheduleQuery.isPending ? (
        <View accessibilityLabel={t('schedule.loading')} style={styles.loading}>
          <View style={[styles.skeleton, styles.skeletonTitle]} />
          <View style={[styles.skeleton, styles.skeletonLine]} />
        </View>
      ) : scheduleQuery.isError ? (
        <View style={styles.messageState}>
          <AppText style={styles.errorText} variant="subheadline">
            {__DEV__ && isScheduleBackendUnavailable(scheduleQuery.error)
              ? t('schedule.errors.localBackendRequired')
              : t('schedule.errors.load')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => void scheduleQuery.refetch()}
            style={styles.inlineAction}
          >
            <AppText style={styles.actionText} variant="footnote">
              {t('common.retry')}
            </AppText>
          </Pressable>
        </View>
      ) : homeSummary.visibleGroups.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons
            accessible={false}
            color={homeColors.secondaryText}
            name="calendar-clear-outline"
            size={22}
          />
          <AppText style={styles.emptyText} variant="subheadline">
            {selectedDate === today
              ? t('home.scheduleTodayEmpty')
              : t('schedule.emptyDate')}
          </AppText>
        </View>
      ) : (
        <View style={styles.shiftList}>
          {homeSummary.visibleGroups.flatMap((group, groupIndex) => {
            const name = !group.assigneeUserId
              ? t('schedule.unassigned')
              : (group.assigneeDisplayName ?? t('family.members.formerMember'));
            const avatarSource = createStorageImageSource(
              profileAvatarBucket,
              group.assigneeAvatarPath ?? '',
              group.assigneeAvatarUrl,
            );
            return group.items.map((item, itemIndex) => {
              const completed = isCareScheduleItemCompleted(item);
              const canceled =
                item.shift_status === 'canceled' ||
                item.shift_task_status === 'canceled';
              const time = formatScheduleTime(
                item.source_scheduled_for,
                item.task_time_zone,
                i18n.language,
              );
              const status = t(
                `schedule.status.${canceled ? 'canceled' : completed ? 'completed' : 'pending'}`,
              );
              const completion = completed
                ? t('schedule.completedBy', {
                    name: resolveHistoricalActorDisplayName({
                      actorId: item.completed_by,
                      displayName: item.completer_display_name,
                      t,
                    }),
                  })
                : null;
              return (
                <View
                  key={item.shift_task_id}
                  accessible
                  accessibilityLabel={[
                    item.task_title,
                    time,
                    name,
                    status,
                    completion,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  style={[
                    styles.task,
                    (groupIndex > 0 || itemIndex > 0) && styles.taskDivider,
                  ]}
                >
                  <View style={[styles.taskLine, wrapRows && styles.wrapLine]}>
                    <AppText
                      ellipsizeMode="tail"
                      numberOfLines={wrapRows ? undefined : 1}
                      style={[styles.taskTitle, canceled && styles.canceled]}
                      variant="subheadline"
                    >
                      {item.task_title}
                    </AppText>
                    <AppText
                      style={[styles.time, wrapRows && styles.wrapTrailing]}
                      variant="subheadline"
                    >
                      {time}
                    </AppText>
                  </View>
                  <View style={[styles.taskLine, wrapRows && styles.wrapLine]}>
                    <View style={styles.assignee}>
                      {!group.assigneeUserId ? (
                        <View style={styles.unassignedAvatar}>
                          <Ionicons
                            accessible={false}
                            color={checkInAppearance.feeding.ink}
                            name="hand-left-outline"
                            size={12}
                          />
                        </View>
                      ) : (
                        <HomeAvatar
                          compact
                          name={name}
                          size={22}
                          source={avatarSource}
                        />
                      )}
                      <AppText
                        ellipsizeMode="tail"
                        numberOfLines={wrapRows ? undefined : 1}
                        style={styles.assigneeName}
                        variant="caption"
                      >
                        {completion ? `${name} · ${completion}` : name}
                      </AppText>
                    </View>
                    <View
                      style={[styles.state, wrapRows && styles.wrapTrailing]}
                    >
                      <Ionicons
                        accessible={false}
                        color={
                          completed && !canceled
                            ? checkInAppearance.walk.ink
                            : homeColors.secondaryText
                        }
                        name={
                          canceled
                            ? 'close-circle-outline'
                            : completed
                              ? 'checkmark-circle'
                              : 'time-outline'
                        }
                        size={15}
                      />
                      <AppText
                        style={
                          completed && !canceled
                            ? styles.completedState
                            : styles.pendingState
                        }
                        variant="caption"
                      >
                        {status}
                      </AppText>
                    </View>
                  </View>
                </View>
              );
            });
          })}
        </View>
      )}

      {homeSummary.hiddenCount > 0 ? (
        <View style={styles.overflowAction}>
          <AppText style={styles.overflowCopy} tone="secondary">
            {t('schedule.overflowCount', {
              count: homeSummary.hiddenCount,
            })}
          </AppText>
        </View>
      ) : null}
    </>
  );

  return (
    <View style={styles.section}>
      <HomeSectionHeader
        action={canBrowse ? t('common.seeAll') : undefined}
        icon="calendar-outline"
        onAction={canBrowse ? () => openSchedule() : undefined}
        title={t('schedule.title')}
      />
      <View
        style={[styles.summaryRow, hasMultipleItems && styles.multiTaskSummary]}
      >
        <Pressable
          accessibilityLabel={t('home.scheduleCalendar', { date: dateLabel })}
          accessibilityRole="button"
          accessibilityState={{ expanded: calendarOpen }}
          onPress={() => setCalendarOpen((open) => !open)}
          style={({ pressed }) => [styles.dateChip, pressed && styles.pressed]}
        >
          <AppText style={styles.dateLabel} variant="headline">
            {shortDate}
          </AppText>
          <View style={styles.dateDetail}>
            {weekday ? (
              <AppText style={styles.dateWeekday} variant="footnote">
                {weekday}
              </AppText>
            ) : null}
            <Ionicons
              accessible={false}
              color={homeColors.controlSecondaryText}
              name={calendarOpen ? 'chevron-up' : 'chevron-down'}
              size={12}
            />
          </View>
        </Pressable>
        <View style={styles.summaryDivider} />
        <View style={styles.summary}>{summary}</View>
      </View>
      {calendarOpen ? (
        <View style={styles.calendar}>
          <ScheduleMonthCalendar
            items={currentItems}
            month={range.start}
            onSelectDate={setSelectedDate}
            selectedDate={selectedDate}
            today={today}
          />
          {canAddSchedule ? (
            <Pressable
              accessibilityRole="button"
              onPress={openNewSchedule}
              style={styles.inlineAction}
            >
              <AppText style={styles.actionText} variant="footnote">
                {t('schedule.add')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    backgroundColor: homeColors.surface,
    borderRadius: homeLayout.cardRadius,
    borderCurve: 'continuous',
    paddingHorizontal: homeLayout.cardPadding,
    paddingTop: 6,
    paddingBottom: 12,
    gap: 6,
    ...homeCardShadow,
  },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  multiTaskSummary: { alignItems: 'flex-start' },
  dateChip: {
    minWidth: 76,
    maxWidth: '38%',
    minHeight: 50,
    paddingHorizontal: 9,
    paddingVertical: 4,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 14,
    backgroundColor: homeColors.controlSurface,
  },
  dateLabel: {
    color: homeColors.controlText,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  dateDetail: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 3,
  },
  dateWeekday: { color: homeColors.controlSecondaryText, fontWeight: '600' },
  summary: { flex: 1, gap: 8 },
  summaryDivider: {
    backgroundColor: homeColors.border,
    width: StyleSheet.hairlineWidth,
    height: 32,
  },
  calendar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: homeColors.border,
    gap: 8,
    paddingTop: 8,
    marginTop: 4,
  },
  inlineAction: {
    minHeight: 44,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 22,
    backgroundColor: homeColors.sageSoft,
  },
  actionText: { color: homeColors.sageInk, fontWeight: '600' },
  errorText: { color: homeColors.danger },
  loading: { gap: 5, paddingVertical: 8 },
  skeleton: { backgroundColor: homeColors.neutral, borderRadius: 6 },
  skeletonTitle: { height: 10, width: '48%' },
  skeletonLine: { height: 14, width: '85%' },
  messageState: { alignItems: 'flex-start', gap: 6 },
  emptyState: {
    minHeight: 44,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  emptyText: { color: homeColors.secondaryText, flexShrink: 1 },
  shiftList: { gap: 8 },
  task: { gap: 6 },
  taskDivider: {
    borderTopColor: homeColors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
  },
  taskLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wrapLine: { flexWrap: 'wrap' },
  taskTitle: {
    flexShrink: 1,
    color: homeColors.text,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 19,
  },
  time: {
    marginStart: 'auto',
    maxWidth: '60%',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
    fontSize: 14,
    fontWeight: '500',
    color: homeColors.controlText,
    lineHeight: 18,
  },
  assignee: {
    flexShrink: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  unassignedAvatar: {
    width: 22,
    height: 22,
    alignItems: 'center',
    backgroundColor: checkInAppearance.feeding.tint,
    borderRadius: 11,
    justifyContent: 'center',
  },
  assigneeName: {
    flexShrink: 1,
    color: homeColors.secondaryText,
    fontWeight: '400',
  },
  canceled: { textDecorationLine: 'line-through' },
  state: {
    marginStart: 'auto',
    maxWidth: '60%',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  wrapTrailing: { maxWidth: '100%' },
  completedState: { color: checkInAppearance.walk.ink, flexShrink: 1 },
  pendingState: { color: homeColors.secondaryText, flexShrink: 1 },
  overflowAction: {
    borderTopColor: homeColors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 5,
  },
  overflowCopy: { color: homeColors.secondaryText },
  pressed: { opacity: 0.66 },
});

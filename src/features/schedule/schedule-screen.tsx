import { useCareCheck } from '@/features/care/recent-care';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Crypto from 'expo-crypto';
import { useQueryClient } from '@tanstack/react-query';
import {
  type Href,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';
import { useFeedback } from '@/components/feedback-provider';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { useAuth } from '@/features/auth/auth-context';
import { getLocalDateOnly } from '@/features/care/care-date';
import { usePetMembers } from '@/features/family/family-queries';
import { PetAvatar } from '@/features/pets/components/pet-avatar';
import { PetSwitcherModal } from '@/features/pets/components/pet-switcher-modal';
import { NoPetState } from '@/features/pets/components/no-pet-state';
import { useCurrentPet } from '@/features/pets/use-current-pet';
import { TaskCompletionModal } from '@/features/reminders/components/task-completion-modal';
import { runManualRefresh } from '@/lib/manual-refresh';

import {
  formatCalendarDate,
  formatScheduleDayHeading,
  getSixWeekCalendarRange,
  parseCalendarDate,
  shiftCalendarDateByMonth,
  shiftCalendarMonth,
  startOfCalendarMonth,
} from './calendar-date';
import {
  getScheduleRole,
  groupCareScheduleByAssignee,
  groupCareScheduleByShift,
  selectCurrentCareScheduleItems,
  isCareShiftAlreadyClaimed,
  isScheduleAccessDenied,
  shouldExpandScheduleGroup,
  type CareScheduleAssigneeGroup,
  type CareScheduleShift,
} from './care-schedule-model';
import { isScheduleBackendUnavailable } from './care-schedule-api';
import {
  clearCareSchedulePetCache,
  invalidateCareSchedule,
  useCareScheduleRange,
  useClaimCareShift,
  useCompleteCareShiftTask,
} from './care-schedule-queries';
import { needsCareTimeConfirmation } from './care-completion-time';
import type { CareScheduleItem } from './care-schedule-types';
import { ScheduleAssigneeGroup } from './components/schedule-assignee-group';
import { ScheduleMonthCalendar } from './components/schedule-month-calendar';

function validInitialDate(value: string | string[] | undefined) {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate && parseCalendarDate(candidate)
    ? candidate
    : getLocalDateOnly();
}

export default function ScheduleScreen() {
  const { date } = useLocalSearchParams<{ date?: string | string[] }>();
  const { i18n, t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showFeedback } = useFeedback();
  const { user } = useAuth();
  const petsState = useCurrentPet();
  const pet = petsState.currentPet;
  const petId = pet?.id ?? null;
  const [selectedDate, setSelectedDate] = useState(() =>
    validInitialDate(date),
  );
  const [month, setMonth] = useState(() => startOfCalendarMonth(selectedDate));
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const completionInFlight = useRef(false);
  const [completionTarget, setCompletionTarget] =
    useState<CareScheduleItem | null>(null);
  const [groupExpansion, setGroupExpansion] = useState<Record<string, boolean>>(
    {},
  );
  const range = useMemo(() => getSixWeekCalendarRange(month), [month]);
  const scheduleQuery = useCareScheduleRange({
    endLocalDate: range.end,
    petId,
    startLocalDate: range.start,
  });
  const membersQuery = usePetMembers(petId);
  const refetchMembers = membersQuery.refetch;
  const refetchPets = petsState.refetch;
  const hasScheduleData = scheduleQuery.data !== undefined;
  const isInitialScheduleLoading =
    Boolean(pet) && !hasScheduleData && scheduleQuery.isPending;
  const isBackgroundScheduleFetching =
    Boolean(pet) &&
    hasScheduleData &&
    scheduleQuery.isFetching &&
    !isManualRefreshing;
  const claimShift = useClaimCareShift(petId ?? '');
  const check = useCareCheck(petId);
  const completeTask = useCompleteCareShiftTask(petId ?? '');
  const role = getScheduleRole(membersQuery.data ?? [], user?.id);
  const canAdd = role === 'owner' || role === 'member';
  // The range query keeps previous data during navigation, including pet switches.
  const currentItems = useMemo(
    () =>
      selectCurrentCareScheduleItems(scheduleQuery.data ?? []).filter(
        (item) => item.pet_id === petId,
      ),
    [petId, scheduleQuery.data],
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

  const today = getLocalDateOnly();
  const dayHeading = formatScheduleDayHeading(
    selectedDate,
    today,
    i18n.language,
    {
      today: t('journal.today'),
      yesterday: t('journal.yesterday'),
    },
  );
  const taskCount = selectedGroups.reduce(
    (total, group) => total + group.items.length,
    0,
  );

  const expansionKey = useCallback(
    (group: CareScheduleAssigneeGroup) =>
      `${petId ?? 'no-pet'}:${selectedDate}:${group.key}`,
    [petId, selectedDate],
  );
  const isGroupExpanded = useCallback(
    (group: CareScheduleAssigneeGroup) =>
      groupExpansion[expansionKey(group)] ?? shouldExpandScheduleGroup(group),
    [expansionKey, groupExpansion],
  );
  const toggleGroup = useCallback(
    (group: CareScheduleAssigneeGroup) => {
      const key = expansionKey(group);
      setGroupExpansion((current) => ({
        ...current,
        [key]: !(current[key] ?? shouldExpandScheduleGroup(group)),
      }));
    },
    [expansionKey],
  );

  const handleAccessLoss = useCallback(async () => {
    if (petId) {
      await clearCareSchedulePetCache(queryClient, user?.id, petId);
    }
    await refetchPets();
    showFeedback(t('schedule.errors.accessLost'), 'error');
    router.replace('/');
  }, [petId, queryClient, refetchPets, router, showFeedback, t, user?.id]);

  const refresh = useCallback(async () => {
    await Promise.all([
      petId
        ? invalidateCareSchedule(queryClient, user?.id, petId)
        : Promise.resolve(),
      refetchMembers(),
      refetchPets(),
    ]);
  }, [petId, queryClient, refetchMembers, refetchPets, user?.id]);

  const manualRefresh = useCallback(
    () => runManualRefresh(setIsManualRefreshing, refresh),
    [refresh],
  );

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  useEffect(() => {
    if (scheduleQuery.error && isScheduleAccessDenied(scheduleQuery.error)) {
      void handleAccessLoss();
    }
  }, [handleAccessLoss, scheduleQuery.error]);

  const moveMonth = (amount: number) => {
    setMonth((current) => shiftCalendarMonth(current, amount));
    setSelectedDate((current) => shiftCalendarDateByMonth(current, amount));
  };

  const claim = async (shift: CareScheduleShift) => {
    try {
      await claimShift.mutateAsync(shift.shiftId);
      showFeedback(t('schedule.feedback.claimed'));
    } catch (error) {
      if (isCareShiftAlreadyClaimed(error)) {
        await scheduleQuery.refetch();
        showFeedback(t('schedule.errors.alreadyClaimed'), 'info');
      } else if (isScheduleAccessDenied(error)) {
        await handleAccessLoss();
      } else {
        showFeedback(t('schedule.errors.claim'), 'error');
      }
    }
  };

  const complete = async (
    input: {
      durationMinutes: number | null;
      note: string | null;
      occurredAt?: string | null;
    },
    target = completionTarget,
  ) => {
    if (!target || completionInFlight.current) return;
    completionInFlight.current = true;
    try {
      if (
        !(await check.confirm({
          petId: target.pet_id,
          type:
            target.task_category === 'birthday' ? null : target.task_care_type,
          occurredAt: input.occurredAt,
          source: 'schedule',
        }))
      )
        return;
      const result = await completeTask.mutateAsync({
        careLogId: Crypto.randomUUID(),
        occurredAt: input.occurredAt ?? null,
        completionDurationMinutes: input.durationMinutes,
        completionId: Crypto.randomUUID(),
        completionNote: input.note,
        shiftTaskId: target.shift_task_id,
      });
      setCompletionTarget(null);
      showFeedback(
        t(
          result?.completion_status === 'already_completed'
            ? 'care.smart.already'
            : 'schedule.feedback.completed',
        ),
      );
    } catch (error) {
      if (isScheduleAccessDenied(error)) {
        await handleAccessLoss();
      } else {
        if (completionTarget) return t('schedule.errors.complete');
        showFeedback(t('schedule.errors.complete'), 'error');
      }
    } finally {
      completionInFlight.current = false;
    }
  };

  const requestCompletion = (item: CareScheduleItem) => {
    if (completionInFlight.current) return;
    const now = new Date();
    if (needsCareTimeConfirmation(item.source_scheduled_for, now)) {
      setCompletionTarget(item);
    } else {
      void complete(
        { durationMinutes: null, note: null, occurredAt: null },
        item,
      );
    }
  };

  const header = (
    <View style={styles.headerContent}>
      {pet ? (
        <>
          <Pressable
            accessibilityLabel={`${pet.name}, ${t('home.changePet')}`}
            accessibilityRole="button"
            onPress={() => setIsSwitcherOpen(true)}
            style={({ pressed }) => [
              styles.petSelector,
              pressed && styles.pressed,
            ]}
          >
            <PetAvatar
              accessibilityLabel={pet.name}
              avatarPath={pet.avatar_path}
              name={pet.name}
              fallbackColors={journalAvatarColors}
              size={46}
            />
            <AppText style={styles.petName}>{pet.name}</AppText>
            <Ionicons
              accessible={false}
              color={homeColors.controlText}
              name="chevron-down"
              size={17}
            />
          </Pressable>
          <View style={styles.calendarCard}>
            <ScheduleMonthCalendar
              isUpdating={isBackgroundScheduleFetching}
              items={currentItems}
              month={month}
              onNextMonth={() => moveMonth(1)}
              onPreviousMonth={() => moveMonth(-1)}
              onSelectDate={setSelectedDate}
              selectedDate={selectedDate}
              today={today}
            />
          </View>
          <View style={styles.dayHeading}>
            <View style={styles.dayHeadingCopy}>
              <AppText
                accessibilityRole="header"
                accessibilityValue={{
                  text: formatCalendarDate(selectedDate, i18n.language),
                }}
                style={styles.date}
              >
                {dayHeading}
              </AppText>
              {hasScheduleData &&
              !scheduleQuery.isError &&
              !scheduleQuery.isPlaceholderData ? (
                <AppText style={styles.meta}>
                  {taskCount
                    ? t('schedule.dayItemCount', { count: taskCount })
                    : t('schedule.emptyDate')}
                </AppText>
              ) : null}
            </View>
            {canAdd ? (
              <AppButton
                label={t('schedule.add')}
                onPress={() =>
                  router.push(
                    `/schedule/new?date=${encodeURIComponent(selectedDate)}` as Href,
                  )
                }
                style={styles.addButton}
              />
            ) : null}
          </View>
        </>
      ) : null}

      {scheduleQuery.isError && !isScheduleAccessDenied(scheduleQuery.error) ? (
        <View style={styles.errorState}>
          <AppText tone="error">
            {__DEV__ && isScheduleBackendUnavailable(scheduleQuery.error)
              ? t('schedule.errors.localBackendRequired')
              : t('schedule.errors.load')}
          </AppText>
          <AppButton
            label={t('common.retry')}
            onPress={() => void refresh()}
            style={styles.addButton}
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen
      modal
      style={styles.screen}
      contentWidth="schedule"
      contentContainerStyle={styles.screenContent}
    >
      <View style={styles.topBar}>
        <IconButton
          accessibilityLabel={t('common.back')}
          icon="chevron-back"
          color={homeColors.text}
          size={24}
          style={styles.back}
          onPress={() => router.back()}
        />
        <AppText accessibilityRole="header" style={styles.title}>
          {t('schedule.title')}
        </AppText>
      </View>
      {!pet && petsState.isSuccess ? (
        <NoPetState
          petsState={petsState}
          title={t('schedule.noPetTitle')}
          body={t('schedule.noPetBody')}
        />
      ) : !pet ? (
        <View style={styles.noPetWrap}>
          {petsState.isError ? (
            <>
              <AppText tone="error">{t('pets.errors.load')}</AppText>
              <AppButton
                style={styles.addButton}
                label={t('common.retry')}
                onPress={() => void refetchPets()}
              />
            </>
          ) : (
            <ActivityIndicator color={homeColors.controlText} />
          )}
        </View>
      ) : (
        <FlatList
          contentContainerStyle={styles.listContent}
          data={scheduleQuery.isError ? [] : selectedGroups}
          keyExtractor={(group) => group.key}
          ListEmptyComponent={
            isInitialScheduleLoading || scheduleQuery.isPlaceholderData ? (
              <ActivityIndicator
                accessibilityLabel={t('schedule.loading')}
                style={styles.loadingList}
                color={homeColors.controlText}
              />
            ) : null
          }
          ListHeaderComponent={header}
          refreshControl={
            <RefreshControl
              onRefresh={() => void manualRefresh()}
              refreshing={isManualRefreshing}
              tintColor={homeColors.controlText}
            />
          }
          renderItem={({ item }) => (
            <ScheduleAssigneeGroup
              currentRole={role}
              currentUserId={user?.id}
              expanded={isGroupExpanded(item)}
              group={item}
              isClaimingShiftId={
                claimShift.isPending ? (claimShift.variables ?? null) : null
              }
              isCompletingId={
                completeTask.isPending
                  ? completeTask.variables?.shiftTaskId
                  : null
              }
              onClaim={(shift) => void claim(shift)}
              onComplete={requestCompletion}
              onEdit={(shift) =>
                router.push(
                  `/schedule/${encodeURIComponent(shift.shiftId)}/edit?date=${encodeURIComponent(shift.localDate)}` as Href,
                )
              }
              onToggle={() => toggleGroup(item)}
            />
          )}
          showsVerticalScrollIndicator={false}
        />
      )}

      <PetSwitcherModal
        canAddPet={petsState.canAddPet}
        currentPetId={petId}
        onAddPet={() => {
          setIsSwitcherOpen(false);
          router.push('/pets/new');
        }}
        onClose={() => setIsSwitcherOpen(false)}
        onSelectPet={(nextPetId) => {
          petsState.setCurrentPetId(nextPetId);
          const switchDate = getLocalDateOnly();
          setMonth(startOfCalendarMonth(switchDate));
          setSelectedDate(switchDate);
          setIsSwitcherOpen(false);
        }}
        pets={petsState.pets}
        visible={isSwitcherOpen}
      />

      {completionTarget ? (
        <TaskCompletionModal
          petId={
            completionTarget.task_category === 'birthday'
              ? undefined
              : completionTarget.pet_id
          }
          careType={completionTarget.task_care_type}
          scheduledFor={completionTarget.source_scheduled_for}
          timeZone={completionTarget.task_time_zone}
          isCompleting={check.checking || completeTask.isPending}
          onClose={() => setCompletionTarget(null)}
          onComplete={complete}
          title={completionTarget.task_title}
          visible
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  screenContent: { flex: 1, paddingHorizontal: 0 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingLeft: 8,
    paddingRight: 52,
  },
  back: { backgroundColor: 'transparent' },
  title: {
    flexShrink: 1,
    width: '100%',
    textAlign: 'center',
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: homeColors.text,
  },
  listContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
  headerContent: { gap: 12, paddingTop: 8 },
  petSelector: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 10,
    maxWidth: '100%',
    paddingHorizontal: 2,
  },
  petName: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '600',
    flexShrink: 1,
    color: homeColors.text,
  },
  calendarCard: {
    borderRadius: 20,
    backgroundColor: homeColors.surface,
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 6,
  },
  dayHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 2,
  },
  dayHeadingCopy: {
    gap: 2,
    maxWidth: '100%',
    minHeight: 44,
    justifyContent: 'center',
  },
  date: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: homeColors.text,
  },
  meta: { fontSize: 13, lineHeight: 19, color: homeColors.secondaryText },
  addButton: {
    backgroundColor: homeColors.controlText,
    paddingHorizontal: 16,
    minHeight: 44,
    maxWidth: '100%',
  },
  loadingList: { paddingVertical: 30 },
  errorState: { alignItems: 'center', gap: 12 },
  noPetWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 20,
  },
  pressed: { opacity: 0.6 },
});

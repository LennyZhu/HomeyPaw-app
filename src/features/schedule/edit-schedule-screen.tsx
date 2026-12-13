import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import {
  type Href,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { useFeedback } from '@/components/feedback-provider';
import { useAuth } from '@/features/auth/auth-context';
import { usePetMembers } from '@/features/family/family-queries';
import { useCurrentPet } from '@/features/pets/use-current-pet';
import { useCareTaskOccurrences } from '@/features/reminders/care-task-queries';
import type { CareTaskOccurrence } from '@/features/reminders/care-task-types';
import { homeColors } from '@/theme/home-and-tabs';
import { checkInAppearance } from '@/features/care/check-in-appearance';
import {
  ScheduleDateRow,
  ScheduleEditor,
  ScheduleNote,
  EditorAction,
  EditorSection,
  EditorStatus,
  editorStyles,
} from './components/schedule-editor';

import {
  addCalendarDays,
  formatCalendarDate,
  formatScheduleTime,
  getLocalDateInTimeZone,
  getOccurrenceSearchWindow,
  parseCalendarDate,
} from './calendar-date';
import {
  canManageCareShift,
  getScheduleRole,
  groupCareScheduleByShift,
  isCareScheduleItemCompleted,
  isCareScheduleItemMutable,
  isScheduleAccessDenied,
} from './care-schedule-model';
import {
  clearCareSchedulePetCache,
  useAddCareShiftTasks,
  useCancelCareShift,
  useCancelCareShiftTask,
  useCareScheduleRange,
  useUpdateCareShift,
} from './care-schedule-queries';
import {
  CareTaskOccurrencePicker,
  TaskSummary,
} from './components/care-task-occurrence-picker';
import { occurrenceKey } from './schedule-reminder-return';
import { ScheduleAssigneeSelector } from './components/schedule-assignee-selector';

export default function EditScheduleScreen() {
  const params = useLocalSearchParams<{
    date?: string | string[];
    id?: string | string[];
  }>();
  const { i18n, t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showFeedback } = useFeedback();
  const { user } = useAuth();
  const petsState = useCurrentPet();
  const petId = petsState.currentPetId;
  const dateParam = Array.isArray(params.date) ? params.date[0] : params.date;
  const date = dateParam && parseCalendarDate(dateParam) ? dateParam : null;
  const shiftId = Array.isArray(params.id) ? params.id[0] : params.id;
  const rangeQuery = useCareScheduleRange({
    endLocalDate: date ? addCalendarDays(date, 1) : '1970-01-02',
    petId: date ? petId : null,
    startLocalDate: date ?? '1970-01-01',
  });
  const membersQuery = usePetMembers(petId);
  const role = getScheduleRole(membersQuery.data ?? [], user?.id);
  const shift = useMemo(
    () =>
      groupCareScheduleByShift(rangeQuery.data ?? []).find(
        (candidate) => candidate.shiftId === shiftId,
      ) ?? null,
    [rangeQuery.data, shiftId],
  );
  const [noteOverride, setNoteOverride] = useState<string | null>(null);
  const [assigneeOverride, setAssigneeOverride] = useState<
    string | null | undefined
  >(undefined);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const occurrenceWindow = useMemo(
    () => getOccurrenceSearchWindow(date ?? '1970-01-01'),
    [date],
  );
  const occurrencesQuery = useCareTaskOccurrences(
    date ? petId : null,
    occurrenceWindow.start,
    occurrenceWindow.end,
  );
  const refetchRange = rangeQuery.refetch;
  const refetchMembers = membersQuery.refetch;
  const refetchOccurrences = occurrencesQuery.refetch;
  const refetchPets = petsState.refetch;
  const updateShift = useUpdateCareShift(petId ?? '');
  const addTasks = useAddCareShiftTasks(petId ?? '');
  const cancelTask = useCancelCareShiftTask(petId ?? '');
  const cancelShift = useCancelCareShift(petId ?? '');
  const occurrences = useMemo(
    () =>
      (occurrencesQuery.data ?? []).filter(
        (occurrence) =>
          occurrence.is_active &&
          date &&
          getLocalDateInTimeZone(
            occurrence.scheduled_for,
            occurrence.time_zone,
          ) === date,
      ),
    [date, occurrencesQuery.data],
  );
  const assignedKeys = useMemo(
    () =>
      new Set(
        (rangeQuery.data ?? []).map(
          (item) => `${item.care_task_id}|${item.source_scheduled_for}`,
        ),
      ),
    [rangeQuery.data],
  );
  const selectedOccurrences = occurrences.filter((occurrence) =>
    selectedKeys.has(occurrenceKey(occurrence)),
  );
  const note = noteOverride ?? shift?.note ?? '';
  const assigneeUserId =
    assigneeOverride === undefined
      ? (shift?.assigneeUserId ?? null)
      : assigneeOverride;
  const canManage = Boolean(
    shift &&
    shift.items.some((item) => isCareScheduleItemMutable(item)) &&
    canManageCareShift(shift, role, user?.id),
  );

  const handleAccessLoss = useCallback(async () => {
    if (petId) {
      await clearCareSchedulePetCache(queryClient, user?.id, petId);
    }
    await refetchPets();
    showFeedback(t('schedule.errors.accessLost'), 'error');
    router.replace('/');
  }, [petId, queryClient, refetchPets, router, showFeedback, t, user?.id]);

  useEffect(() => {
    const error =
      rangeQuery.error ?? membersQuery.error ?? occurrencesQuery.error;
    if (error && isScheduleAccessDenied(error)) void handleAccessLoss();
  }, [
    handleAccessLoss,
    membersQuery.error,
    occurrencesQuery.error,
    rangeQuery.error,
  ]);

  useFocusEffect(
    useCallback(() => {
      void Promise.all([
        refetchRange(),
        refetchMembers(),
        refetchOccurrences(),
      ]);
    }, [refetchMembers, refetchOccurrences, refetchRange]),
  );

  const handleMutationError = async (error: unknown, fallback: string) => {
    if (isScheduleAccessDenied(error)) await handleAccessLoss();
    else showFeedback(fallback, 'error');
  };

  const saveDetails = async () => {
    if (!shift) return;
    try {
      await updateShift.mutateAsync({
        assigneeUserId: role === 'member' ? user!.id : assigneeUserId,
        note: note.trim() || null,
        shiftId: shift.shiftId,
      });
      showFeedback(t('schedule.feedback.updated'));
    } catch (error) {
      await handleMutationError(error, t('schedule.errors.save'));
    }
  };

  const addSelected = async () => {
    if (!shift || selectedOccurrences.length === 0) return;
    try {
      await addTasks.mutateAsync({
        shiftId: shift.shiftId,
        taskItems: selectedOccurrences.map((occurrence) => ({
          care_task_id: occurrence.task_id,
          source_scheduled_for: occurrence.scheduled_for,
        })),
      });
      setSelectedKeys(new Set());
      showFeedback(t('schedule.feedback.itemsAdded'));
    } catch (error) {
      await handleMutationError(error, t('schedule.errors.save'));
    }
  };

  const cancelItem = (shiftTaskId: string) => {
    Alert.alert(t('schedule.cancelItem.title'), t('schedule.cancelItem.body'), [
      { style: 'cancel', text: t('common.cancel') },
      {
        style: 'destructive',
        text: t('schedule.cancelItem.action'),
        onPress: async () => {
          try {
            await cancelTask.mutateAsync(shiftTaskId);
            showFeedback(t('schedule.feedback.itemCanceled'));
          } catch (error) {
            await handleMutationError(error, t('schedule.errors.cancel'));
          }
        },
      },
    ]);
  };

  const cancelEntireShift = () => {
    if (!shift) return;
    Alert.alert(
      t('schedule.cancelShift.title'),
      t('schedule.cancelShift.body'),
      [
        { style: 'cancel', text: t('common.cancel') },
        {
          style: 'destructive',
          text: t('schedule.cancelShift.action'),
          onPress: async () => {
            try {
              await cancelShift.mutateAsync(shift.shiftId);
              showFeedback(t('schedule.feedback.canceled'));
              router.replace(
                `/schedule?date=${encodeURIComponent(date ?? '')}` as Href,
              );
            } catch (error) {
              await handleMutationError(error, t('schedule.errors.cancel'));
            }
          },
        },
      ],
    );
  };

  const toggleOccurrence = (occurrence: CareTaskOccurrence) => {
    const key = occurrenceKey(occurrence);
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const title = t('schedule.edit');
  const pet = petsState.currentPet;
  if (
    (petsState.isError && !pet) ||
    (rangeQuery.isError && !rangeQuery.data) ||
    (membersQuery.isError && !membersQuery.data)
  ) {
    return (
      <ScheduleEditor title={title} pet={pet}>
        <EditorStatus
          message={t('schedule.errors.load')}
          retry={() =>
            void (pet
              ? Promise.all([refetchRange(), refetchMembers()])
              : refetchPets())
          }
        />
      </ScheduleEditor>
    );
  }
  if (
    petsState.isPending ||
    (date && petId && (rangeQuery.isPending || membersQuery.isPending))
  ) {
    return (
      <ScheduleEditor title={title} pet={pet}>
        <EditorStatus message={t('schedule.loading')} />
      </ScheduleEditor>
    );
  }
  if (!date || !shift || !canManage || !petId) {
    return (
      <ScheduleEditor title={title} pet={pet}>
        <View style={editorStyles.centered}>
          <AppText style={editorStyles.message}>
            {t('schedule.errors.notMutable')}
          </AppText>
          <EditorAction
            label={t('common.back')}
            onPress={() => router.back()}
          />
        </View>
      </ScheduleEditor>
    );
  }

  return (
    <ScheduleEditor
      title={title}
      pet={pet}
      loading={updateShift.isPending}
      onSave={() => void saveDetails()}
    >
      <View style={editorStyles.group}>
        <ScheduleDateRow
          label={t('schedule.form.date')}
          value={formatCalendarDate(date, i18n.language)}
        />
        <View style={editorStyles.divider} />
        <ScheduleAssigneeSelector
          currentUserId={user?.id}
          members={membersQuery.data ?? []}
          onChange={setAssigneeOverride}
          role={role}
          selectedFallback={{
            avatarPath: shift.assigneeAvatarPath,
            avatarUrl: shift.assigneeAvatarUrl,
            displayName: shift.assigneeDisplayName,
            userId: shift.assigneeUserId,
          }}
          value={role === 'member' ? (user?.id ?? null) : assigneeUserId}
        />
      </View>
      <ScheduleNote value={note} onChange={setNoteOverride} />
      <EditorSection title={t('schedule.form.currentTasks')}>
        {shift.items.map((item, index) => {
          const completed = isCareScheduleItemCompleted(item);
          const canceled = item.shift_task_status === 'canceled';
          const mutable = isCareScheduleItemMutable(item);
          return (
            <View
              key={item.shift_task_id}
              style={[styles.item, index > 0 && editorStyles.divider]}
            >
              <TaskSummary
                kind={item.task_care_type}
                title={item.task_title}
                time={formatScheduleTime(
                  item.source_scheduled_for,
                  item.task_time_zone,
                  i18n.language,
                )}
                completed={completed && !canceled}
                status={t(
                  `schedule.status.${canceled ? 'canceled' : completed ? 'completed' : 'pending'}`,
                )}
              />
              {mutable ? (
                <View style={styles.cancel}>
                  <EditorAction
                    tone="danger"
                    label={t('schedule.cancelItem.action')}
                    accessibilityLabel={[
                      t('schedule.cancelItem.action'),
                      item.task_title,
                    ].join(', ')}
                    onPress={() => cancelItem(item.shift_task_id)}
                  />
                </View>
              ) : (
                <Ionicons
                  color={
                    completed
                      ? checkInAppearance.walk.ink
                      : homeColors.secondaryText
                  }
                  name={completed ? 'lock-closed' : 'close-circle-outline'}
                  size={20}
                />
              )}
            </View>
          );
        })}
      </EditorSection>
      <EditorSection
        title={t('schedule.form.addTasks')}
        action={
          <EditorAction
            label={t('schedule.addCareTask')}
            onPress={() =>
              router.push({
                pathname: '/reminders/new',
                params: {
                  date,
                  petId: petId ?? '',
                  returnTo: `/schedule/${shift.shiftId}/edit?date=${date}`,
                },
              } as Href)
            }
          />
        }
      >
        {occurrencesQuery.isPending ? (
          <EditorStatus message={t('schedule.loadingOccurrences')} />
        ) : occurrencesQuery.isError ? (
          <EditorStatus
            message={t('schedule.errors.occurrences')}
            retry={() => void refetchOccurrences()}
          />
        ) : (
          <CareTaskOccurrencePicker
            assignedKeys={assignedKeys}
            occurrences={occurrences}
            onToggle={toggleOccurrence}
            selectedKeys={selectedKeys}
          />
        )}
        <View style={styles.add}>
          <EditorAction
            disabled={selectedOccurrences.length === 0}
            label={t('schedule.form.addSelected')}
            loading={addTasks.isPending}
            onPress={() => void addSelected()}
            tone="add"
          />
        </View>
      </EditorSection>
      <EditorAction
        tone="danger"
        label={t('schedule.cancelShift.action')}
        loading={cancelShift.isPending}
        onPress={cancelEntireShift}
      />
    </ScheduleEditor>
  );
}

const styles = StyleSheet.create({
  item: {
    minHeight: 66,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cancel: { maxWidth: '35%' },
  add: { padding: 12 },
});

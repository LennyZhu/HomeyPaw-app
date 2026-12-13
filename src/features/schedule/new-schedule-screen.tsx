import * as Crypto from 'expo-crypto';
import { useQueryClient } from '@tanstack/react-query';
import {
  type Href,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/empty-state';
import { useFeedback } from '@/components/feedback-provider';
import { useAuth } from '@/features/auth/auth-context';
import { getLocalDateOnly } from '@/features/care/care-date';
import { usePetMembers } from '@/features/family/family-queries';
import { useCurrentPet } from '@/features/pets/use-current-pet';
import { useCareTaskOccurrences } from '@/features/reminders/care-task-queries';
import type { CareTaskOccurrence } from '@/features/reminders/care-task-types';
import {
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
  getLocalDateInTimeZone,
  getOccurrenceSearchWindow,
  parseCalendarDate,
} from './calendar-date';
import { getScheduleRole, isScheduleAccessDenied } from './care-schedule-model';
import {
  clearCareSchedulePetCache,
  useCareScheduleRange,
  useCreateCareShift,
} from './care-schedule-queries';
import { CareTaskOccurrencePicker } from './components/care-task-occurrence-picker';
import { ScheduleAssigneeSelector } from './components/schedule-assignee-selector';
import { ScheduleDateField } from './components/schedule-date-field';
import {
  mergeScheduleReminderSelection,
  occurrenceKey,
  takeScheduleReminderReturn,
} from './schedule-reminder-return';

function initialDate(value: string | string[] | undefined) {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate && parseCalendarDate(candidate)
    ? candidate
    : getLocalDateOnly();
}

export default function NewScheduleScreen() {
  const params = useLocalSearchParams<{ date?: string | string[] }>();
  const { i18n, t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showFeedback } = useFeedback();
  const { user } = useAuth();
  const petsState = useCurrentPet();
  const pet = petsState.currentPet;
  const petId = pet?.id ?? null;
  const [draftId] = useState(() => Crypto.randomUUID());
  const [date, setDate] = useState(() => initialDate(params.date));
  // Keep partial keyboard input out of the date-only query helpers.
  const [partialDate, setPartialDate] = useState<string | null>(null);
  const [assigneeUserId, setAssigneeUserId] = useState<string | null>(
    user?.id ?? null,
  );
  const [note, setNote] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [submitError, setSubmitError] = useState<string | null>(null);
  const membersQuery = usePetMembers(petId);
  const role = getScheduleRole(membersQuery.data ?? [], user?.id);
  const occurrenceWindow = useMemo(
    () => getOccurrenceSearchWindow(date),
    [date],
  );
  const occurrencesQuery = useCareTaskOccurrences(
    petId,
    occurrenceWindow.start,
    occurrenceWindow.end,
  );
  const assignedQuery = useCareScheduleRange({
    endLocalDate: addCalendarDays(date, 1),
    petId,
    startLocalDate: date,
  });
  const refetchOccurrences = occurrencesQuery.refetch;
  const refetchAssigned = assignedQuery.refetch;
  const refetchMembers = membersQuery.refetch;
  const refetchPets = petsState.refetch;
  const createShift = useCreateCareShift(petId ?? '');
  const occurrences = useMemo(
    () =>
      (occurrencesQuery.data ?? []).filter(
        (occurrence) =>
          occurrence.is_active &&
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
        (assignedQuery.data ?? []).map(
          (item) => `${item.care_task_id}|${item.source_scheduled_for}`,
        ),
      ),
    [assignedQuery.data],
  );
  const selectedOccurrences = useMemo(
    () =>
      occurrences.filter((occurrence) =>
        selectedKeys.has(occurrenceKey(occurrence)),
      ),
    [occurrences, selectedKeys],
  );
  const dateError =
    partialDate !== null ||
    !parseCalendarDate(date) ||
    date < getLocalDateOnly()
      ? t('schedule.form.dateInvalid')
      : undefined;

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
      occurrencesQuery.error ?? assignedQuery.error ?? membersQuery.error;
    if (error && isScheduleAccessDenied(error)) void handleAccessLoss();
  }, [
    assignedQuery.error,
    handleAccessLoss,
    membersQuery.error,
    occurrencesQuery.error,
  ]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const reminderReturn = takeScheduleReminderReturn(draftId);
      const refresh = async () => {
        const [occurrencesResult, assignedResult] = await Promise.all([
          refetchOccurrences(),
          refetchAssigned(),
          refetchMembers(),
        ]);
        if (!active || !reminderReturn) return;

        const refreshedAssignedKeys = new Set(
          (assignedResult.data ?? []).map(
            (item) => `${item.care_task_id}|${item.source_scheduled_for}`,
          ),
        );
        const refreshedOccurrences = (occurrencesResult.data ?? []).filter(
          (occurrence) =>
            getLocalDateInTimeZone(
              occurrence.scheduled_for,
              occurrence.time_zone,
            ) === date,
        );
        const result = mergeScheduleReminderSelection({
          assignedKeys: refreshedAssignedKeys,
          currentSelectedKeys: new Set(),
          occurrences: refreshedOccurrences,
          petId,
          result: reminderReturn,
          scheduleDate: date,
        });
        if (result.kind === 'ineligible') {
          setSubmitError(t('schedule.errors.newReminderOccurrenceMissing'));
          return;
        }
        setSelectedKeys((current) => {
          const next = new Set(current);
          next.add(occurrenceKey(result.occurrence));
          return next;
        });
      };
      void refresh();
      return () => {
        active = false;
      };
    }, [
      date,
      draftId,
      petId,
      refetchAssigned,
      refetchMembers,
      refetchOccurrences,
      t,
    ]),
  );

  const toggleOccurrence = (occurrence: CareTaskOccurrence) => {
    const key = occurrenceKey(occurrence);
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const submit = async () => {
    if (!petId || dateError || selectedOccurrences.length === 0) return;
    setSubmitError(null);
    try {
      await createShift.mutateAsync({
        assigneeUserId: role === 'member' ? user!.id : assigneeUserId,
        localDate: date,
        note: note.trim() || null,
        petId,
        shiftId: Crypto.randomUUID(),
        taskItems: selectedOccurrences.map((occurrence) => ({
          care_task_id: occurrence.task_id,
          source_scheduled_for: occurrence.scheduled_for,
        })),
      });
      showFeedback(t('schedule.feedback.created'));
      router.replace(`/schedule?date=${encodeURIComponent(date)}` as Href);
    } catch (error) {
      if (isScheduleAccessDenied(error)) await handleAccessLoss();
      else setSubmitError(t('schedule.errors.save'));
    }
  };

  const title = t('schedule.add');
  if (!pet && petsState.isSuccess) {
    return (
      <ScheduleEditor title={title}>
        <EmptyState
          actionLabel={t('pets.empty.action')}
          body={t('schedule.noPetBody')}
          icon="paw-outline"
          onActionPress={() => router.push('/pets/new')}
          title={t('schedule.noPetTitle')}
        />
      </ScheduleEditor>
    );
  }
  if (
    !pet ||
    membersQuery.isPending ||
    (membersQuery.isError && !membersQuery.data)
  ) {
    const failed = petsState.isError || membersQuery.isError;
    return (
      <ScheduleEditor title={title} pet={pet}>
        <EditorStatus
          message={failed ? t('schedule.errors.load') : t('schedule.loading')}
          retry={
            failed
              ? () => void (pet ? refetchMembers() : refetchPets())
              : undefined
          }
        />
      </ScheduleEditor>
    );
  }

  return (
    <ScheduleEditor
      title={title}
      pet={pet}
      error={submitError}
      disabled={Boolean(dateError) || selectedOccurrences.length === 0}
      saveLabel={t('schedule.form.create')}
      loading={createShift.isPending}
      onSave={() => void submit()}
    >
      <View style={editorStyles.group}>
        <ScheduleDateField
          error={dateError}
          label={t('schedule.form.date')}
          onChange={(value) => {
            const valid = parseCalendarDate(value);
            setPartialDate(valid ? null : value);
            if (valid) setDate(value);
            setSelectedKeys(new Set());
          }}
          value={partialDate ?? date}
        />

        <View style={editorStyles.divider} />
        <ScheduleAssigneeSelector
          currentUserId={user?.id}
          members={membersQuery.data ?? []}
          onChange={setAssigneeUserId}
          role={role}
          value={role === 'member' ? (user?.id ?? null) : assigneeUserId}
        />
      </View>
      {partialDate === null ? (
        <EditorSection
          title={t('schedule.form.tasks')}
          action={
            <EditorAction
              label={t('schedule.addCareTask')}
              accessibilityLabel={[
                t('schedule.addCareTask'),
                formatCalendarDate(date, i18n.language),
              ].join(', ')}
              onPress={() => {
                setSubmitError(null);
                router.push({
                  pathname: '/reminders/new',
                  params: {
                    date,
                    petId: petId ?? '',
                    scheduleDate: date,
                    scheduleDraftId: draftId,
                    source: 'schedule',
                    returnTo: `/schedule/new?date=${date}`,
                  },
                } as Href);
              }}
            />
          }
        >
          {occurrencesQuery.isPending || assignedQuery.isPending ? (
            <EditorStatus message={t('schedule.loadingOccurrences')} />
          ) : occurrencesQuery.isError || assignedQuery.isError ? (
            <EditorStatus
              message={t('schedule.errors.occurrences')}
              retry={() =>
                void Promise.all([
                  occurrencesQuery.refetch(),
                  assignedQuery.refetch(),
                ])
              }
            />
          ) : (
            <CareTaskOccurrencePicker
              assignedKeys={assignedKeys}
              occurrences={occurrences}
              onToggle={toggleOccurrence}
              selectedKeys={selectedKeys}
            />
          )}
        </EditorSection>
      ) : null}
      <ScheduleNote value={note} onChange={setNote} />
    </ScheduleEditor>
  );
}

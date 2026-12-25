import { useCareCheck } from '@/features/care/recent-care';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { SafeAreaView } from 'react-native-safe-area-context';
import { contentStyles } from '@/components/content-container';
import {
  EditorAction,
  editorStyles,
} from '@/features/schedule/components/schedule-editor';
import { Avatar } from '@/components/avatar';
import { AppText } from '@/components/app-text';
import { useFeedback } from '@/components/feedback-provider';
import { IconButton } from '@/components/icon-button';
import { useAuth } from '@/features/auth/auth-context';
import { checkInAppearance } from '@/features/care/check-in-appearance';
import { usePetMembers } from '@/features/family/family-queries';
import { resolveHistoricalActorDisplayName } from '@/features/family/historical-actor';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { usePet } from '@/features/pets/pet-queries';
import {
  homeColors as colors,
  journalAvatarColors,
} from '@/theme/home-and-tabs';

import {
  formatTaskDateTime,
  getCareTaskStatus,
  getScheduleLabel,
  getTaskEndLabel,
  taskKindLabel,
} from './care-task-display';
import {
  useCareTask,
  useCareTaskOccurrences,
  useCompleteCareTask,
  useDeactivateCareTask,
  useUndoCareTaskCompletion,
} from './care-task-queries';
import { getDateOnlyInZone } from './care-task-recurrence';
import type { CareTaskOccurrence } from './care-task-types';
import { TaskCompletionModal } from './components/task-completion-modal';

function occurrenceWindow(task: ReturnType<typeof useCareTask>['data']) {
  if (task?.schedule_type === 'once' && task.scheduled_at) {
    const scheduled = new Date(task.scheduled_at);
    return {
      end: new Date(scheduled.getTime() + 60_000),
      start: new Date(scheduled.getTime() - 60_000),
    };
  }
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 34);
  return { end, start };
}

export default function CareTaskDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { i18n, t } = useTranslation();
  const router = useRouter();
  const { showFeedback } = useFeedback();
  const { user } = useAuth();
  const taskQuery = useCareTask(id);
  const task = taskQuery.data;
  const window = useMemo(() => occurrenceWindow(task), [task]);
  const occurrencesQuery = useCareTaskOccurrences(
    task?.pet_id ?? null,
    window.start,
    window.end,
  );
  const petQuery = usePet(task?.pet_id ?? '');
  const membersQuery = usePetMembers(task?.pet_id ?? null);
  const deactivateTask = useDeactivateCareTask();
  const check = useCareCheck(task?.pet_id);
  const completeTask = useCompleteCareTask();
  const undoCompletion = useUndoCareTaskCompletion();
  const [completionTarget, setCompletionTarget] =
    useState<CareTaskOccurrence | null>(null);
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const occurrence = useMemo(() => {
    const candidates = (occurrencesQuery.data ?? []).filter(
      (item) => item.task_id === id,
    );
    if (!task) return null;
    const today = getDateOnlyInZone(new Date(), task.time_zone);
    return (
      candidates.find(
        (item) =>
          getDateOnlyInZone(new Date(item.scheduled_for), task.time_zone) ===
          today,
      ) ??
      candidates.find((item) => new Date(item.scheduled_for) > new Date()) ??
      candidates.at(-1) ??
      null
    );
  }, [id, occurrencesQuery.data, task]);

  if (!task) {
    return (
      <SafeAreaView style={styles.screen}>
        <Header />
        <View style={styles.center}>
          {taskQuery.isPending ? (
            <ActivityIndicator
              accessibilityLabel={t('common.loading')}
              color={colors.controlText}
            />
          ) : (
            <>
              <AppText accessibilityRole="alert" style={styles.description}>
                {t(
                  taskQuery.isError
                    ? 'reminders.errors.load'
                    : 'reminders.errors.notFound',
                )}
              </AppText>
              {taskQuery.isError ? (
                <EditorAction
                  label={t('common.retry')}
                  loading={taskQuery.isFetching}
                  onPress={() => void taskQuery.refetch()}
                />
              ) : null}
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const currentMembership = membersQuery.data?.find(
    (member) => member.userId === user?.id,
  );
  const canEdit =
    task.is_active &&
    (task.created_by === user?.id || currentMembership?.role === 'owner');
  const creator = task.created_by
    ? membersQuery.data?.find((member) => member.userId === task.created_by)
    : undefined;
  const creatorName = resolveHistoricalActorDisplayName({
    actorId: task.created_by,
    displayName: creator?.displayName,
    t,
  });
  const completerName = occurrence?.completion_id
    ? resolveHistoricalActorDisplayName({
        actorId: occurrence.completed_by,
        displayName: occurrence.completer_display_name,
        t,
      })
    : '';
  const status = occurrence ? getCareTaskStatus(occurrence, currentTime) : null;
  const canComplete = status === 'due' || status === 'overdue';

  const deactivate = () => {
    Alert.alert(
      t('reminders.deactivate.title'),
      t('reminders.deactivate.body'),
      [
        { style: 'cancel', text: t('common.cancel') },
        {
          style: 'destructive',
          text: t('reminders.deactivate.action'),
          onPress: async () => {
            try {
              await deactivateTask.mutateAsync(task.id);
              router.replace('/reminders');
            } catch {
              showFeedback(t('reminders.errors.deactivate'), 'error');
            }
          },
        },
      ],
    );
  };

  const complete = async (
    input: {
      durationMinutes: number | null;
      note: string | null;
    },
    target = completionTarget,
  ) => {
    if (!target) return;
    try {
      if (
        !(await check.confirm({
          petId: target.pet_id,
          type: target.task_category === 'birthday' ? null : target.care_type,
          source: 'reminder',
        }))
      )
        return;
      const result = await completeTask.mutateAsync({
        ...input,
        scheduledFor: target.scheduled_for,
        taskId: target.task_id,
      });
      setCompletionTarget(null);
      if (result?.completion_status === 'already_completed')
        showFeedback(t('care.smart.already'), 'info');
    } catch {
      if (completionTarget) return t('reminders.errors.complete');
      showFeedback(t('reminders.errors.complete'), 'error');
    }
  };

  const completeNow = () => {
    if (!occurrence) return;
    if (
      occurrence.care_type === 'feeding' ||
      occurrence.care_type === 'bath' ||
      occurrence.care_type === 'grooming'
    ) {
      void complete({ durationMinutes: null, note: null }, occurrence);
    } else {
      setCompletionTarget(occurrence);
    }
  };

  const undo = () => {
    if (!occurrence?.completion_id) return;
    Alert.alert(t('reminders.undo.title'), t('reminders.undo.body'), [
      { style: 'cancel', text: t('common.cancel') },
      {
        style: 'destructive',
        text: t('reminders.undo.action'),
        onPress: async () => {
          try {
            await undoCompletion.mutateAsync(occurrence.completion_id!);
          } catch {
            showFeedback(t('reminders.errors.undo'), 'error');
          }
        },
      },
    ]);
  };

  const kind = task.care_type;
  const appearance =
    task.task_category === 'birthday'
      ? { ...checkInAppearance.medicine, icon: 'gift-outline' as const }
      : kind === 'health'
        ? { ...checkInAppearance.energy, icon: 'heart-outline' as const }
        : checkInAppearance[kind ?? 'other'];
  const schedule = getScheduleLabel(task, i18n.language, t);
  const planned = occurrence
    ? formatTaskDateTime(
        occurrence.scheduled_for,
        occurrence.time_zone,
        i18n.language,
      )
    : null;

  return (
    <SafeAreaView style={styles.screen}>
      <Header
        onEdit={
          canEdit
            ? () => router.push(`/reminders/${task.id}/edit` as Href)
            : undefined
        }
      />
      <ScrollView style={styles.list} contentContainerStyle={styles.content}>
        <View style={styles.identity}>
          <View style={[styles.icon, { backgroundColor: appearance.tint }]}>
            <MaterialCommunityIcons
              accessible={false}
              name={appearance.icon}
              size={26}
              color={appearance.ink}
            />
          </View>
          <View style={styles.copy}>
            <AppText accessibilityRole="header" style={styles.name}>
              {task.title}
            </AppText>
            <AppText style={styles.description}>
              {petQuery.data?.name ? petQuery.data.name + ' · ' : null}
              {task.task_category === 'standard' ? (
                taskKindLabel(task.care_type, t)
              ) : (
                <AppText style={styles.description}>
                  {t('reminders.categories.birthday')}
                </AppText>
              )}
            </AppText>
          </View>
        </View>

        <View style={[editorStyles.group, styles.summary]}>
          <View style={styles.line}>
            <AppText style={styles.label}>
              {!occurrence
                ? t('reminders.fields.repeat')
                : status === 'upcoming'
                  ? t('reminders.nextOccurrence')
                  : t('reminders.scheduledFor')}
            </AppText>
            {status ? (
              <AppText style={[styles.status, styles[status]]}>
                {t(`reminders.status.${status}`)}
              </AppText>
            ) : null}
          </View>
          <AppText style={styles.instant}>{planned ?? schedule}</AppText>
          {occurrence?.completion_id ? (
            <AppText style={styles.description}>
              {occurrence.completed_at
                ? t('reminders.completedBy', {
                    name: completerName,
                    time: formatTaskDateTime(
                      occurrence.completed_at,
                      occurrence.time_zone,
                      i18n.language,
                    ),
                  })
                : [t('reminders.completedLabel'), completerName].join(' · ')}
            </AppText>
          ) : null}
          {!occurrence && occurrencesQuery.isPending ? (
            <ActivityIndicator
              accessibilityLabel={t('common.loading')}
              color={colors.controlText}
            />
          ) : null}
          {!occurrence && occurrencesQuery.isError ? (
            <View>
              <AppText accessibilityRole="alert" style={styles.description}>
                {t('reminders.errors.load')}
              </AppText>
              <EditorAction
                label={t('common.retry')}
                loading={occurrencesQuery.isFetching}
                onPress={() => void occurrencesQuery.refetch()}
              />
            </View>
          ) : null}
          {canComplete ? (
            <EditorAction
              tone="save"
              label={t('reminders.complete.action')}
              loading={check.checking || completeTask.isPending}
              onPress={completeNow}
            />
          ) : null}
          {occurrence?.completion_id && occurrence.can_undo ? (
            <EditorAction
              label={t('reminders.undo.action')}
              loading={undoCompletion.isPending}
              onPress={undo}
            />
          ) : null}
        </View>

        <View style={[editorStyles.group, styles.details]}>
          {task.note ? (
            <View style={styles.note}>
              <AppText style={styles.label}>
                {t('reminders.detailNote')}
              </AppText>
              <AppText style={styles.value}>{task.note}</AppText>
            </View>
          ) : null}
          {planned && schedule !== planned ? (
            <DetailRow
              icon="repeat-outline"
              label={t('reminders.fields.repeat')}
              value={schedule}
            />
          ) : null}
          {task.schedule_type !== 'once' ? (
            <DetailRow
              icon="calendar-outline"
              label={t('reminders.fields.end')}
              value={getTaskEndLabel(task, i18n.language, t)}
            />
          ) : null}
          <DetailRow
            icon="person-outline"
            label={t('reminders.createdByLabel')}
            value={creatorName}
            avatar={
              <Avatar
                accessibilityLabel={creatorName}
                name={creatorName}
                size={22}
                fallbackColors={journalAvatarColors}
                source={
                  creator?.avatarPath
                    ? createStorageImageSource(
                        profileAvatarBucket,
                        creator.avatarPath,
                        creator.avatarUrl,
                      )
                    : null
                }
              />
            }
            last
          />
        </View>
        {canEdit ? (
          <EditorAction
            tone="danger"
            label={t('reminders.deactivate.action')}
            loading={deactivateTask.isPending}
            onPress={deactivate}
          />
        ) : null}
      </ScrollView>
      {completionTarget ? (
        <TaskCompletionModal
          petId={
            completionTarget.task_category === 'birthday'
              ? undefined
              : completionTarget.pet_id
          }
          careType={completionTarget.care_type}
          isCompleting={check.checking || completeTask.isPending}
          onClose={() => setCompletionTarget(null)}
          onComplete={complete}
          title={completionTarget.title}
          visible
        />
      ) : null}
    </SafeAreaView>
  );
}

function Header({ onEdit }: { onEdit?: (() => void) | undefined }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View style={styles.header}>
      <IconButton
        icon="chevron-back"
        accessibilityLabel={t('common.back')}
        color={colors.text}
        size={24}
        style={styles.clear}
        onPress={() => router.back()}
      />
      <AppText accessibilityRole="header" style={styles.title}>
        {t('reminders.detailTitle')}
      </AppText>
      {onEdit ? (
        <IconButton
          icon="create-outline"
          accessibilityLabel={t('common.edit')}
          color={colors.text}
          size={23}
          style={styles.clear}
          onPress={onEdit}
        />
      ) : (
        <View style={styles.spacer} />
      )}
    </View>
  );
}

function DetailRow({
  icon,
  label,
  value,
  avatar,
  last,
}: {
  icon: 'repeat-outline' | 'calendar-outline' | 'person-outline';
  label: string;
  value: string;
  avatar?: ReactNode;
  last?: boolean;
}) {
  return (
    <View style={[styles.row, !last && styles.border]}>
      <View style={styles.key}>
        <Ionicons
          accessible={false}
          name={icon}
          color={colors.controlSecondaryText}
          size={19}
        />
        <AppText style={styles.label}>{label}</AppText>
      </View>
      {avatar ? (
        <View
          accessible
          accessibilityLabel={value}
          style={[styles.right, styles.creator]}
        >
          {avatar}
          <AppText style={[styles.value, styles.creatorName]}>{value}</AppText>
        </View>
      ) : (
        <AppText style={[styles.value, styles.right, styles.alignRight]}>
          {value}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    ...contentStyles.readable,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 8,
  },
  title: {
    flex: 1,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
  },
  clear: { backgroundColor: 'transparent' },
  spacer: { width: 44 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  list: { ...contentStyles.readable, flex: 1 },
  content: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 16,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
    gap: 12,
    paddingBottom: 4,
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 3 },
  name: { fontSize: 21, lineHeight: 28, fontWeight: '600', color: colors.text },
  description: { fontSize: 15, lineHeight: 22, color: colors.secondaryText },
  summary: { padding: 18, gap: 8 },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  status: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  upcoming: { color: colors.secondaryText },
  due: { color: checkInAppearance.feeding.ink },
  overdue: { color: checkInAppearance.medicine.ink },
  completed: { color: checkInAppearance.walk.ink },
  instant: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '600',
    color: colors.text,
  },
  details: { paddingHorizontal: 16 },
  note: {
    gap: 6,
    paddingVertical: 16,
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: 12,
    rowGap: 6,
    paddingVertical: 12,
  },
  border: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  key: { flexDirection: 'row', gap: 8, alignItems: 'center', maxWidth: '100%' },
  label: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.secondaryText,
    flexShrink: 1,
  },
  value: { fontSize: 16, lineHeight: 24, color: colors.text },
  right: { flexGrow: 1, flexShrink: 1, flexBasis: 136 },
  alignRight: { textAlign: 'right' },
  creator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 7,
  },
  creatorName: { flexShrink: 1, textAlign: 'right' },
});

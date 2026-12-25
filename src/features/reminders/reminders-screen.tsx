import { useCareCheck } from '@/features/care/recent-care';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SectionList,
  useWindowDimensions,
  AppState,
  Linking,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { contentStyles } from '@/components/content-container';
import { Avatar } from '@/components/avatar';
import { AppText } from '@/components/app-text';
import { useFeedback } from '@/components/feedback-provider';
import { IconButton } from '@/components/icon-button';
import { useAuth } from '@/features/auth/auth-context';
import { checkInAppearance } from '@/features/care/check-in-appearance';
import { PetAvatar } from '@/features/pets/components/pet-avatar';
import { PetSwitcherModal } from '@/features/pets/components/pet-switcher-modal';
import { NoPetState } from '@/features/pets/components/no-pet-state';
import { useCurrentPet } from '@/features/pets/use-current-pet';
import {
  usePetMembers,
  type PetMemberSummary,
} from '@/features/family/family-queries';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { resolveHistoricalActorDisplayName } from '@/features/family/historical-actor';
import {
  getCareTaskNotificationPermission,
  requestCareTaskNotificationPermission,
  syncCareTaskNotifications,
  type CareTaskNotificationPermission,
} from '@/services/care-task-notifications';
import {
  homeColors as colors,
  journalAvatarColors,
} from '@/theme/home-and-tabs';

import {
  formatTaskDayLabel,
  formatTaskTime,
  getCareTaskStatus,
  scheduleTypeLabel,
  taskKindLabel,
} from './care-task-display';
import {
  useActiveCareTaskCount,
  useCareTaskOccurrences,
  useCompleteCareTask,
  useUndoCareTaskCompletion,
} from './care-task-queries';
import type { CareTaskOccurrence } from './care-task-types';
import {
  upcomingReminderRows,
  type ReminderListItem,
} from './upcoming-reminders';
import { TaskCompletionModal } from './components/task-completion-modal';

function createOccurrenceWindow() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const tomorrow = new Date(start);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const end = new Date(start);
  end.setDate(end.getDate() + 31);
  return { end, start, tomorrow };
}

export default function RemindersScreen() {
  const { i18n, t } = useTranslation();
  const router = useRouter();
  const { showFeedback } = useFeedback();
  const { user } = useAuth();
  const petsState = useCurrentPet();
  const pet = petsState.currentPet;
  const membersQuery = usePetMembers(pet?.id ?? null);
  const members = useMemo(
    () => new Map(membersQuery.data?.map((member) => [member.userId, member])),
    [membersQuery.data],
  );
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const toggleSeries = (key: string) =>
    setExpandedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const [window, setWindow] = useState(createOccurrenceWindow);
  const occurrencesQuery = useCareTaskOccurrences(
    pet?.id ?? null,
    window.start,
    window.end,
  );
  const activeTasksQuery = useActiveCareTaskCount(pet?.id ?? null);
  const check = useCareCheck(pet?.id);
  const completeTask = useCompleteCareTask();
  const undoCompletion = useUndoCareTaskCompletion();
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [completionTarget, setCompletionTarget] =
    useState<CareTaskOccurrence | null>(null);
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [permission, setPermission] =
    useState<CareTaskNotificationPermission>('unsupported');

  useFocusEffect(
    useCallback(() => {
      let isFocused = true;

      const refreshPermission = () => {
        void getCareTaskNotificationPermission()
          .then((nextPermission) => {
            if (isFocused) setPermission(nextPermission);
          })
          .catch(() => {
            if (isFocused) setPermission('unsupported');
          });
      };

      setWindow(createOccurrenceWindow());
      refreshPermission();

      const subscription = AppState.addEventListener('change', (nextState) => {
        if (nextState === 'active') refreshPermission();
      });

      return () => {
        isFocused = false;
        subscription.remove();
      };
    }, []),
  );

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setCurrentTime(now);
      setWindow((current) =>
        now >= current.tomorrow ? createOccurrenceWindow() : current,
      );
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const occurrences = useMemo(
    () => occurrencesQuery.data ?? [],
    [occurrencesQuery.data],
  );
  const today = useMemo(
    () =>
      occurrences.filter((occurrence) => {
        const date = new Date(occurrence.scheduled_for);
        return date >= window.start && date < window.tomorrow;
      }),
    [occurrences, window.start, window.tomorrow],
  );
  const upcoming = useMemo(
    () =>
      occurrences.filter(
        (occurrence) =>
          !occurrence.completion_id &&
          new Date(occurrence.scheduled_for) >= window.tomorrow,
      ),
    [occurrences, window.tomorrow],
  );

  const complete = async (
    occurrence: CareTaskOccurrence,
    input: { durationMinutes: number | null; note: string | null } = {
      durationMinutes: null,
      note: null,
    },
  ) => {
    try {
      if (
        !(await check.confirm({
          petId: occurrence.pet_id,
          type:
            occurrence.task_category === 'birthday'
              ? null
              : occurrence.care_type,
          source: 'reminder',
        }))
      )
        return;
      const result = await completeTask.mutateAsync({
        ...input,
        scheduledFor: occurrence.scheduled_for,
        taskId: occurrence.task_id,
      });
      setCompletionTarget(null);
      if (result?.completion_status === 'already_completed')
        showFeedback(t('care.smart.already'), 'info');
    } catch {
      if (completionTarget) return t('reminders.errors.complete');
      showFeedback(t('reminders.errors.complete'), 'error');
    }
  };

  const beginCompletion = (occurrence: CareTaskOccurrence) => {
    if (
      occurrence.care_type === 'walk' ||
      occurrence.care_type === 'medicine' ||
      occurrence.care_type === 'other' ||
      !occurrence.care_type
    ) {
      setCompletionTarget(occurrence);
    } else {
      void complete(occurrence);
    }
  };

  const undo = (occurrence: CareTaskOccurrence) => {
    if (!occurrence.completion_id) return;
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

  const refresh = async () => {
    setWindow(createOccurrenceWindow());
    await Promise.all([
      activeTasksQuery.refetch(),
      occurrencesQuery.refetch(),
      petsState.refetch(),
    ]);
  };

  const enableNotifications = async () => {
    if (permission === 'denied') {
      await Linking.openSettings();
      return;
    }
    const nextPermission = await requestCareTaskNotificationPermission().catch(
      () => 'denied' as const,
    );
    setPermission(nextPermission);
    if (nextPermission === 'granted' && user) {
      void syncCareTaskNotifications(user.id).catch(() => undefined);
    }
  };

  const { width, fontScale } = useWindowDimensions();
  const compact = width < 360 || fontScale > 1.2;
  const noPet = !pet && petsState.isSuccess;
  const failed =
    (!pet && petsState.isError) ||
    occurrencesQuery.isError ||
    activeTasksQuery.isError;
  const loading =
    !pet || occurrencesQuery.isPending || activeTasksQuery.isPending;
  const empty = activeTasksQuery.data === 0;
  const futureRows = useMemo(
    () => upcomingReminderRows(upcoming, expandedKeys),
    [upcoming, expandedKeys],
  );
  const sections: {
    key: string;
    title: string;
    data: ReminderListItem[];
    emptyLabel: string;
  }[] =
    noPet || failed || loading || empty
      ? []
      : [
          {
            key: 'today',
            title: t('reminders.today'),
            data: today,
            emptyLabel: t('reminders.todayEmpty'),
          },
          {
            key: 'upcoming',
            title: t('reminders.upcoming'),
            data: futureRows,
            emptyLabel: t('reminders.upcomingEmpty'),
          },
        ];

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <IconButton
          accessibilityLabel={t('common.back')}
          icon="chevron-back"
          color={colors.text}
          size={24}
          style={styles.clear}
          onPress={() => router.back()}
        />
        <AppText accessibilityRole="header" style={styles.title}>
          {t('reminders.title')}
        </AppText>
        <IconButton
          accessibilityLabel={t('reminders.add')}
          icon="add"
          color={colors.text}
          size={27}
          style={styles.clear}
          onPress={() => router.push('/reminders/new')}
        />
      </View>
      <SectionList
        style={styles.list}
        contentContainerStyle={styles.content}
        stickySectionHeadersEnabled={false}
        sections={sections}
        keyExtractor={(item) => item.task_id + '-' + item.scheduled_for}
        refreshControl={
          <RefreshControl
            onRefresh={() => void refresh()}
            refreshing={
              occurrencesQuery.isRefetching || activeTasksQuery.isRefetching
            }
            tintColor={colors.controlText}
          />
        }
        ListHeaderComponent={
          <>
            {pet ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={[t('reminders.petFamily'), pet.name].join(
                  ', ',
                )}
                onPress={() => setIsSwitcherOpen(true)}
                style={({ pressed }) => [styles.pet, pressed && styles.pressed]}
              >
                <PetAvatar
                  accessibilityLabel={pet.name}
                  avatarPath={pet.avatar_path}
                  name={pet.name}
                  size={44}
                  fallbackColors={journalAvatarColors}
                />
                <AppText style={styles.petName}>{pet.name}</AppText>
                <Ionicons name="chevron-down" color={colors.text} size={18} />
              </Pressable>
            ) : null}
            {permission === 'denied' || permission === 'undetermined' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void enableNotifications()}
                style={({ pressed }) => [
                  styles.notice,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name="notifications-off-outline"
                  size={20}
                  color={checkInAppearance.feeding.ink}
                />
                <View style={styles.copy}>
                  <View style={styles.line}>
                    <AppText style={styles.noticeTitle}>
                      {t('reminders.permission.deniedTitle')}
                    </AppText>
                    <AppText style={styles.noticeAction}>
                      {permission === 'denied'
                        ? t('reminders.permission.settings')
                        : t('reminders.permission.allow')}
                    </AppText>
                  </View>
                  <AppText style={styles.meta}>
                    {t('reminders.permission.deniedBody')}
                  </AppText>
                </View>
              </Pressable>
            ) : null}
          </>
        }
        ListEmptyComponent={
          noPet ? (
            <NoPetState
              petsState={petsState}
              title={t('care.empty.noPetTitle')}
              body={t('care.empty.noPetBody')}
            />
          ) : failed ? (
            <View style={styles.state}>
              <AppText accessibilityRole="alert" style={styles.error}>
                {t('reminders.errors.load')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  void (pet
                    ? Promise.all([
                        activeTasksQuery.refetch(),
                        occurrencesQuery.refetch(),
                      ])
                    : petsState.refetch())
                }
                style={styles.primary}
              >
                <AppText style={styles.primaryLabel}>
                  {t('common.retry')}
                </AppText>
              </Pressable>
            </View>
          ) : loading ? (
            <View style={styles.state}>
              <ActivityIndicator color={colors.secondaryText} />
              <AppText style={styles.meta}>{t('common.loading')}</AppText>
            </View>
          ) : (
            <ReminderState
              title={t('reminders.emptyTitle')}
              body={t('reminders.emptyBody')}
              action={t('reminders.add')}
              onPress={() => router.push('/reminders/new')}
            />
          )
        }
        renderSectionHeader={({ section }) => (
          <AppText accessibilityRole="header" style={styles.sectionTitle}>
            {section.title}
          </AppText>
        )}
        renderSectionFooter={({ section }) =>
          section.data.length ? null : (
            <AppText style={styles.quiet}>{section.emptyLabel}</AppText>
          )
        }
        renderItem={({ item, index, section }) => (
          <OccurrenceRow
            completing={check.checking || completeTask.isPending}
            members={members}
            onToggle={toggleSeries}
            first={index === 0}
            last={index === section.data.length - 1}
            compact={compact}
            today={section.key === 'today'}
            currentTime={currentTime}
            locale={i18n.language}
            occurrence={item}
            onPress={() => router.push(`/reminders/${item.task_id}` as Href)}
            onComplete={() => beginCompletion(item)}
            onUndo={() => undo(item)}
          />
        )}
      />
      <PetSwitcherModal
        canAddPet={petsState.canAddPet}
        currentPetId={pet?.id ?? null}
        onAddPet={() => {
          setIsSwitcherOpen(false);
          router.push('/pets/new');
        }}
        onClose={() => setIsSwitcherOpen(false)}
        onSelectPet={(petId) => {
          petsState.setCurrentPetId(petId);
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
          careType={completionTarget.care_type}
          isCompleting={check.checking || completeTask.isPending}
          onClose={() => setCompletionTarget(null)}
          onComplete={(input) => complete(completionTarget, input)}
          title={completionTarget.title}
          visible
        />
      ) : null}
    </SafeAreaView>
  );
}

function ReminderState({
  title,
  body,
  action,
  onPress,
}: {
  title: string;
  body: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.state}>
      <View style={styles.emptyIcon}>
        <Ionicons
          name="notifications-outline"
          size={28}
          color={checkInAppearance.feeding.ink}
        />
      </View>
      <AppText accessibilityRole="header" style={styles.title}>
        {title}
      </AppText>
      <AppText style={styles.stateBody}>{body}</AppText>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
        onPress={onPress}
      >
        <AppText style={styles.primaryLabel}>{action}</AppText>
      </Pressable>
    </View>
  );
}

function OccurrenceRow({
  members,
  onToggle,
  first,
  last,
  compact,
  today,
  currentTime,
  locale,
  occurrence,
  completing,
  onComplete,
  onPress,
  onUndo,
}: {
  members: ReadonlyMap<string, PetMemberSummary>;
  onToggle: (key: string) => void;
  first: boolean;
  last: boolean;
  compact: boolean;
  today: boolean;
  currentTime: Date;
  locale: string;
  occurrence: ReminderListItem;
  completing: boolean;
  onComplete: () => void;
  onPress: () => void;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  const status = getCareTaskStatus(occurrence, currentTime);
  const canComplete = today && (status === 'due' || status === 'overdue');
  const canUndo = today && occurrence.completion_id && occurrence.can_undo;
  const dayLabel = today
    ? formatTaskDayLabel(
        occurrence.scheduled_for,
        occurrence.time_zone,
        locale,
        t,
      )
    : null;
  const time = formatTaskTime(
    occurrence.scheduled_for,
    occurrence.time_zone,
    locale,
  );
  const dateLabel =
    dayLabel ??
    new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      weekday: 'short',
      timeZone: occurrence.time_zone,
    }).format(new Date(occurrence.scheduled_for));
  if (occurrence.continuation) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[occurrence.title, dateLabel, time].join(', ')}
        onPress={onPress}
        style={({ pressed }) => [
          styles.row,
          last && styles.last,
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.line, styles.following]}>
          <AppText style={styles.followingDate}>{dateLabel}</AppText>
          <AppText style={styles.time}>{time}</AppText>
        </View>
      </Pressable>
    );
  }
  const { series } = occurrence;
  const toggleLabel = series
    ? series.expanded
      ? t('reminders.collapseDates')
      : t('reminders.moreDates', { count: series.remaining })
    : '';
  const birthday = occurrence.task_category === 'birthday';
  const kind = occurrence.care_type;
  const appearance = birthday
    ? { ...checkInAppearance.medicine, icon: 'gift-outline' as const }
    : kind === 'health'
      ? { ...checkInAppearance.energy, icon: 'heart-outline' as const }
      : checkInAppearance[kind ?? 'other'];
  const category = birthday
    ? t('reminders.categories.birthday')
    : taskKindLabel(kind, t);
  const detail = [
    category === occurrence.title ? null : category,
    scheduleTypeLabel(occurrence.schedule_type, t),
  ]
    .filter(Boolean)
    .join(' · ');
  const actorId = occurrence.completion_id
    ? occurrence.completed_by
    : occurrence.created_by;
  const member = actorId ? members.get(actorId) : undefined;
  const name = resolveHistoricalActorDisplayName(
    occurrence.completion_id
      ? {
          actorId: occurrence.completed_by,
          displayName: occurrence.completer_display_name ?? member?.displayName,
          t,
        }
      : {
          actorId: occurrence.created_by,
          displayName: occurrence.creator_display_name ?? member?.displayName,
          t,
        },
  );
  const actor = occurrence.completion_id
    ? t('reminders.completedBy', {
        name,
        time: occurrence.completed_at
          ? formatTaskTime(
              occurrence.completed_at,
              occurrence.time_zone,
              locale,
            )
          : '',
      })
    : t('reminders.createdBy', { name });
  const action = canComplete
    ? t('reminders.complete.action')
    : t('reminders.undo.action');
  return (
    <View
      style={[
        styles.row,
        first ? styles.first : styles.divider,
        last && styles.last,
      ]}
    >
      <Pressable
        accessibilityLabel={[
          t('reminders.rowAccessibility', {
            petName: occurrence.pet_name,
            status: t(`reminders.status.${status}`),
            time: dateLabel + ' ' + time,
            title: occurrence.title,
          }),
          detail,
          actor,
        ].join(', ')}
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <View style={[styles.icon, { backgroundColor: appearance.tint }]}>
          <MaterialCommunityIcons
            accessible={false}
            name={appearance.icon}
            size={22}
            color={appearance.ink}
          />
        </View>
        <View style={styles.copy}>
          <View style={[styles.line, compact && styles.stack]}>
            <AppText style={styles.taskTitle}>{occurrence.title}</AppText>
            <AppText style={styles.time}>
              {today && dayLabel === t('reminders.dayLabel.today')
                ? time
                : dateLabel + ' · ' + time}
            </AppText>
          </View>
          <View style={styles.line}>
            <AppText style={styles.meta}>{detail}</AppText>
            {today ? (
              <AppText style={[styles.status, styles[status]]}>
                {t(`reminders.status.${status}`)}
              </AppText>
            ) : null}
          </View>
        </View>
      </Pressable>
      <View style={[styles.footer, compact && styles.stack]}>
        <Pressable
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          onPress={onPress}
          style={styles.byline}
        >
          <Avatar
            accessibilityLabel={name}
            name={name}
            size={20}
            fallbackColors={journalAvatarColors}
            source={
              member?.avatarPath
                ? createStorageImageSource(
                    profileAvatarBucket,
                    member.avatarPath,
                    member.avatarUrl,
                  )
                : null
            }
          />
          <AppText
            accessible={false}
            numberOfLines={compact || occurrence.completion_id ? undefined : 1}
            style={styles.actor}
          >
            {occurrence.completion_id ? actor : name}
          </AppText>
        </Pressable>
        {series ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: series.expanded }}
            accessibilityLabel={[occurrence.title, toggleLabel].join(', ')}
            onPress={() => onToggle(series.key)}
            style={({ pressed }) => [
              styles.action,
              styles.toggle,
              pressed && styles.pressed,
            ]}
          >
            <AppText style={styles.toggleText}>{toggleLabel}</AppText>
            <Ionicons
              name={series.expanded ? 'chevron-up' : 'chevron-down'}
              size={14}
              color={colors.controlSecondaryText}
            />
          </Pressable>
        ) : null}
        {canComplete || canUndo ? (
          <Pressable
            accessibilityLabel={[action, occurrence.title, time].join(', ')}
            accessibilityRole="button"
            disabled={canComplete && completing}
            onPress={canComplete ? onComplete : onUndo}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <View style={canComplete ? styles.complete : styles.undo}>
              <AppText style={canComplete ? styles.completeLabel : styles.meta}>
                {action}
              </AppText>
            </View>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    ...contentStyles.readable,
    minHeight: 56,
    alignItems: 'center',
    flexDirection: 'row',
    paddingHorizontal: 8,
  },
  clear: { backgroundColor: 'transparent' },
  title: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
    flexShrink: 1,
    width: '100%',
  },
  list: { ...contentStyles.readable, flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 32 },
  pet: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    paddingBottom: 4,
  },
  petName: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '600',
    flexShrink: 1,
    color: colors.text,
  },
  notice: {
    marginTop: 14,
    borderRadius: 16,
    backgroundColor: checkInAppearance.feeding.tint,
    padding: 14,
    flexDirection: 'row',
    gap: 10,
  },
  noticeTitle: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
  },
  noticeAction: {
    color: checkInAppearance.feeding.ink,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: colors.text,
    paddingHorizontal: 4,
    marginTop: 20,
    marginBottom: 10,
  },
  quiet: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.secondaryText,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  row: { paddingHorizontal: 14, backgroundColor: colors.surface },
  first: { borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  last: { borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  divider: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  main: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingTop: 14,
    minHeight: 48,
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 4 },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    columnGap: 8,
    rowGap: 3,
  },
  stack: { flexDirection: 'column', alignItems: 'flex-start', rowGap: 3 },
  taskTitle: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
    fontWeight: '600',
    flexShrink: 1,
  },
  time: {
    fontVariant: ['tabular-nums'],
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
    color: colors.controlText,
  },
  meta: { fontSize: 13, lineHeight: 19, color: colors.secondaryText },
  status: { fontSize: 13, lineHeight: 19, fontWeight: '500' },
  upcoming: { color: colors.secondaryText },
  due: { color: checkInAppearance.feeding.ink },
  overdue: { color: checkInAppearance.medicine.ink },
  completed: { color: checkInAppearance.walk.ink },
  footer: {
    marginLeft: 49,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 10,
    paddingTop: 3,
  },
  byline: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  toggleText: {
    color: colors.controlSecondaryText,
    fontWeight: '500',
    fontSize: 13,
    lineHeight: 19,
    flexShrink: 1,
  },
  following: {
    marginLeft: 49,
    minHeight: 44,
    paddingVertical: 10,
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  followingDate: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.controlSecondaryText,
  },
  actor: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.secondaryText,
    flexShrink: 1,
  },
  action: {
    minHeight: 44,
    minWidth: 44,
    maxWidth: '100%',
    justifyContent: 'center',
  },
  complete: {
    borderRadius: 18,
    paddingVertical: 7,
    paddingHorizontal: 14,
    backgroundColor: checkInAppearance.walk.tint,
  },
  completeLabel: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: checkInAppearance.walk.ink,
    textAlign: 'center',
  },
  undo: { paddingVertical: 6 },
  pressed: { opacity: 0.62 },
  state: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 36,
    paddingBottom: 80,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: checkInAppearance.feeding.tint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  stateBody: {
    color: colors.secondaryText,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  error: { color: colors.danger, textAlign: 'center' },
  primary: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: colors.controlText,
    paddingHorizontal: 22,
    paddingVertical: 10,
    marginTop: 10,
  },
  primaryLabel: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    color: colors.surface,
    textAlign: 'center',
  },
});

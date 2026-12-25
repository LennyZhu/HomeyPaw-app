import { useCareCheck } from '@/features/care/recent-care';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { type Href, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/app-text';
import { useFeedback } from '@/components/feedback-provider';
import { checkInAppearance } from '@/features/care/check-in-appearance';
import {
  formatTaskDateTime,
  formatTaskTime,
  getCareTaskStatus,
} from '@/features/reminders/care-task-display';
import { useCompleteCareTask } from '@/features/reminders/care-task-queries';
import type { CareTaskOccurrence } from '@/features/reminders/care-task-types';
import { TaskCompletionModal } from '@/features/reminders/components/task-completion-modal';
import { homeColors as colors, homeLayout } from '@/theme/home-and-tabs';
import type { ReminderPreview } from '../next-reminder';

type Props = {
  pending: CareTaskOccurrence[];
  next: ReminderPreview | undefined;
  now: Date;
  canWrite: boolean;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
};

function reminderIcon(item: ReminderPreview) {
  if (item.task_category === 'birthday')
    return { ...checkInAppearance.medicine, icon: 'gift-outline' as const };
  if (item.care_type === 'health')
    return { ...checkInAppearance.energy, icon: 'heart-outline' as const };
  return checkInAppearance[item.care_type ?? 'other'];
}

export function TodayTodos({
  pending,
  next,
  now,
  canWrite,
  loading,
  failed,
  onRetry,
}: Props) {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { showFeedback } = useFeedback();
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 365 || fontScale > 1.2;
  const check = useCareCheck(canWrite && !failed ? pending[0]?.pet_id : null);
  const mutation = useCompleteCareTask();
  const busy = useRef(false);
  const [selection, setSelection] = useState<CareTaskOccurrence | null>(null);
  const target =
    canWrite &&
    !failed &&
    pending.find(
      (item) =>
        item.task_id === selection?.task_id &&
        item.scheduled_for === selection.scheduled_for,
    );
  const complete = async (
    item: CareTaskOccurrence,
    input: { durationMinutes: number | null; note: string | null } = {
      durationMinutes: null,
      note: null,
    },
  ) => {
    if (
      !canWrite ||
      busy.current ||
      failed ||
      mutation.isPending ||
      new Date(item.scheduled_for) > now
    )
      return;
    busy.current = true;
    try {
      if (
        !(await check.confirm({
          petId: item.pet_id,
          type: item.task_category === 'birthday' ? null : item.care_type,
          source: 'reminder',
        }))
      )
        return;
      const result = await mutation.mutateAsync({
        ...input,
        taskId: item.task_id,
        scheduledFor: item.scheduled_for,
      });
      setSelection(null);
      if (result?.completion_status === 'already_completed')
        showFeedback(t('care.smart.already'), 'info');
    } catch {
      if (target) return t('reminders.errors.complete');
      showFeedback(t('reminders.errors.complete'), 'error');
    } finally {
      busy.current = false;
    }
  };
  function begin(item: CareTaskOccurrence) {
    if (
      !item.care_type ||
      item.care_type === 'walk' ||
      item.care_type === 'medicine' ||
      item.care_type === 'other'
    )
      setSelection(item);
    else void complete(item);
  }
  function row(item: ReminderPreview, today?: CareTaskOccurrence) {
    const appearance = reminderIcon(item);
    const time = (today ? formatTaskTime : formatTaskDateTime)(
      item.scheduled_for,
      item.time_zone,
      i18n.language,
    );
    const status = today ? getCareTaskStatus(today, now) : 'upcoming';
    const actionable = today && canWrite && status !== 'upcoming';
    return (
      <View key={item.task_id + '@' + item.scheduled_for} style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[
            item.title,
            time,
            t(`reminders.status.${status}`),
          ].join(', ')}
          onPress={() => router.push(`/reminders/${item.task_id}` as Href)}
          style={({ pressed }) => [styles.main, pressed && styles.pressed]}
        >
          <View style={[styles.icon, { backgroundColor: appearance.tint }]}>
            <MaterialCommunityIcons
              name={appearance.icon}
              size={19}
              color={appearance.ink}
            />
          </View>
          <View style={[styles.copy, (!today || compact) && styles.stack]}>
            <AppText
              style={styles.name}
              numberOfLines={compact ? undefined : 2}
            >
              {item.title}
            </AppText>
            <AppText style={[styles.time, status === 'overdue' && styles.late]}>
              {time}
            </AppText>
          </View>
        </Pressable>
        {today && canWrite ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              t('reminders.complete.action') + ' · ' + item.title + ' ' + time
            }
            disabled={!actionable || check.checking || mutation.isPending}
            accessibilityState={{
              disabled: !actionable || check.checking || mutation.isPending,
            }}
            onPress={() => begin(today)}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <Ionicons
              name={actionable ? 'checkmark-circle-outline' : 'time-outline'}
              size={actionable ? 25 : 20}
              color={
                actionable && !check.checking && !mutation.isPending
                  ? checkInAppearance.walk.ink
                  : colors.secondaryText
              }
            />
          </Pressable>
        ) : null}
      </View>
    );
  }
  const showNext = !failed && !loading && !pending.length && next;
  return (
    <View style={styles.body}>
      <View style={styles.header}>
        <AppText
          accessibilityRole="header"
          variant="headline"
          style={styles.title}
        >
          {showNext ? t('reminders.nextOccurrence') : t('home.todayTodos')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/reminders')}
          style={({ pressed }) => [styles.all, pressed && styles.pressed]}
        >
          <AppText style={styles.link}>{t('home.allReminders')}</AppText>
          <Ionicons
            name="chevron-forward"
            size={14}
            color={colors.secondaryText}
          />
        </Pressable>
        {canWrite ? (
          <Pressable
            accessibilityLabel={t('reminders.add')}
            accessibilityRole="button"
            onPress={() => router.push('/reminders/new')}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <Ionicons name="add" size={23} color={colors.text} />
          </Pressable>
        ) : null}
      </View>
      {failed ? (
        <Pressable
          accessibilityRole="button"
          style={styles.main}
          onPress={onRetry}
        >
          <AppText style={styles.link}>
            {t('reminders.errors.load')} · {t('common.retry')}
          </AppText>
        </Pressable>
      ) : loading ? (
        <AppText style={styles.hint}>{t('common.loading')}</AppText>
      ) : pending.length ? (
        pending.slice(0, 3).map((item) => row(item, item))
      ) : next ? (
        row(next)
      ) : (
        <AppText style={styles.hint}>{t('reminders.todayEmpty')}</AppText>
      )}
      {target ? (
        <TaskCompletionModal
          petId={
            target.task_category === 'birthday' ? undefined : target.pet_id
          }
          key={target.task_id + target.scheduled_for}
          careType={target.care_type}
          title={target.title}
          visible
          isCompleting={check.checking || mutation.isPending}
          onClose={() => setSelection(null)}
          onComplete={(input) => complete(target, input)}
        />
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  body: {
    paddingLeft: homeLayout.cardPadding,
    paddingRight: 8,
    paddingTop: 3,
    paddingBottom: 10,
  },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 4 },
  title: { flex: 1, color: colors.text },
  button: {
    width: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  all: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    maxWidth: '46%',
    gap: 2,
    paddingRight: 6,
  },
  link: { color: colors.secondaryText, fontSize: 14, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  main: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 46,
    gap: 10,
    paddingVertical: 4,
    paddingRight: 8,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  stack: { flexDirection: 'column', alignItems: 'flex-start', gap: 2 },
  name: { flexShrink: 1, fontSize: 15, fontWeight: '500', color: colors.text },
  time: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    color: colors.secondaryText,
  },
  late: { color: checkInAppearance.medicine.ink },
  hint: { fontSize: 14, color: colors.secondaryText, paddingBottom: 6 },
  pressed: { opacity: 0.55 },
});

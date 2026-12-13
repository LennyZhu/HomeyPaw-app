import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { checkInAppearance } from '@/features/care/check-in-appearance';
import { homeColors } from '@/theme/home-and-tabs';
import { editorStyles } from './schedule-editor';
import type { CareTaskOccurrence } from '@/features/reminders/care-task-types';

import { formatScheduleTime } from '../calendar-date';
import { occurrenceKey } from '../schedule-reminder-return';

type Props = {
  assignedKeys: Set<string>;
  occurrences: CareTaskOccurrence[];
  onToggle: (occurrence: CareTaskOccurrence) => void;
  selectedKeys: Set<string>;
};

export function CareTaskOccurrencePicker({
  assignedKeys,
  occurrences,
  onToggle,
  selectedKeys,
}: Props) {
  const { i18n, t } = useTranslation();

  if (occurrences.length === 0) {
    return (
      <AppText style={editorStyles.message}>
        {t('schedule.form.noOccurrences')}
      </AppText>
    );
  }

  return (
    <View>
      {occurrences.map((occurrence, index) => {
        const key = occurrenceKey(occurrence);
        const assigned = assignedKeys.has(key);
        const completed = Boolean(occurrence.completion_id);
        const disabled = assigned || completed;
        const selected = selectedKeys.has(key);
        const time = formatScheduleTime(
          occurrence.scheduled_for,
          occurrence.time_zone,
          i18n.language,
        );
        return (
          <Pressable
            accessibilityLabel={t('schedule.form.occurrenceAccessibility', {
              state: assigned
                ? t('schedule.scheduled')
                : completed
                  ? t('schedule.completed')
                  : selected
                    ? t('schedule.form.selected')
                    : t('schedule.form.available'),
              time,
              title: occurrence.title,
            })}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            key={key}
            onPress={() => onToggle(occurrence)}
            style={({ pressed }) => [
              styles.row,
              index > 0 && editorStyles.divider,
              selected && styles.selectedRow,
              pressed && styles.pressed,
            ]}
          >
            <TaskSummary
              kind={occurrence.care_type}
              title={occurrence.title}
              time={time}
              status={
                disabled
                  ? t(completed ? 'schedule.completed' : 'schedule.scheduled')
                  : undefined
              }
              completed={completed}
            />
            <View
              style={[
                styles.check,
                selected && styles.selectedCheck,
                disabled && styles.unavailable,
              ]}
            >
              {selected || disabled ? (
                <Ionicons
                  accessible={false}
                  color={
                    selected
                      ? homeColors.surface
                      : completed
                        ? checkInAppearance.walk.ink
                        : homeColors.secondaryText
                  }
                  name={
                    selected
                      ? 'checkmark'
                      : completed
                        ? 'checkmark-circle'
                        : 'lock-closed-outline'
                  }
                  size={18}
                />
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TaskSummary({
  kind,
  title,
  time,
  status,
  completed,
}: {
  kind: CareTaskOccurrence['care_type'];
  title: string;
  time: string;
  status?: string | undefined;
  completed: boolean;
}) {
  const appearance = kind && kind !== 'health' ? checkInAppearance[kind] : null;
  return (
    <View style={styles.summary}>
      <View
        style={[
          styles.icon,
          { backgroundColor: appearance?.tint ?? homeColors.controlSurface },
        ]}
      >
        <MaterialCommunityIcons
          accessible={false}
          name={
            appearance?.icon ??
            (kind === 'health' ? 'heart-outline' : 'calendar-clock-outline')
          }
          color={appearance?.ink ?? homeColors.controlSecondaryText}
          size={21}
        />
      </View>
      <View style={styles.copy}>
        <AppText style={styles.title}>{title}</AppText>
        <AppText style={styles.time}>
          {time}
          {status ? (
            <AppText style={[styles.time, completed && styles.done]}>
              {' · '}
              {status}
            </AppText>
          ) : null}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 66,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  summary: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: {
    height: 36,
    width: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 3 },
  title: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
    color: homeColors.text,
  },
  time: {
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
    color: homeColors.secondaryText,
  },
  done: { color: checkInAppearance.walk.ink },
  selectedRow: { backgroundColor: checkInAppearance.walk.tint },
  pressed: { opacity: 0.65 },
  check: {
    width: 23,
    height: 23,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#BDBFBA',
  },
  selectedCheck: {
    backgroundColor: checkInAppearance.walk.ink,
    borderColor: checkInAppearance.walk.ink,
  },
  unavailable: { borderWidth: 0 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, {
  type DateTimePickerChangeEvent,
} from '@react-native-community/datetimepicker';
import { useMemo, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  ScheduleDateRow,
  editorStyles,
} from '@/features/schedule/components/schedule-editor';
import { AppText } from '@/components/app-text';
import { parseDateOnly, toDateOnly } from '@/features/pets/pet-dates';
import { homeColors } from '@/theme/home-and-tabs';
import { formatReminderDate, reminderDatePickerLocale } from '../reminder-date';

type Props = {
  date: string;
  dateLabel: string;
  onDateChange: (date: string) => void;
  onTimeChange: (time: string) => void;
  time: string;
  timeLabel: string;
};

function timeValue(value: string) {
  const [hour = '9', minute = '0'] = value.split(':');
  const date = new Date();
  date.setHours(Number(hour), Number(minute), 0, 0);
  return date;
}

export function TaskDateTimeFields({
  date,
  dateLabel,
  onDateChange,
  onTimeChange,
  time,
  timeLabel,
}: Props) {
  const { i18n } = useTranslation();
  const [androidMode, setAndroidMode] = useState<'date' | 'time' | null>(null);
  const [isDateOpen, setIsDateOpen] = useState(false);
  const selectedDate = parseDateOnly(date) ?? new Date();
  const selectedTime = useMemo(() => timeValue(time), [time]);
  const pickerLocale = reminderDatePickerLocale(i18n.language);
  const formattedDate = formatReminderDate(date, i18n.language);
  const minimumDate = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
  }, []);

  return (
    <View>
      <Pressable
        accessibilityLabel={`${dateLabel}: ${formattedDate}`}
        accessibilityRole="button"
        accessibilityState={
          Platform.OS === 'ios' ? { expanded: isDateOpen } : {}
        }
        onPress={() => {
          Keyboard.dismiss();
          if (Platform.OS === 'ios') setIsDateOpen((open) => !open);
          else setAndroidMode('date');
        }}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <ScheduleDateRow
          label={dateLabel}
          value={formattedDate}
          expanded={isDateOpen}
        />
      </Pressable>
      {Platform.OS === 'ios' && isDateOpen ? (
        <DateTimePicker
          accessibilityLabel={`${dateLabel}: ${formattedDate}`}
          display="inline"
          themeVariant="light"
          accentColor={homeColors.controlText}
          locale={pickerLocale}
          minimumDate={minimumDate}
          mode="date"
          onValueChange={(_event: DateTimePickerChangeEvent, value: Date) =>
            onDateChange(toDateOnly(value))
          }
          value={selectedDate}
        />
      ) : null}
      <View style={styles.time}>
        <Ionicons
          accessible={false}
          name="time-outline"
          size={20}
          color={homeColors.controlSecondaryText}
        />
        <AppText style={styles.label}>{timeLabel}</AppText>
        {Platform.OS === 'ios' ? (
          <DateTimePicker
            accessibilityLabel={`${timeLabel}: ${time}`}
            display="compact"
            themeVariant="light"
            accentColor={homeColors.controlText}
            locale={pickerLocale}
            mode="time"
            onValueChange={(_event: DateTimePickerChangeEvent, value: Date) =>
              onTimeChange(
                `${value.getHours().toString().padStart(2, '0')}:${value
                  .getMinutes()
                  .toString()
                  .padStart(2, '0')}`,
              )
            }
            value={selectedTime}
          />
        ) : (
          <Pressable
            accessibilityLabel={`${timeLabel}: ${time}`}
            accessibilityRole="button"
            onPress={() => setAndroidMode('time')}
            style={styles.control}
          >
            <AppText style={styles.value}>{time}</AppText>
          </Pressable>
        )}
      </View>
      {Platform.OS === 'android' && androidMode ? (
        <DateTimePicker
          accessibilityLabel={
            androidMode === 'date'
              ? `${dateLabel}: ${formattedDate}`
              : `${timeLabel}: ${time}`
          }
          display="default"
          {...(androidMode === 'date' ? { minimumDate } : {})}
          mode={androidMode}
          onDismiss={() => setAndroidMode(null)}
          onValueChange={(_event: DateTimePickerChangeEvent, value: Date) => {
            if (androidMode === 'date') {
              onDateChange(toDateOnly(value));
            } else {
              onTimeChange(
                `${value.getHours().toString().padStart(2, '0')}:${value
                  .getMinutes()
                  .toString()
                  .padStart(2, '0')}`,
              );
            }
            setAndroidMode(null);
          }}
          value={androidMode === 'date' ? selectedDate : selectedTime}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  time: {
    ...editorStyles.divider,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  label: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    color: homeColors.secondaryText,
  },
  control: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  value: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
    color: homeColors.text,
    flexShrink: 1,
  },
  pressed: { opacity: 0.62 },
});

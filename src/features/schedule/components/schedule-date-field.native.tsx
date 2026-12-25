import DateTimePicker, {
  type DateTimePickerChangeEvent,
} from '@react-native-community/datetimepicker';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { homeColors } from '@/theme/home-and-tabs';
import { ScheduleDateRow } from './schedule-editor';

import {
  calendarDatePickerLocale,
  formatCalendarDate,
  parseCalendarDate,
  toCalendarDate,
} from '../calendar-date';

type Props = {
  error?: string | undefined;
  label: string;
  onChange: (value: string) => void;
  value: string;
};

function localDate(value: string) {
  const parts = parseCalendarDate(value);
  return parts
    ? new Date(parts.year, parts.month - 1, parts.day, 12)
    : new Date();
}

export function ScheduleDateField({ error, label, onChange, value }: Props) {
  const { i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const selectedDate = localDate(value);
  const formattedDate = formatCalendarDate(value, i18n.language);
  const minimumDate = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
  }, []);

  const handleChange = (_event: DateTimePickerChangeEvent, date: Date) => {
    if (Platform.OS === 'android') setIsOpen(false);
    onChange(
      toCalendarDate(date.getFullYear(), date.getMonth() + 1, date.getDate()),
    );
  };

  return (
    <View>
      <Pressable
        accessibilityLabel={`${label}: ${formattedDate}`}
        accessibilityRole="button"
        accessibilityState={
          Platform.OS === 'ios' ? { expanded: isOpen } : undefined
        }
        onPress={() =>
          setIsOpen((open) => (Platform.OS === 'ios' ? !open : true))
        }
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        <ScheduleDateRow
          label={label}
          value={formattedDate}
          expanded={isOpen}
        />
      </Pressable>
      {Platform.OS === 'ios' && isOpen ? (
        <DateTimePicker
          accessibilityLabel={`${label}: ${formattedDate}`}
          display="inline"
          themeVariant="light"
          accentColor={homeColors.controlText}
          locale={calendarDatePickerLocale(i18n.language)}
          minimumDate={minimumDate}
          mode="date"
          onValueChange={handleChange}
          value={selectedDate}
        />
      ) : null}
      {Platform.OS === 'android' && isOpen ? (
        <DateTimePicker
          display="default"
          minimumDate={minimumDate}
          mode="date"
          onDismiss={() => setIsOpen(false)}
          onValueChange={handleChange}
          value={selectedDate}
        />
      ) : null}
      {error ? (
        <AppText style={styles.error} variant="footnote">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  error: { color: homeColors.danger, paddingHorizontal: 16, paddingBottom: 10 },
  pressed: { opacity: 0.62 },
});

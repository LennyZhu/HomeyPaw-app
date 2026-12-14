import DateTimePicker, {
  type DateTimePickerChangeEvent,
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import {
  actualCareTimeFromFields,
  careTimeFields,
} from '@/features/schedule/care-completion-time';
import { lightColors, radius, spacing } from '@/theme';

import { homeColors } from '@/theme/home-and-tabs';

type Props = {
  checkIn?: boolean;
  error?: string | undefined;
  timeZone?: string | undefined;
  allowFutureMinutes?: number | undefined;
  label: string;
  onChange: (value: string) => void;
  value: string;
};

export function CareDateTimeField({
  checkIn = false,
  error,
  label,
  onChange,
  value,
  timeZone,
  allowFutureMinutes = 5,
}: Props) {
  const { i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [androidMode, setAndroidMode] = useState<'date' | 'time'>('date');
  const [maximumDate, setMaximumDate] = useState(
    () => new Date(Date.now() + allowFutureMinutes * 60_000),
  );
  const selectedDate = Number.isFinite(Date.parse(value))
    ? new Date(value)
    : new Date();

  const handleChange = (_event: DateTimePickerChangeEvent, date: Date) => {
    if (Platform.OS === 'android' && androidMode === 'date') {
      const next = new Date(selectedDate);
      if (timeZone) {
        onChange(
          actualCareTimeFromFields(
            careTimeFields(date, timeZone).date,
            careTimeFields(selectedDate, timeZone).time,
            timeZone,
          ) ?? '',
        );
      } else {
        next.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
        onChange(next.toISOString());
      }
      setAndroidMode('time');
      return;
    }
    if (Platform.OS === 'android' && timeZone) {
      onChange(
        actualCareTimeFromFields(
          careTimeFields(selectedDate, timeZone).date,
          careTimeFields(date, timeZone).time,
          timeZone,
        ) ?? '',
      );
    } else {
      onChange(date.toISOString());
    }
    if (Platform.OS === 'android') {
      setAndroidMode('date');
      setIsOpen(false);
    }
  };

  const formatted = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(selectedDate);
  return (
    <View style={styles.field}>
      {!checkIn ? <AppText variant="subheadline">{label}</AppText> : null}
      <Pressable
        accessibilityLabel={label}
        accessibilityValue={{ text: formatted }}
        accessibilityState={{ expanded: isOpen }}
        accessibilityRole="button"
        onPress={() => {
          setMaximumDate(new Date(Date.now() + allowFutureMinutes * 60_000));
          setAndroidMode('date');
          setIsOpen((open) => !open);
        }}
        style={({ pressed }) => [
          checkIn ? styles.inline : styles.control,
          error && styles.controlError,
          pressed && styles.pressed,
        ]}
      >
        {checkIn ? <AppText style={styles.title}>{label}</AppText> : null}
        <AppText style={checkIn && styles.value}>{formatted}</AppText>
      </Pressable>
      {isOpen ? (
        <DateTimePicker
          {...(Platform.OS === 'ios' ? { locale: i18n.language } : {})}
          display={Platform.OS === 'ios' ? 'compact' : 'default'}
          maximumDate={maximumDate}
          {...(timeZone ? { timeZoneName: timeZone } : {})}
          mode={Platform.OS === 'ios' ? 'datetime' : androidMode}
          onDismiss={() => {
            setAndroidMode('date');
            setIsOpen(false);
          }}
          onValueChange={handleChange}
          value={selectedDate}
        />
      ) : null}
      {error ? (
        <AppText tone="error" variant="footnote">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 6,
    minHeight: 44,
  },
  title: {
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 21,
    color: homeColors.text,
  },
  value: {
    fontSize: 15,
    lineHeight: 21,
    color: homeColors.controlText,
    backgroundColor: homeColors.controlSurface,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    overflow: 'hidden',
    maxWidth: '100%',
  },
  field: { gap: spacing.sm },
  control: {
    minHeight: 50,
    justifyContent: 'center',
    backgroundColor: lightColors.surface,
    borderColor: lightColors.border,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
  },
  controlError: { borderColor: lightColors.error },
  pressed: { opacity: 0.62 },
});

import DateTimePicker, {
  type DateTimePickerChangeEvent,
} from '@react-native-community/datetimepicker';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { homeColors } from '@/theme/home-and-tabs';
import { AppText } from '@/components/app-text';
import {
  formatDateOnly,
  parseDateOnly,
  toDateOnly,
} from '@/features/pets/pet-dates';
import { lightColors, radius, spacing } from '@/theme';

type Props = {
  inline?: boolean;
  label: string;
  onChange: (value: string) => void;
  value: string;
};

export function JournalDateField({
  inline = false,
  label,
  onChange,
  value,
}: Props) {
  const { i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const selectedDate = parseDateOnly(value) ?? new Date();
  const maximumDate = useMemo(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  }, []);
  const handleChange = (_event: DateTimePickerChangeEvent, date: Date) => {
    onChange(toDateOnly(date));
    if (Platform.OS === 'android') setIsOpen(false);
  };

  return (
    <View style={inline ? styles.inline : styles.field}>
      <AppText
        variant="subheadline"
        style={inline ? styles.inlineLabel : styles.columnLabel}
      >
        {label}
      </AppText>
      {Platform.OS === 'ios' ? (
        <DateTimePicker
          accessibilityLabel={label}
          locale={i18n.language}
          style={inline ? undefined : styles.columnPicker}
          {...(inline
            ? {
                themeVariant: 'light' as const,
                accentColor: homeColors.controlText,
              }
            : {})}
          display="compact"
          maximumDate={maximumDate}
          mode="date"
          onValueChange={handleChange}
          value={selectedDate}
        />
      ) : (
        <Pressable
          accessibilityLabel={label}
          accessibilityRole="button"
          onPress={() => setIsOpen(true)}
          style={({ pressed }) => [
            styles.control,
            inline && styles.inlineControl,
            pressed && styles.pressed,
          ]}
        >
          <AppText>{formatDateOnly(value, i18n.language)}</AppText>
        </Pressable>
      )}
      {Platform.OS === 'android' && isOpen ? (
        <DateTimePicker
          display="default"
          maximumDate={maximumDate}
          mode="date"
          onDismiss={() => setIsOpen(false)}
          onValueChange={handleChange}
          value={selectedDate}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  inline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 6,
  },
  inlineLabel: { color: homeColors.text, flexShrink: 1 },
  columnLabel: {
    color: homeColors.secondaryText,
    textAlign: 'center',
    fontSize: 13,
  },
  // Compact iOS pickers include horizontal insets around the visible date.
  columnPicker: { marginHorizontal: -8 },
  field: { gap: 4, alignItems: 'center' },
  inlineControl: { borderWidth: 0, paddingHorizontal: 0 },
  control: {
    minHeight: 48,
    justifyContent: 'center',
    backgroundColor: lightColors.surface,
    borderColor: lightColors.border,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
  },
  pressed: { opacity: 0.62 },
});

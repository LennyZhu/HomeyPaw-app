import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, {
  type DateTimePickerChangeEvent,
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { homeColors } from '@/theme/home-and-tabs';
import { AppText } from '@/components/app-text';
import { lightColors, radius, spacing } from '@/theme';

import { formatDateOnly, parseDateOnly, toDateOnly } from '../pet-dates';

type PetDateFieldProps = {
  compact?: boolean;
  label: string;
  onChange: (value: string) => void;
  value: string;
  error?: string | undefined;
};

export function PetDateField({
  compact = false,
  label,
  onChange,
  value,
  error,
}: PetDateFieldProps) {
  const { i18n, t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const selectedDate = parseDateOnly(value) ?? new Date();

  const handleValueChange = (_event: DateTimePickerChangeEvent, date: Date) => {
    if (Platform.OS === 'android') {
      setIsOpen(false);
    }

    onChange(toDateOnly(date));
  };

  const displayDate =
    formatDateOnly(value, i18n.language) ?? t('pets.form.selectDate');
  return (
    <View style={compact ? styles.compact : styles.field}>
      {compact ? (
        <View style={styles.dateRow}>
          <Pressable
            accessibilityLabel={label}
            accessibilityValue={{ text: displayDate }}
            accessibilityState={{ expanded: isOpen }}
            accessibilityRole="button"
            onPress={() => {
              Keyboard.dismiss();
              setIsOpen((open) => !open);
            }}
            style={({ pressed }) => [
              styles.dateButton,
              pressed && styles.pressed,
            ]}
          >
            <AppText style={styles.label}>{label}</AppText>
            <AppText style={[styles.date, value ? styles.selected : null]}>
              {displayDate}
            </AppText>
          </Pressable>
          {value ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label + ' · ' + t('pets.form.clearDate')}
              onPress={() => {
                onChange('');
                setIsOpen(false);
              }}
              style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
            >
              <Ionicons
                accessible={false}
                name="close-circle-outline"
                color={homeColors.secondaryText}
                size={19}
              />
            </Pressable>
          ) : null}
        </View>
      ) : (
        <>
          <AppText variant="subheadline">{label}</AppText>
          <Pressable
            accessibilityLabel={label}
            accessibilityRole="button"
            onPress={() => setIsOpen((open) => !open)}
            style={({ pressed }) => [
              styles.control,
              error && styles.controlError,
              pressed && styles.pressed,
            ]}
          >
            <AppText tone={value ? 'primary' : 'tertiary'}>
              {displayDate}
            </AppText>
          </Pressable>
          {value ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onChange('')}
              style={styles.clearButton}
            >
              <AppText tone="brand" variant="footnote">
                {t('pets.form.clearDate')}
              </AppText>
            </Pressable>
          ) : null}
        </>
      )}
      {isOpen ? (
        <DateTimePicker
          {...(Platform.OS === 'ios' ? { locale: i18n.language } : {})}
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          {...(compact && Platform.OS === 'ios'
            ? {
                themeVariant: 'light' as const,
                accentColor: homeColors.controlText,
              }
            : {})}
          maximumDate={new Date()}
          mode="date"
          onDismiss={() => setIsOpen(false)}
          onValueChange={handleValueChange}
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
  compact: { paddingVertical: 5 },
  dateRow: { flexDirection: 'row', alignItems: 'center' },
  dateButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    paddingVertical: 6,
  },
  label: { fontSize: 15, color: homeColors.controlSecondaryText },
  date: {
    fontSize: 16,
    color: homeColors.secondaryText,
    flexShrink: 1,
    marginLeft: 'auto',
  },
  selected: { color: homeColors.text },
  clear: {
    width: 44,
    minHeight: 44,
    marginRight: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: {
    gap: spacing.sm,
  },
  control: {
    minHeight: 50,
    justifyContent: 'center',
    backgroundColor: lightColors.surface,
    borderColor: lightColors.border,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
  },
  controlError: {
    borderColor: lightColors.error,
  },
  clearButton: {
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs,
  },
  pressed: {
    opacity: 0.62,
  },
});

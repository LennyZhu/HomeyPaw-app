import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import {
  actualCareTimeFromFields,
  careTimeFields,
} from '@/features/schedule/care-completion-time';
import { lightColors, radius, spacing, typography } from '@/theme';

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

function toLocalInputValue(value: string, timeZone?: string) {
  const date = Number.isFinite(Date.parse(value))
    ? new Date(value)
    : new Date();
  if (timeZone) {
    const fields = careTimeFields(date, timeZone);
    return `${fields.date}T${fields.time}`;
  }
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function CareDateTimeField({
  checkIn = false,
  error,
  label,
  onChange,
  value,
  timeZone,
}: Props) {
  const [draft, setDraft] = useState(() => toLocalInputValue(value, timeZone));

  return (
    <View style={styles.field}>
      <AppText
        style={checkIn && { color: homeColors.text }}
        variant="subheadline"
      >
        {label}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        onBlur={() => {
          if (timeZone) {
            const [day = '', time = ''] = draft.split(/[T ]/u);
            onChange(actualCareTimeFromFields(day, time, timeZone) ?? '');
            return;
          }
          const date = new Date(draft);
          if (Number.isFinite(date.getTime())) {
            onChange(date.toISOString());
          } else {
            setDraft(toLocalInputValue(value, timeZone));
          }
        }}
        onChangeText={setDraft}
        placeholder="YYYY-MM-DD HH:mm"
        placeholderTextColor={lightColors.textTertiary}
        style={[
          styles.input,
          checkIn && {
            color: homeColors.text,
            backgroundColor: homeColors.controlSurface,
            borderColor: 'transparent',
          },
          error && styles.inputError,
        ]}
        value={draft}
      />
      {error ? (
        <AppText tone="error" variant="footnote">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  input: {
    minHeight: 50,
    backgroundColor: lightColors.surface,
    borderColor: lightColors.border,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    color: lightColors.textPrimary,
    paddingHorizontal: spacing.lg,
    ...typography.body,
  },
  inputError: { borderColor: lightColors.error },
});

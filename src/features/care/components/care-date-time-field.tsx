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
  editable?: boolean;
  updateWhileTyping?: boolean;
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
  editable = true,
  updateWhileTyping = false,
  checkIn = false,
  error,
  label,
  onChange,
  value,
  timeZone,
}: Props) {
  const [draft, setDraft] = useState(() => toLocalInputValue(value, timeZone));

  function updateTime(text: string) {
    const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})$/u.exec(text);
    if (!match) return onChange('');
    const [, day, time] = match;
    if (timeZone) {
      return onChange(actualCareTimeFromFields(day!, time!, timeZone) ?? '');
    }
    // Reject invalid calendar dates and local times rolled forward by Date.
    const local = `${day}T${time}`;
    const date = new Date(local);
    onChange(
      Number.isFinite(date.getTime()) &&
        toLocalInputValue(date.toISOString()) === local
        ? date.toISOString()
        : '',
    );
  }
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
        editable={editable}
        onBlur={() => {
          if (!updateWhileTyping) updateTime(draft);
        }}
        onChangeText={(text) => {
          setDraft(text);
          if (updateWhileTyping) updateTime(text);
        }}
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

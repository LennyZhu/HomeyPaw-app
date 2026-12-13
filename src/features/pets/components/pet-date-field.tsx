import { StyleSheet, TextInput, View } from 'react-native';

import { homeColors } from '@/theme/home-and-tabs';
import { AppText } from '@/components/app-text';
import { lightColors, radius, spacing, typography } from '@/theme';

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
  return (
    <View style={compact ? styles.compact : styles.field}>
      <AppText style={compact && styles.label} variant="subheadline">
        {label}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={onChange}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={
          compact ? homeColors.secondaryText : lightColors.textTertiary
        }
        style={[
          compact ? styles.compactInput : styles.input,
          error && styles.inputError,
        ]}
        value={value}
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
  compact: { paddingVertical: 6 },
  label: { color: homeColors.controlSecondaryText },
  compactInput: { minHeight: 44, fontSize: 16, color: homeColors.text },
  field: {
    gap: spacing.sm,
  },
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
  inputError: {
    borderColor: lightColors.error,
  },
});

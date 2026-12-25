import { StyleSheet, TextInput, View } from 'react-native';

import { homeColors } from '@/theme/home-and-tabs';
import { AppText } from '@/components/app-text';
import { lightColors, radius, spacing, typography } from '@/theme';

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
  return (
    <View style={inline ? styles.inline : styles.field}>
      <AppText variant="subheadline" style={inline && styles.inlineLabel}>
        {label}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        inputMode="numeric"
        maxLength={10}
        onChangeText={onChange}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={lightColors.textTertiary}
        style={[styles.control, inline && styles.inlineControl]}
        value={value}
      />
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
  field: { gap: spacing.sm },
  inlineControl: {
    borderWidth: 0,
    paddingHorizontal: 0,
    textAlign: 'right',
    fontSize: 15,
    color: homeColors.secondaryText,
  },
  control: {
    minHeight: 48,
    color: lightColors.textPrimary,
    backgroundColor: lightColors.surface,
    borderColor: lightColors.border,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    ...typography.body,
  },
});

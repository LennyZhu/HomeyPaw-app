import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { spacing, typography } from '@/theme';
import { homeColors } from '@/theme/home-and-tabs';

type Props = {
  error?: string | undefined;
  label: string;
  onChange: (value: string) => void;
  value: string;
};

export function ScheduleDateField({ error, label, onChange, value }: Props) {
  return (
    <View style={styles.field}>
      <AppText variant="subheadline">{label}</AppText>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={onChange}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={homeColors.secondaryText}
        style={[styles.input, error && styles.inputError]}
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
  field: { padding: spacing.md, gap: spacing.xs },
  input: {
    minHeight: 50,
    color: homeColors.text,
    ...typography.body,
  },
  inputError: { color: homeColors.danger },
});

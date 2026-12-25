import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { homeColors } from '@/theme/home-and-tabs';

type Props = {
  minimumDate: string;
  error?: string | undefined;
  label: string;
  onChange: (value: string) => void;
  value: string;
};

export function TaskEndDateField({ error, label, onChange, value }: Props) {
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
  field: { paddingHorizontal: 16, paddingBottom: 12, gap: 4 },
  input: {
    minHeight: 44,
    fontSize: 16,
    color: homeColors.text,
    backgroundColor: homeColors.controlSurface,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  inputError: { color: homeColors.danger },
});

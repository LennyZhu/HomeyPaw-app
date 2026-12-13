import Ionicons from '@expo/vector-icons/Ionicons';
import { forwardRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TextInputProps } from 'react-native';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { homeColors as colors } from '@/theme/home-and-tabs';
import { lightColors, radius, spacing, typography } from '@/theme';

type AuthFieldProps = TextInputProps & {
  grouped?: boolean;
  label: string;
  error?: string | undefined;
  secureToggleLabel?: string | undefined;
};

export const AuthField = forwardRef<TextInput, AuthFieldProps>(
  function AuthField(
    {
      grouped = false,
      error,
      label,
      secureTextEntry,
      secureToggleLabel,
      style,
      onFocus,
      onBlur,
      ...props
    },
    ref,
  ) {
    const { t } = useTranslation();
    const [isSecure, setIsSecure] = useState(Boolean(secureTextEntry));
    const hasSecureToggle = Boolean(secureTextEntry && secureToggleLabel);

    const [focused, setFocused] = useState(false);
    return (
      <View style={grouped ? styles.groupRow : styles.field}>
        <AppText
          variant="subheadline"
          style={
            grouped && [
              styles.label,
              focused && styles.focused,
              Boolean(error) && styles.error,
            ]
          }
        >
          {label}
        </AppText>
        <View
          style={
            grouped
              ? styles.entry
              : [styles.inputWrap, error && styles.inputWrapError]
          }
        >
          <TextInput
            accessibilityLabel={label}
            autoCapitalize="none"
            placeholderTextColor={
              grouped ? colors.secondaryText : lightColors.textTertiary
            }
            onFocus={(event) => {
              if (grouped) setFocused(true);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              if (grouped) setFocused(false);
              onBlur?.(event);
            }}
            ref={ref}
            secureTextEntry={hasSecureToggle ? isSecure : secureTextEntry}
            selectionColor={grouped ? colors.controlText : lightColors.primary}
            style={[grouped ? styles.groupInput : styles.input, style]}
            {...props}
          />
          {hasSecureToggle ? (
            <Pressable
              accessibilityLabel={
                grouped
                  ? t(
                      isSecure
                        ? 'auth.fields.showField'
                        : 'auth.fields.hideField',
                      { field: label },
                    )
                  : secureToggleLabel
              }
              accessibilityRole="button"
              hitSlop={grouped ? 0 : 8}
              onPress={() => setIsSecure((value) => !value)}
              style={styles.eyeButton}
            >
              <Ionicons
                color={
                  grouped
                    ? colors.controlSecondaryText
                    : lightColors.textSecondary
                }
                name={isSecure ? 'eye-outline' : 'eye-off-outline'}
                size={21}
              />
            </Pressable>
          ) : null}
        </View>
        {error ? (
          <AppText
            accessibilityLiveRegion="polite"
            style={grouped && [styles.error, styles.errorMessage]}
            tone="error"
            variant="footnote"
          >
            {error}
          </AppText>
        ) : null}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  groupRow: {
    borderRadius: 16,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  label: {
    color: colors.controlSecondaryText,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  focused: { color: colors.text, fontWeight: '700' },
  entry: { flexDirection: 'row', alignItems: 'center' },
  groupInput: {
    color: colors.text,
    fontSize: 16,
    flex: 1,
    minHeight: 44,
    paddingVertical: 6,
    paddingHorizontal: 0,
  },
  error: { color: colors.danger },
  errorMessage: { paddingBottom: 8 },
  field: {
    gap: spacing.sm,
  },
  inputWrap: {
    minHeight: 52,
    alignItems: 'center',
    backgroundColor: lightColors.surface,
    borderColor: lightColors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
  },
  inputWrapError: {
    borderColor: lightColors.error,
  },
  input: {
    ...typography.body,
    color: lightColors.textPrimary,
    flex: 1,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  eyeButton: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.xs,
  },
});

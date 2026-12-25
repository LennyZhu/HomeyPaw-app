import Ionicons from '@expo/vector-icons/Ionicons';
import { forwardRef, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TextInputProps } from 'react-native';
import {
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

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
    const { t, i18n } = useTranslation();
    const { fontScale } = useWindowDimensions();
    const inputRef = useRef<TextInput>(null);
    const attachInput = useCallback(
      (input: TextInput | null) => {
        inputRef.current = input;
        if (typeof ref === 'function') ref(input);
        else if (ref) ref.current = input;
      },
      [ref],
    );
    const hasSecureToggle = Boolean(secureTextEntry && secureToggleLabel);
    const english = i18n.resolvedLanguage?.startsWith('en');
    const inputBasis =
      (hasSecureToggle ? 44 : 0) + (props.placeholder ? 116 : 84) * fontScale;
    const [isSecure, setIsSecure] = useState(Boolean(secureTextEntry));

    const [focused, setFocused] = useState(false);
    return (
      <View style={grouped ? styles.groupRow : styles.field}>
        {!grouped ? <AppText variant="subheadline">{label}</AppText> : null}
        <View style={grouped && styles.inlineRow}>
          {grouped ? (
            <Pressable
              accessible={false}
              onPress={() => inputRef.current?.focus()}
              style={[
                styles.labelTarget,
                { flexBasis: (english ? 124 : 64) * fontScale },
              ]}
            >
              <AppText
                accessible={false}
                variant="subheadline"
                style={[
                  styles.label,
                  focused && styles.focused,
                  Boolean(error) && styles.error,
                ]}
              >
                {label}
              </AppText>
            </Pressable>
          ) : null}
          <View
            style={
              grouped
                ? [styles.entry, { flexBasis: inputBasis }]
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
              ref={grouped ? attachInput : ref}
              secureTextEntry={hasSecureToggle ? isSecure : secureTextEntry}
              selectionColor={
                grouped ? colors.controlText : lightColors.primary
              }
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
                style={[styles.eyeButton, grouped && styles.inlineEye]}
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
    paddingVertical: 5,
  },
  inlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
  },
  labelTarget: {
    minHeight: 44,
    justifyContent: 'center',
    flexShrink: 1,
    maxWidth: '100%',
  },
  label: {
    color: colors.controlSecondaryText,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
  },
  focused: { color: colors.text },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    flexShrink: 1,
    maxWidth: '100%',
  },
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
  inlineEye: { marginRight: 0 },
  eyeButton: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.xs,
  },
});

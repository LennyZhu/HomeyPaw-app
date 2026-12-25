import { LastCare } from '@/features/care/components/last-care';
import Ionicons from '@expo/vector-icons/Ionicons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, type ReactElement } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { lightColors, radius, spacing, typography } from '@/theme';
import { homeColors } from '@/theme/home-and-tabs';
import type { CareType, HealthObservationType } from '@/types/database';

import { createCareFormSchema, type CareFormValues } from '../care-schema';
import { careTypeIcons } from '../care-types';
import { CareDateTimeField } from './care-date-time-field';

type Props = {
  newCarePetId?: string;
  checkInHeader?: ReactElement;
  careType: CareType;
  timeZone?: string | undefined;
  allowFutureMinutes?: number | undefined;
  healthSubtype?: HealthObservationType | null;
  initialValues: CareFormValues;
  onSubmit: (values: CareFormValues) => Promise<void>;
  petName: string;
  submitError?: string | null;
  submitLabel: string;
};

const durationShortcuts = [15, 30, 45, 60];

export function CareForm({
  newCarePetId,
  checkInHeader,
  careType,
  timeZone,
  allowFutureMinutes,
  healthSubtype,
  initialValues,
  onSubmit,
  petName,
  submitError,
  submitLabel,
}: Props) {
  const checkIn = Boolean(checkInHeader);
  const { t } = useTranslation();
  const schema = useMemo(
    () => createCareFormSchema(t, careType, allowFutureMinutes),
    [careType, t, allowFutureMinutes],
  );
  const {
    control,
    formState: { isSubmitting },
    handleSubmit,
    reset,
  } = useForm<CareFormValues>({
    defaultValues: initialValues,
    resolver: zodResolver(schema),
  });

  useEffect(() => reset(initialValues), [initialValues, reset]);
  const submit = handleSubmit(onSubmit);

  return (
    <View style={styles.form}>
      <View style={checkIn ? styles.record : styles.form}>
        {checkInHeader ?? (
          <View style={styles.summary}>
            <View style={styles.icon}>
              <Ionicons
                color={lightColors.secondary}
                name={careTypeIcons[careType]}
                size={28}
              />
            </View>
            <View style={styles.summaryCopy}>
              <AppText variant="title2">
                {careType === 'health' && healthSubtype
                  ? t('care.health.titleWithSubtype', {
                      subtype: t(`care.health.subtypes.${healthSubtype}`),
                    })
                  : t(`care.types.${careType}`)}
              </AppText>
              <AppText tone="secondary" variant="footnote">
                {petName}
              </AppText>
            </View>
          </View>
        )}
        {!checkIn && submitError ? (
          <AppText tone="error">{submitError}</AppText>
        ) : null}

        <Controller
          control={control}
          name="occurredAt"
          render={({ field, fieldState }) => (
            <>
              {newCarePetId && careType !== 'other' ? (
                <LastCare
                  petId={newCarePetId}
                  type={careType}
                  subtype={healthSubtype}
                  occurredAt={field.value}
                />
              ) : null}
              <CareDateTimeField
                updateWhileTyping
                checkIn={checkIn}
                timeZone={timeZone}
                allowFutureMinutes={allowFutureMinutes}
                error={fieldState.error?.message}
                label={t('care.fields.occurredAt')}
                onChange={field.onChange}
                value={field.value}
              />
            </>
          )}
        />

        {careType === 'walk' ? (
          <Controller
            control={control}
            name="durationMinutes"
            render={({ field, fieldState }) => (
              <View style={styles.field}>
                <AppText style={checkIn && styles.label} variant="subheadline">
                  {t('care.fields.duration')}
                </AppText>
                <View style={styles.shortcuts}>
                  {durationShortcuts.map((minutes) => (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: field.value === String(minutes),
                      }}
                      key={minutes}
                      onPress={() => field.onChange(String(minutes))}
                      style={({ pressed }) => [
                        checkIn ? styles.minute : styles.shortcut,
                        field.value === String(minutes) &&
                          (checkIn
                            ? styles.selectedMinute
                            : styles.shortcutSelected),
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppText
                        style={
                          checkIn && {
                            color:
                              field.value === String(minutes)
                                ? homeColors.surface
                                : homeColors.controlText,
                            textAlign: 'center',
                            fontWeight: '500',
                          }
                        }
                        tone={
                          field.value === String(minutes)
                            ? 'brand'
                            : 'secondary'
                        }
                        variant="footnote"
                      >
                        {t('care.durationMinutes', { count: minutes })}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  accessibilityLabel={t('care.fields.duration')}
                  keyboardType="number-pad"
                  onBlur={field.onBlur}
                  onChangeText={field.onChange}
                  placeholder={t('care.form.durationPlaceholder')}
                  placeholderTextColor={
                    checkIn
                      ? homeColors.secondaryText
                      : lightColors.textTertiary
                  }
                  style={[
                    styles.input,
                    checkIn && styles.checkInput,
                    fieldState.error && styles.inputError,
                  ]}
                  value={field.value}
                />
                {fieldState.error ? (
                  <AppText tone="error" variant="footnote">
                    {fieldState.error.message}
                  </AppText>
                ) : null}
              </View>
            )}
          />
        ) : null}

        <Controller
          control={control}
          name="note"
          render={({ field, fieldState }) => (
            <View style={styles.field}>
              <View style={[styles.labelRow, checkIn && styles.wrap]}>
                <AppText style={checkIn && styles.label} variant="subheadline">
                  {t('care.fields.note')}
                </AppText>
                <AppText
                  style={checkIn && styles.hint}
                  tone="tertiary"
                  variant="footnote"
                >
                  {careType === 'other'
                    ? t('care.form.required')
                    : t('care.form.optional')}
                </AppText>
              </View>
              <TextInput
                accessibilityLabel={t('care.fields.note')}
                maxLength={500}
                multiline
                onBlur={field.onBlur}
                onChangeText={field.onChange}
                placeholder={t('care.form.notePlaceholder')}
                placeholderTextColor={
                  checkIn ? homeColors.secondaryText : lightColors.textTertiary
                }
                style={[
                  styles.input,
                  styles.noteInput,
                  checkIn && styles.checkInput,
                  checkIn && styles.note,
                  checkIn && careType === 'other' && styles.requiredNote,
                  fieldState.error && styles.inputError,
                ]}
                textAlignVertical="top"
                value={field.value}
              />
              {fieldState.error ? (
                <AppText tone="error" variant="footnote">
                  {fieldState.error.message}
                </AppText>
              ) : null}
            </View>
          )}
        />
      </View>
      {checkIn && submitError ? (
        <AppText accessibilityRole="alert" tone="error">
          {submitError}
        </AppText>
      ) : null}
      <AppButton
        style={checkIn && styles.save}
        label={submitLabel}
        loading={isSubmitting}
        onPress={() => void submit()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.xl },
  record: {
    backgroundColor: homeColors.surface,
    borderRadius: 20,
    padding: 18,
    gap: 14,
  },
  label: {
    color: homeColors.text,
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 21,
  },
  wrap: { flexWrap: 'wrap', gap: 6 },
  hint: { color: homeColors.secondaryText },
  minute: {
    minHeight: 44,
    flexBasis: '45%',
    maxWidth: '100%',
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 9,
    paddingVertical: 6,
    backgroundColor: homeColors.controlSurface,
    borderRadius: 12,
  },
  selectedMinute: { backgroundColor: homeColors.controlText },
  checkInput: {
    backgroundColor: homeColors.background,
    borderColor: 'transparent',
    borderRadius: 12,
    color: homeColors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  note: {
    minHeight: 68,
    backgroundColor: homeColors.surface,
    paddingHorizontal: 0,
    paddingTop: 2,
  },
  requiredNote: { minHeight: 108 },
  save: { backgroundColor: homeColors.controlText, minHeight: 50 },
  summary: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  summaryCopy: { flex: 1, gap: spacing.xxs },
  icon: {
    width: 56,
    height: 56,
    alignItems: 'center',
    backgroundColor: lightColors.secondarySoft,
    borderRadius: radius.full,
    justifyContent: 'center',
  },
  field: { gap: spacing.sm },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between' },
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
  noteInput: { minHeight: 112, paddingTop: spacing.md },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  shortcut: {
    minHeight: 40,
    justifyContent: 'center',
    backgroundColor: lightColors.surface,
    borderColor: lightColors.border,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
  },
  shortcutSelected: {
    backgroundColor: lightColors.primarySoft,
    borderColor: lightColors.primary,
  },
  pressed: { opacity: 0.62 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useRef } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  Keyboard,
  Pressable,
  type ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  ScheduleEditor,
  editorStyles,
} from '@/features/schedule/components/schedule-editor';
import { AppText } from '@/components/app-text';
import { checkInAppearance } from '@/features/care/check-in-appearance';
import { PetAvatar } from '@/features/pets/components/pet-avatar';
import {
  homeColors as colors,
  journalAvatarColors,
} from '@/theme/home-and-tabs';
import type { CareTaskScheduleType } from '@/types/database';

import {
  createCareTaskFormSchema,
  type CareTaskFormValues,
  type CareTaskKind,
} from '../care-task-schema';
import { toggleCareTaskWeekDay } from '../care-task-recurrence';
import { ReminderChoice } from './reminder-choice';
import { TaskEndDateField } from './task-end-date-field';
import { TaskDateTimeFields } from './task-date-time-fields';

type Props = {
  initialValues: CareTaskFormValues;
  onSubmit: (values: CareTaskFormValues) => Promise<void>;
  submitError?: string | null;
  title: string;
  subtitle: string;
  pet: { name: string; avatar_path: string | null } | null;
  onSwitchPet?: () => void;
  onBack: () => void;
  timeZone: string;
};

const taskKinds: CareTaskKind[] = [
  'feeding',
  'walk',
  'medicine',
  'bath',
  'grooming',
  'custom',
];
const scheduleTypes: CareTaskScheduleType[] = [
  'once',
  'daily',
  'weekly',
  'monthly',
  'yearly',
];
const weekDays = [1, 2, 3, 4, 5, 6, 7];

export function CareTaskForm({
  initialValues,
  onSubmit,
  submitError,
  title,
  subtitle,
  pet,
  onSwitchPet,
  onBack,
  timeZone,
}: Props) {
  const { t } = useTranslation();
  const scrollRef = useRef<ScrollView>(null);
  const scheduleTop = useRef(0);
  const { width, fontScale } = useWindowDimensions();
  const wrapDays = (width - 56) / 7 < 44 * fontScale;
  const schema = useMemo(
    () => createCareTaskFormSchema(t, timeZone),
    [t, timeZone],
  );
  const {
    control,
    formState: { errors, isSubmitting },
    handleSubmit,
    getValues,
    reset,
    setValue,
  } = useForm<CareTaskFormValues>({
    defaultValues: initialValues,
    resolver: zodResolver(schema),
  });
  const scheduleType = useWatch({ control, name: 'scheduleType' });
  const endMode = useWatch({ control, name: 'endMode' });
  const category = useWatch({ control, name: 'category' });
  const date = useWatch({ control, name: 'date' });
  const isLeapDay = scheduleType === 'yearly' && date.endsWith('-02-29');
  const visibleScheduleTypes: CareTaskScheduleType[] =
    category === 'birthday' ? ['yearly'] : scheduleTypes;
  const previousStandardCareType = useRef<CareTaskKind>(
    initialValues.category === 'standard' ? initialValues.careType : 'feeding',
  );

  useEffect(() => {
    reset(initialValues);
    previousStandardCareType.current =
      initialValues.category === 'standard'
        ? initialValues.careType
        : 'feeding';
  }, [initialValues, reset]);
  const submit = () =>
    handleSubmit(
      (values) =>
        onSubmit(
          values.category === 'birthday'
            ? { ...values, careType: 'custom', scheduleType: 'yearly' }
            : values,
        ),
      (invalid) => {
        if (invalid.title || invalid.note) return;
        Keyboard.dismiss();
        scrollRef.current?.scrollTo({ y: scheduleTop.current, animated: true });
      },
    )();

  return (
    <ScheduleEditor
      scrollRef={scrollRef}
      title={title}
      onBack={onBack}
      onSave={() => void submit()}
      loading={isSubmitting}
      error={submitError ?? null}
    >
      <View style={styles.identity}>
        {pet ? (
          <Pressable
            accessible={Boolean(onSwitchPet)}
            disabled={!onSwitchPet}
            accessibilityRole={onSwitchPet ? 'button' : undefined}
            accessibilityLabel={[pet.name, subtitle].join(', ')}
            accessibilityHint={
              onSwitchPet ? t('reminders.new.choosePet') : undefined
            }
            onPress={onSwitchPet}
            style={({ pressed }) => [styles.pet, pressed && styles.pressed]}
          >
            <PetAvatar
              accessibilityLabel={pet.name}
              name={pet.name}
              avatarPath={pet.avatar_path}
              size={44}
              fallbackColors={journalAvatarColors}
            />
            <View style={styles.petCopy}>
              <View style={styles.petLine}>
                <AppText style={styles.petName}>{pet.name}</AppText>
                {onSwitchPet ? (
                  <Ionicons name="chevron-down" size={18} color={colors.text} />
                ) : null}
              </View>
              <AppText style={styles.subtitle}>{subtitle}</AppText>
            </View>
          </Pressable>
        ) : (
          <AppText style={styles.subtitle}>{subtitle}</AppText>
        )}
      </View>
      <View style={styles.field}>
        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <View
              accessibilityLabel={t('reminders.fields.category')}
              style={styles.tabs}
            >
              <ChoiceChip
                label={t('reminders.categories.standard')}
                onPress={() => {
                  field.onChange('standard');
                  if (category === 'birthday') {
                    setValue('careType', previousStandardCareType.current);
                  }
                }}
                selected={field.value === 'standard'}
              />
              <View style={styles.categoryDivider} />
              <ChoiceChip
                label={t('reminders.categories.birthday')}
                onPress={() => {
                  if (category !== 'birthday') {
                    previousStandardCareType.current = getValues('careType');
                    setValue('careType', 'custom');
                    setValue('scheduleType', 'yearly');
                  }
                  field.onChange('birthday');
                }}
                selected={field.value === 'birthday'}
              />
            </View>
          )}
        />

        <View style={editorStyles.group}>
          <Controller
            control={control}
            name="title"
            render={({ field, fieldState }) => (
              <View style={styles.name}>
                <TextInput
                  accessibilityLabel={t('reminders.fields.title')}
                  ref={field.ref}
                  maxLength={100}
                  onBlur={field.onBlur}
                  onChangeText={field.onChange}
                  placeholder={
                    category === 'birthday'
                      ? pet?.name
                        ? t('reminders.form.birthdayTitle', {
                            name: pet.name,
                          })
                        : t('reminders.categories.birthday')
                      : t('reminders.form.titlePlaceholder')
                  }
                  placeholderTextColor={colors.secondaryText}
                  style={[
                    styles.nameInput,
                    fieldState.error && styles.inputError,
                  ]}
                  value={field.value}
                />
                <FieldError message={fieldState.error?.message} />
              </View>
            )}
          />
          <Controller
            control={control}
            name="note"
            render={({ field, fieldState }) => (
              <View style={styles.note}>
                <TextInput
                  accessibilityLabel={t('reminders.fields.note')}
                  ref={field.ref}
                  maxLength={300}
                  multiline
                  onBlur={field.onBlur}
                  onChangeText={field.onChange}
                  placeholder={
                    category === 'birthday'
                      ? t('reminders.form.birthdayNote')
                      : t('reminders.fields.note')
                  }
                  placeholderTextColor={colors.secondaryText}
                  style={[
                    styles.noteInput,
                    fieldState.error && styles.inputError,
                  ]}
                  textAlignVertical="top"
                  value={field.value}
                />
                <FieldError message={fieldState.error?.message} />
              </View>
            )}
          />
          {category === 'standard' ? (
            <Controller
              control={control}
              name="careType"
              render={({ field }) => (
                <ReminderChoice<CareTaskKind>
                  title={t('reminders.fields.type')}
                  options={taskKinds}
                  value={field.value}
                  label={(kind) =>
                    kind === 'custom'
                      ? t('reminders.types.custom')
                      : t(`care.types.${kind}`)
                  }
                  symbol={(kind) =>
                    checkInAppearance[kind === 'custom' ? 'other' : kind]
                  }
                  onChange={(kind) => {
                    previousStandardCareType.current = kind;
                    field.onChange(kind);
                  }}
                />
              )}
            />
          ) : null}
        </View>
      </View>
      <View
        style={editorStyles.group}
        onLayout={({ nativeEvent }) => {
          scheduleTop.current = nativeEvent.layout.y;
        }}
      >
        <View>
          <Controller
            control={control}
            name="date"
            render={({ field: dateField }) => (
              <Controller
                control={control}
                name="localTime"
                render={({ field: timeField }) => (
                  <TaskDateTimeFields
                    date={dateField.value}
                    dateLabel={
                      scheduleType === 'once'
                        ? t('reminders.fields.date')
                        : t('reminders.fields.startsOn')
                    }
                    onDateChange={dateField.onChange}
                    onTimeChange={timeField.onChange}
                    time={timeField.value}
                    timeLabel={t('reminders.fields.time')}
                  />
                )}
              />
            )}
          />
          <FieldError
            message={errors.date?.message ?? errors.localTime?.message}
          />
        </View>

        <Controller
          control={control}
          name="scheduleType"
          render={({ field }) =>
            category === 'birthday' ? (
              <View style={styles.fixedRule}>
                <Ionicons
                  name="repeat-outline"
                  color={colors.controlSecondaryText}
                  size={20}
                />
                <AppText style={styles.ruleText}>
                  {t('reminders.fields.repeat')}
                </AppText>
                <AppText style={styles.ruleValue}>
                  {t('reminders.schedule.yearly')}
                </AppText>
              </View>
            ) : (
              <ReminderChoice<CareTaskScheduleType>
                title={t('reminders.fields.repeat')}
                value={field.value}
                options={visibleScheduleTypes}
                label={(type) => t(`reminders.schedule.${type}`)}
                onChange={field.onChange}
              />
            )
          }
        />
        {scheduleType === 'weekly' ? (
          <Controller
            control={control}
            name="weekDays"
            render={({ field, fieldState }) => (
              <View style={[styles.field, styles.inset]}>
                <View style={styles.weekDaysHeader}>
                  <AppText variant="subheadline">
                    {t('reminders.fields.weekDays')}
                  </AppText>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => field.onChange([1, 2, 3, 4, 5])}
                    style={({ pressed }) => [
                      styles.weekDaysShortcut,
                      pressed && styles.pressed,
                    ]}
                  >
                    <AppText tone="secondary" variant="footnote">
                      {t('reminders.form.selectWeekdays')}
                    </AppText>
                  </Pressable>
                </View>
                <View style={styles.days}>
                  {weekDays.map((day) => (
                    <ChoiceChip
                      key={day}
                      label={t(`reminders.weekDays.${day}`)}
                      onPress={() =>
                        field.onChange(toggleCareTaskWeekDay(field.value, day))
                      }
                      selected={field.value.includes(day)}
                      large={wrapDays}
                      multiple
                    />
                  ))}
                </View>
                <FieldError message={fieldState.error?.message} />
              </View>
            )}
          />
        ) : null}

        {scheduleType === 'monthly' ? (
          <Controller
            control={control}
            name="monthDay"
            render={({ field, fieldState }) => (
              <View style={styles.inset}>
                <Field label={t('reminders.fields.monthDay')}>
                  <TextInput
                    accessibilityLabel={t('reminders.fields.monthDay')}
                    ref={field.ref}
                    keyboardType="number-pad"
                    maxLength={2}
                    onBlur={field.onBlur}
                    onChangeText={field.onChange}
                    placeholder="1–31"
                    placeholderTextColor={colors.secondaryText}
                    style={[
                      styles.dayInput,
                      fieldState.error && styles.inputError,
                    ]}
                    value={field.value}
                  />
                  <AppText style={styles.hint} variant="footnote">
                    {t('reminders.form.monthDayHint')}
                  </AppText>
                  <FieldError message={fieldState.error?.message} />
                </Field>
              </View>
            )}
          />
        ) : null}

        {scheduleType === 'yearly' ? (
          <View style={styles.helperCopy}>
            <AppText
              accessibilityLabel={t('reminders.form.yearlyHint')}
              style={styles.hint}
              variant="footnote"
            >
              {t('reminders.form.yearlyHint')}
            </AppText>
            {isLeapDay ? (
              <AppText
                accessibilityLabel={t('reminders.form.yearlyLeapHint')}
                style={styles.hint}
                variant="footnote"
              >
                {t('reminders.form.yearlyLeapHint')}
              </AppText>
            ) : null}
          </View>
        ) : null}

        {scheduleType !== 'once' ? (
          <View style={editorStyles.divider}>
            <Controller
              control={control}
              name="endMode"
              render={({ field }) => (
                <View style={styles.end}>
                  <AppText style={styles.endText}>
                    {t('reminders.form.setEndDate')}
                  </AppText>
                  <Switch
                    accessibilityLabel={t('reminders.form.setEndDate')}
                    accessibilityValue={{
                      text:
                        field.value === 'date'
                          ? t('reminders.end.date')
                          : t('reminders.end.never'),
                    }}
                    value={field.value === 'date'}
                    trackColor={{ true: colors.controlText }}
                    onValueChange={(enabled) => {
                      if (enabled && getValues('endsOn') < date)
                        setValue('endsOn', date);
                      field.onChange(enabled ? 'date' : 'never');
                    }}
                  />
                </View>
              )}
            />
            {endMode === 'date' ? (
              <Controller
                control={control}
                name="endsOn"
                render={({ field, fieldState }) => (
                  <TaskEndDateField
                    value={field.value}
                    minimumDate={date}
                    label={t('reminders.fields.endsOn')}
                    onChange={field.onChange}
                    error={fieldState.error?.message}
                  />
                )}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </ScheduleEditor>
  );
}

function Field({
  children,
  label,
}: {
  children: React.ReactNode;
  label: string;
}) {
  return (
    <View style={styles.field}>
      <AppText style={styles.fieldLabel}>{label}</AppText>
      {children}
    </View>
  );
}

function FieldError({ message }: { message: string | undefined }) {
  return message ? (
    <AppText accessibilityRole="alert" style={styles.error} variant="footnote">
      {message}
    </AppText>
  ) : null;
}

function ChoiceChip({
  label,
  onPress,
  selected,
  multiple = false,
  large = false,
}: {
  label: string;
  onPress: () => void;
  selected: boolean;
  multiple?: boolean;
  large?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        multiple && styles.day,
        multiple && large && styles.largeDay,
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          multiple ? styles.weekPill : styles.categoryPill,
          selected && styles.selected,
        ]}
      >
        <AppText style={[styles.choiceText, selected && styles.selectedText]}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  identity: { paddingHorizontal: 2 },
  pet: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46 },
  petCopy: { flex: 1, gap: 2 },
  petLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  petName: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '600',
    color: colors.text,
    flexShrink: 1,
  },
  subtitle: { fontSize: 13, lineHeight: 19, color: colors.secondaryText },
  field: { gap: 6 },
  hint: { fontSize: 14, lineHeight: 20, color: colors.secondaryText },
  fieldLabel: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
    color: colors.controlSecondaryText,
  },
  tabs: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    paddingStart: 4,
  },
  categoryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 12,
    backgroundColor: colors.secondaryText,
    opacity: 0.55,
    marginHorizontal: 9,
  },
  choice: {
    minHeight: 44,
    minWidth: 44,
    maxWidth: '100%',
    justifyContent: 'center',
  },
  categoryPill: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 4 },
  weekPill: { borderRadius: 12, paddingVertical: 7, marginHorizontal: 1 },
  selected: { backgroundColor: colors.controlText },
  choiceText: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    textAlign: 'center',
  },
  selectedText: { color: colors.surface },
  name: { paddingTop: 4, paddingHorizontal: 16 },
  nameInput: {
    fontSize: 16,
    minHeight: 44,
    fontWeight: '500',
    paddingVertical: 10,
    color: colors.text,
  },
  note: { paddingHorizontal: 16, paddingBottom: 6 },
  noteInput: {
    minHeight: 44,
    maxHeight: 180,
    fontSize: 15,
    lineHeight: 22,
    paddingTop: 6,
    paddingBottom: 10,
    color: colors.controlSecondaryText,
  },
  inputError: { borderBottomWidth: 1, borderBottomColor: colors.danger },
  error: { color: colors.danger, paddingHorizontal: 10, paddingVertical: 6 },
  fixedRule: {
    ...editorStyles.divider,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ruleText: {
    flexShrink: 1,
    color: colors.secondaryText,
    fontSize: 15,
    lineHeight: 21,
  },
  ruleValue: {
    flex: 1,
    textAlign: 'right',
    color: colors.text,
    fontWeight: '500',
    fontSize: 16,
    lineHeight: 22,
  },
  inset: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    ...editorStyles.divider,
  },
  weekDaysHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 6,
  },
  weekDaysShortcut: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  days: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  day: { flex: 1, borderRadius: 12 },
  largeDay: { flexBasis: '25%', flexGrow: 0 },
  dayInput: {
    backgroundColor: colors.controlSurface,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 17,
    color: colors.text,
  },
  helperCopy: { gap: 4, paddingHorizontal: 16, paddingBottom: 14 },
  end: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    paddingHorizontal: 16,
    gap: 12,
    paddingVertical: 8,
  },
  endText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    color: colors.controlSecondaryText,
  },
  pressed: { opacity: 0.62 },
});

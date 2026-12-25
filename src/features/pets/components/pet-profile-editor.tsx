import Ionicons from '@expo/vector-icons/Ionicons';
import * as Linking from 'expo-linking';
import { useController, type Control } from 'react-hook-form';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';

import type { PetFormValues } from '../pet-schema';
import { PetAvatar } from './pet-avatar';
import { PetDateField } from './pet-date-field';
import {
  genderOptions,
  speciesOptions,
  usePetFormState,
  type PetFormProps,
} from './pet-form';

type FieldProps = { control: Control<PetFormValues> };

type EditorProps = PetFormProps & {
  onBack: () => void;
  creation?: { subtitle: string };
};

export function PetProfileEditor(props: EditorProps) {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const form = usePetFormState(props);
  const { submit, isSubmitting, isPickingAvatar } = form;
  const busy = isSubmitting || isPickingAvatar;
  return (
    <Screen style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.leading}>
          <IconButton
            accessibilityLabel={t('common.back')}
            icon="chevron-back"
            color={homeColors.text}
            size={26}
            style={styles.back}
            onPress={() => {
              if (!busy) props.onBack();
            }}
          />
        </View>
        <AppText accessibilityRole="header" style={styles.title}>
          {t(props.creation ? 'pets.create.title' : 'pets.edit.action')}
        </AppText>
        <View style={styles.trailing}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={props.submitLabel}
            disabled={busy}
            accessibilityState={{ disabled: busy, busy: isSubmitting }}
            onPress={() => {
              Keyboard.dismiss();
              void submit();
            }}
            style={({ pressed }) => [
              styles.save,
              (pressed || busy) && styles.pressed,
            ]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color={homeColors.surface} />
            ) : (
              <AppText style={styles.saveText}>
                {props.creation ? t('pets.list.add') : props.submitLabel}
              </AppText>
            )}
          </Pressable>
        </View>
      </View>
      {props.submitError ? (
        <AppText accessibilityRole="alert" style={styles.submitError}>
          {props.submitError}
        </AppText>
      ) : null}
      <ScrollView
        pointerEvents={isSubmitting ? 'none' : 'auto'}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: bottom + 24 }]}
      >
        <PetProfileFields
          form={form}
          creating={!!props.creation}
          avatarPath={props.avatarPath}
          subtitle={props.creation?.subtitle}
        />
      </ScrollView>
    </Screen>
  );
}

export function PetProfileFields({
  form,
  creating,
  avatarPath,
  subtitle,
}: {
  form: ReturnType<typeof usePetFormState>;
  creating: boolean;
  avatarPath?: string | null | undefined;
  subtitle?: string | undefined;
}) {
  const { t } = useTranslation();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 360 || fontScale > 1.4;
  const {
    control,
    petName,
    isSubmitting,
    selectedAvatar,
    avatarRemoved,
    selectAvatar,
    removeAvatar,
    isPickingAvatar,
    avatarError,
    showPhotoSettings,
  } = form;
  const busy = isSubmitting || isPickingAvatar;
  const choose = () => {
    Keyboard.dismiss();
    void selectAvatar();
  };
  const avatarName = petName.trim() || t('pets.form.unnamedPet');
  return (
    <>
      <View style={styles.avatarArea}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('pets.avatar.accessibility', {
            name: avatarName,
          })}
          accessibilityHint={t('pets.avatar.choose')}
          disabled={busy}
          onPress={choose}
        >
          {creating && !selectedAvatar && !petName.trim() ? (
            <View style={styles.emptyAvatar}>
              <Ionicons
                accessible={false}
                name="camera-outline"
                size={32}
                color={homeColors.controlSecondaryText}
              />
            </View>
          ) : (
            <PetAvatar
              accessibilityLabel={t('pets.avatar.accessibility', {
                name: avatarName,
              })}
              name={avatarName}
              avatarPath={avatarRemoved ? null : (avatarPath ?? null)}
              localUri={selectedAvatar?.uri}
              fallbackColors={journalAvatarColors}
              size={104}
            />
          )}
        </Pressable>
        <View style={styles.actions}>
          <Pressable
            accessibilityLabel={t('pets.avatar.choose')}
            accessibilityRole="button"
            disabled={busy}
            accessibilityState={{ busy: isPickingAvatar, disabled: busy }}
            onPress={choose}
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}
          >
            {isPickingAvatar ? (
              <ActivityIndicator color={homeColors.text} />
            ) : (
              <AppText style={styles.linkText}>
                {t('pets.avatar.choose')}
              </AppText>
            )}
          </Pressable>
          {selectedAvatar || (avatarPath && !avatarRemoved) ? (
            <Pressable
              disabled={busy}
              accessibilityRole="button"
              onPress={removeAvatar}
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
            >
              <AppText style={styles.remove}>{t('pets.avatar.remove')}</AppText>
            </Pressable>
          ) : null}
        </View>
        {avatarError ? (
          <AppText style={styles.error} accessibilityRole="alert">
            {avatarError}
          </AppText>
        ) : null}
        {showPhotoSettings ? (
          <Pressable
            accessibilityRole="button"
            style={styles.link}
            onPress={() => void Linking.openSettings()}
          >
            <AppText style={styles.linkText}>
              {t('pets.avatar.openSettings')}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {subtitle ? (
        <AppText style={styles.familyHint}>{subtitle}</AppText>
      ) : null}
      <AppText accessibilityRole="header" style={styles.section}>
        {t('pets.detail.info')}
      </AppText>
      <View style={styles.group}>
        <TextField control={control} name="name" stacked={stacked} />
        <Options control={control} name="species" stacked={stacked} />
        <TextField control={control} name="breed" stacked={stacked} />
        <Options control={control} name="gender" stacked={stacked} />
        <TextField control={control} name="weight" stacked={stacked} />
      </View>
      <View style={[styles.group, styles.separated]}>
        <DateField control={control} name="birthday" />
        <View style={styles.divider}>
          <DateField control={control} name="adoptionDate" />
        </View>
      </View>
      <AppText accessibilityRole="header" style={styles.section}>
        {t('pets.fields.description')}
      </AppText>
      <View style={styles.group}>
        <TextField control={control} name="description" stacked />
      </View>
    </>
  );
}

function TextField({
  control,
  name,
  stacked,
}: FieldProps & {
  name: 'name' | 'breed' | 'weight' | 'description';
  stacked: boolean;
}) {
  const { t } = useTranslation();
  const {
    field: { value, onChange, onBlur, ref: inputRef },
    fieldState,
  } = useController({ control, name });
  const label = t(`pets.fields.${name}`);
  const multiline = name === 'description';
  const placeholder = {
    name: 'namePlaceholder',
    breed: 'optionalPlaceholder',
    weight: 'weightPlaceholder',
    description: 'descriptionPlaceholder',
  } as const;
  return (
    <View
      style={[styles.field, name !== 'name' && !multiline && styles.divider]}
    >
      <View style={stacked ? styles.stacked : styles.row}>
        {!multiline ? <AppText style={styles.label}>{label}</AppText> : null}
        <TextInput
          ref={inputRef}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          onBlur={onBlur}
          placeholder={t(`pets.form.${placeholder[name]}`)}
          placeholderTextColor={homeColors.secondaryText}
          keyboardType={name === 'weight' ? 'decimal-pad' : 'default'}
          multiline={multiline}
          scrollEnabled={!multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          style={[
            styles.input,
            !stacked && styles.inline,
            multiline && styles.description,
          ]}
        />
      </View>
      {fieldState.error ? (
        <AppText style={styles.error} accessibilityRole="alert">
          {fieldState.error.message}
        </AppText>
      ) : null}
    </View>
  );
}

function Options({
  control,
  name,
  stacked,
}: FieldProps & { name: 'species' | 'gender'; stacked: boolean }) {
  const { t } = useTranslation();
  const { field } = useController({ control, name });
  const label = t(`pets.fields.${name}`);
  const options = name === 'species' ? speciesOptions : genderOptions;
  return (
    <View
      style={[
        styles.field,
        styles.divider,
        stacked ? styles.stacked : styles.row,
      ]}
    >
      <AppText style={styles.label}>{label}</AppText>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        style={[styles.options, !stacked && styles.inlineOptions]}
      >
        {options.map((value) => {
          const checked = value === field.value;
          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              key={value}
              onPress={() => field.onChange(value)}
              style={({ pressed }) => [
                styles.option,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.segment, checked && styles.selected]}>
                <AppText
                  style={[styles.optionText, checked && styles.selectedText]}
                >
                  {t(`pets.codes.${value}`)}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function DateField({
  control,
  name,
}: FieldProps & { name: 'birthday' | 'adoptionDate' }) {
  const { t } = useTranslation();
  const { field, fieldState } = useController({ control, name });
  return (
    <PetDateField
      compact
      label={t(`pets.fields.${name}`)}
      value={field.value}
      onChange={field.onChange}
      error={fieldState.error?.message}
    />
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  content: { paddingHorizontal: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  leading: { width: '24%', alignItems: 'flex-start' },
  trailing: { width: '24%', alignItems: 'flex-end' },
  back: { backgroundColor: 'transparent', marginLeft: -4 },
  title: {
    flex: 1,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: homeColors.text,
    textAlign: 'center',
  },
  save: {
    minHeight: 44,
    minWidth: 64,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: homeColors.controlText,
  },
  saveText: {
    fontSize: 15,
    lineHeight: 20,
    color: homeColors.surface,
    fontWeight: '600',
    textAlign: 'center',
  },
  pressed: { opacity: 0.55 },
  scroll: { paddingHorizontal: 20, paddingTop: 12 },
  familyHint: {
    color: homeColors.secondaryText,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  emptyAvatar: {
    width: 104,
    height: 104,
    borderRadius: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: homeColors.surface,
  },
  avatarArea: { alignItems: 'center' },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 4,
  },
  link: { paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 14, fontWeight: '600', color: homeColors.text },
  remove: { fontSize: 14, color: homeColors.secondaryText },
  section: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    color: homeColors.secondaryText,
    marginLeft: 16,
    marginTop: 16,
    marginBottom: 7,
  },
  group: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  separated: { marginTop: 16 },
  field: { paddingVertical: 5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stacked: { paddingTop: 6 },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeColors.border,
  },
  label: {
    color: homeColors.controlSecondaryText,
    fontSize: 15,
    lineHeight: 21,
  },
  input: {
    minHeight: 44,
    fontSize: 16,
    lineHeight: 22,
    color: homeColors.text,
    paddingHorizontal: 0,
    paddingVertical: 10,
  },
  inline: { flex: 1, textAlign: 'right' },
  description: { minHeight: 108, paddingTop: 4 },
  options: { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
  inlineOptions: { flex: 1, maxWidth: 300, marginLeft: 'auto' },
  option: {
    flexGrow: 1,
    flexBasis: 56,
    minHeight: 44,
    justifyContent: 'center',
  },
  segment: {
    backgroundColor: '#F3F3F4',
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  selected: { backgroundColor: homeColors.controlText },
  optionText: {
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
    color: homeColors.controlSecondaryText,
  },
  selectedText: { color: homeColors.surface, fontWeight: '600' },
  error: {
    fontSize: 13,
    lineHeight: 18,
    color: homeColors.danger,
    paddingBottom: 6,
  },
  submitError: {
    fontSize: 14,
    lineHeight: 20,
    color: homeColors.danger,
    paddingHorizontal: 20,
    paddingVertical: 6,
  },
});

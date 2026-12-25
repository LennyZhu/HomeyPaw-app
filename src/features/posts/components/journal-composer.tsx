import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useState } from 'react';
import { type Control, Controller, useWatch } from 'react-hook-form';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { JournalDateField } from '@/features/journal/components/journal-date-field';
import { tagIcons } from '@/features/journal/journal-feed';
import { PetAvatar } from '@/features/pets/components/pet-avatar';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';

import { postTags, type PostFormValues } from '../post-schema';

export type ComposerContext = {
  title: string;
  back: ReactNode;
  petName: string;
  avatarPath: string | null;
};

type Props = {
  context: ComposerContext;
  control: Control<PostFormValues>;
  submitLabel: string;
  onPublish: () => void;
  disabled: boolean;
  submitting: boolean;
  hasMedia: boolean;
  media: ReactNode;
  status: ReactNode;
};

export function JournalComposer({
  context,
  control,
  submitLabel,
  onPublish,
  disabled,
  submitting,
  hasMedia,
  media,
  status,
}: Props) {
  const { t } = useTranslation();
  const [tagsOpen, setTagsOpen] = useState(false);
  const content = useWatch({ control, name: 'content' });
  const blocked = disabled || submitting || (!hasMedia && !content.trim());
  return (
    <>
      <View style={styles.header}>
        <View style={styles.back}>{context.back}</View>
        <AppText
          accessibilityRole="header"
          variant="headline"
          style={styles.title}
        >
          {context.title}
        </AppText>
        <Pressable
          accessibilityLabel={submitLabel}
          accessibilityRole="button"
          accessibilityState={{ busy: submitting, disabled: blocked }}
          disabled={blocked}
          onPress={() => {
            Keyboard.dismiss();
            onPublish();
          }}
          style={({ pressed }) => [
            styles.publishTarget,
            pressed && styles.pressed,
          ]}
        >
          <View
            style={[styles.publish, blocked && !submitting && styles.muted]}
          >
            {submitting ? (
              <ActivityIndicator color={homeColors.surface} />
            ) : (
              <AppText
                variant="subheadline"
                style={[styles.publishText, blocked && styles.mutedText]}
              >
                {submitLabel}
              </AppText>
            )}
          </View>
        </Pressable>
      </View>
      {status}
      <ScrollView
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <View
          accessible
          accessibilityLabel={t('journal.currentPetScope', {
            name: context.petName,
          })}
          style={styles.pet}
        >
          <PetAvatar
            name={context.petName}
            accessibilityLabel={context.petName}
            avatarPath={context.avatarPath}
            size={38}
            fallbackColors={journalAvatarColors}
          />
          <AppText style={styles.petName} numberOfLines={1} variant="headline">
            {context.petName}
          </AppText>
        </View>
        <Controller
          control={control}
          name="content"
          render={({ field, fieldState }) => (
            <>
              <TextInput
                accessibilityLabel={t('posts.fields.content')}
                ref={field.ref}
                multiline
                maxLength={4000}
                textAlignVertical="top"
                placeholder={t('posts.create.prompt')}
                placeholderTextColor={homeColors.secondaryText}
                selectionColor={homeColors.controlText}
                style={styles.editor}
                value={field.value}
                onBlur={field.onBlur}
                onChangeText={field.onChange}
              />
              {fieldState.error ? (
                <AppText tone="error" variant="footnote">
                  {fieldState.error.message}
                </AppText>
              ) : null}
            </>
          )}
        />
        {media}
        <Controller
          control={control}
          name="tag"
          render={({ field }) => (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: tagsOpen }}
                onPress={() => {
                  Keyboard.dismiss();
                  setTagsOpen((open) => !open);
                }}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Ionicons
                  accessible={false}
                  name="pricetag-outline"
                  size={20}
                  color={homeColors.text}
                />
                <AppText variant="subheadline" style={styles.label}>
                  {t('journal.tagFilter')}
                </AppText>
                {field.value ? (
                  <AppText style={styles.value} variant="subheadline">
                    {t(`posts.tags.${field.value}`)}
                  </AppText>
                ) : null}
                <Ionicons
                  accessible={false}
                  name={tagsOpen ? 'chevron-up' : 'chevron-down'}
                  size={17}
                  color={homeColors.secondaryText}
                />
              </Pressable>
              {tagsOpen ? (
                <View
                  accessibilityRole="radiogroup"
                  accessibilityLabel={t('posts.fields.tag')}
                  style={styles.tags}
                >
                  {postTags.map((tag) => {
                    const selected = field.value === tag;
                    const color = selected
                      ? homeColors.surface
                      : homeColors.controlText;
                    return (
                      <Pressable
                        key={tag}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        onPress={() => {
                          field.onChange(selected ? null : tag);
                          setTagsOpen(false);
                        }}
                        style={({ pressed }) => [
                          styles.tagTarget,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View
                          style={[styles.chip, selected && styles.selected]}
                        >
                          <Ionicons
                            accessible={false}
                            name={tagIcons[tag]}
                            color={color}
                            size={16}
                          />
                          <AppText
                            variant="footnote"
                            style={{ color, flexShrink: 1 }}
                          >
                            {t(`posts.tags.${tag}`)}
                          </AppText>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </>
          )}
        />
        <Controller
          control={control}
          name="locationName"
          render={({ field, fieldState }) => (
            <>
              <View style={styles.row}>
                <Ionicons
                  accessible={false}
                  name="location-outline"
                  size={20}
                  color={homeColors.text}
                />
                <TextInput
                  accessibilityLabel={t('posts.fields.location')}
                  ref={field.ref}
                  maxLength={160}
                  onBlur={field.onBlur}
                  onChangeText={field.onChange}
                  value={field.value}
                  placeholder={t('posts.create.location')}
                  placeholderTextColor={homeColors.secondaryText}
                  selectionColor={homeColors.controlText}
                  returnKeyType="done"
                  style={styles.location}
                />
              </View>
              {fieldState.error ? (
                <AppText tone="error" variant="footnote">
                  {fieldState.error.message}
                </AppText>
              ) : null}
            </>
          )}
        />
        <Controller
          control={control}
          name="eventDate"
          render={({ field, fieldState }) => (
            <>
              <View style={styles.row}>
                <Ionicons
                  accessible={false}
                  name="calendar-outline"
                  size={20}
                  color={homeColors.text}
                />
                <JournalDateField
                  inline
                  label={t('posts.fields.eventDate')}
                  value={field.value}
                  onChange={field.onChange}
                />
              </View>
              {fieldState.error ? (
                <AppText tone="error" variant="footnote">
                  {fieldState.error.message}
                </AppText>
              ) : null}
            </>
          )}
        />
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  back: { width: '23%', alignItems: 'flex-start', minWidth: 44 },
  title: { flex: 1, textAlign: 'center', color: homeColors.text },
  publishTarget: {
    width: '23%',
    minWidth: 54,
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  publish: {
    minWidth: 54,
    minHeight: 34,
    borderRadius: 22,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: homeColors.controlText,
    alignItems: 'center',
    justifyContent: 'center',
  },
  publishText: {
    fontWeight: '600',
    color: homeColors.surface,
    textAlign: 'center',
  },
  muted: { backgroundColor: homeColors.controlSurface },
  mutedText: { color: homeColors.secondaryText },
  pressed: { opacity: 0.62 },
  content: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32 },
  pet: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  petName: { flex: 1, fontSize: 16, color: homeColors.text },
  editor: {
    minHeight: 144,
    maxHeight: 300,
    fontSize: 17,
    lineHeight: 26,
    color: homeColors.text,
    paddingHorizontal: 0,
    paddingVertical: 14,
  },
  row: {
    minHeight: 54,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeColors.border,
    paddingVertical: 5,
  },
  label: { flex: 1, color: homeColors.text },
  value: { flexShrink: 1, color: homeColors.secondaryText },
  location: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 0,
    fontSize: 15,
    color: homeColors.text,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 8,
    paddingBottom: 10,
  },
  tagTarget: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    maxWidth: '100%',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: homeColors.controlSurface,
  },
  selected: { backgroundColor: homeColors.controlText },
});

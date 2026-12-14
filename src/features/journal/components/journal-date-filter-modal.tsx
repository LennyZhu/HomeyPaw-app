import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { ModalScreen } from '@/components/modal-screen';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { layout, radius, spacing } from '@/theme';
import { homeColors } from '@/theme/home-and-tabs';
import { postTags } from '@/features/posts/post-schema';
import type { PostTag } from '@/types/database';

import {
  getRecentJournalDateRange,
  isValidJournalDateRange,
  type JournalDateRange,
} from '../journal-browsing';
import { JournalDateField } from './journal-date-field';

type Props = {
  onApply: (range: JournalDateRange | undefined) => void;
  onClose: () => void;
  onClear: () => void;
  onSelectTag: (tag: PostTag | undefined) => void;
  petName?: string | undefined;
  tag?: PostTag | undefined;
  range: JournalDateRange | undefined;
  visible: boolean;
};

export function JournalDateFilterModal({
  onApply,
  onClose,
  onClear,
  onSelectTag,
  petName,
  tag,
  range,
  visible,
}: Props) {
  const { t } = useTranslation();
  const [draftTag, setDraftTag] = useState(tag);
  const [customRange, setCustomRange] = useState(Boolean(range));
  const [draft, setDraft] = useState<JournalDateRange>(
    () => range ?? getRecentJournalDateRange(30),
  );
  const isValid = !customRange || isValidJournalDateRange(draft);

  const apply = (nextRange: JournalDateRange | undefined) => {
    onSelectTag(draftTag);
    onApply(nextRange);
    onClose();
  };
  const applyPreset = (days: number) => apply(getRecentJournalDateRange(days));

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="pageSheet"
      visible={visible}
    >
      <ModalScreen contentContainerStyle={styles.content} style={styles.screen}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <AppText accessibilityRole="header" variant="title1">
              {t('journal.filter.title')}
            </AppText>
            <AppText tone="secondary" variant="subheadline">
              {t('journal.filter.subtitle')}
            </AppText>
          </View>
          <Pressable
            accessibilityLabel={t('common.close')}
            accessibilityRole="button"
            onPress={onClose}
            style={styles.close}
          >
            <Ionicons
              accessible={false}
              name="close"
              size={22}
              color={homeColors.text}
            />
          </Pressable>
        </View>

        {petName ? (
          <AppText style={styles.scope} variant="subheadline">
            {t('journal.currentPetScope', { name: petName })}
          </AppText>
        ) : null}
        <View style={styles.tagSection}>
          <AppText variant="headline">{t('journal.tagFilter')}</AppText>
          <View style={styles.tags}>
            {[undefined, ...postTags].map((value) => (
              <Pressable
                key={value ?? 'all'}
                accessibilityRole="button"
                accessibilityState={{ selected: draftTag === value }}
                onPress={() => setDraftTag(value)}
                style={styles.tagTarget}
              >
                <View
                  style={[styles.tag, draftTag === value && styles.selectedTag]}
                >
                  <AppText
                    style={
                      draftTag === value ? styles.selectedText : styles.scope
                    }
                    variant="footnote"
                  >
                    {value ? t(`posts.tags.${value}`) : t('journal.filter.all')}
                  </AppText>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={styles.presets}>
          <FilterPreset
            icon="albums-outline"
            label={t('journal.filter.all')}
            onPress={() => apply(undefined)}
          />
          <FilterPreset
            icon="calendar-outline"
            label={t('journal.filter.lastSevenDays')}
            onPress={() => applyPreset(7)}
          />
          <FilterPreset
            icon="calendar-number-outline"
            label={t('journal.filter.lastThirtyDays')}
            onPress={() => applyPreset(30)}
          />
        </View>

        <View style={styles.customSection}>
          <AppText variant="headline">{t('journal.filter.custom')}</AppText>
          <View style={styles.dateFields}>
            <JournalDateField
              label={t('journal.filter.startDate')}
              onChange={(startDate) => {
                setCustomRange(true);
                setDraft((current) => ({ ...current, startDate }));
              }}
              value={draft.startDate}
            />
            <JournalDateField
              label={t('journal.filter.endDate')}
              onChange={(endDate) => {
                setCustomRange(true);
                setDraft((current) => ({ ...current, endDate }));
              }}
              value={draft.endDate}
            />
          </View>
          {!isValid ? (
            <AppText accessibilityRole="alert" tone="error" variant="footnote">
              {t('journal.filter.invalidRange')}
            </AppText>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onClear();
            onClose();
          }}
          style={styles.clearAction}
        >
          <AppText style={styles.scope} variant="subheadline">
            {t('journal.clearFilters')}
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !isValid }}
          disabled={!isValid}
          style={[styles.apply, !isValid && styles.pressed]}
          onPress={() => apply(customRange ? draft : undefined)}
        >
          <AppText style={styles.selectedText} variant="subheadline">
            {t('journal.applyFilters')}
          </AppText>
        </Pressable>
      </ModalScreen>
    </Modal>
  );
}

function FilterPreset({
  icon,
  label,
  onPress,
}: {
  icon: 'albums-outline' | 'calendar-number-outline' | 'calendar-outline';
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.preset, pressed && styles.pressed]}
    >
      <Ionicons
        accessible={false}
        color={homeColors.secondaryText}
        name={icon}
        size={20}
      />
      <AppText style={styles.presetLabel} variant="subheadline">
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  scope: { color: homeColors.secondaryText },
  close: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagSection: { gap: 4 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagTarget: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  tag: {
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: homeColors.controlSurface,
  },
  selectedTag: { backgroundColor: homeColors.controlText },
  selectedText: { color: homeColors.surface },
  clearAction: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  apply: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor: homeColors.controlText,
  },
  content: {
    gap: spacing.xl,
    padding: layout.screenPadding,
  },
  header: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
  },
  headerCopy: { flex: 1, gap: spacing.xs },
  presets: { gap: spacing.sm },
  presetLabel: { flexShrink: 1 },
  preset: {
    minHeight: 48,
    alignItems: 'center',
    backgroundColor: homeColors.surface,
    borderColor: homeColors.border,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  customSection: {
    backgroundColor: homeColors.surface,
    borderColor: homeColors.border,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.lg,
    padding: spacing.xl,
  },
  dateFields: { gap: spacing.lg },
  pressed: { opacity: 0.65 },
});

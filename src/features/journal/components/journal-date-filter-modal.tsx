import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ModalScreen } from '@/components/modal-screen';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import {
  contentStyles,
  useContentLayout,
} from '@/components/content-container';
import { modalSupportedOrientations } from '@/config/orientation';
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
  const { isWide, fontScale, width, height } = useContentLayout('modal');
  const stacked = width < 375 || fontScale > 1.15;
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

  const matchesPreset = (days: number) => {
    const recent = getRecentJournalDateRange(days);
    return (
      customRange &&
      draft.startDate === recent.startDate &&
      draft.endDate === recent.endDate
    );
  };

  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      transparent
      supportedOrientations={modalSupportedOrientations}
      visible={visible}
    >
      <ModalScreen
        scroll={false}
        contentContainerStyle={styles.viewport}
        style={styles.overlay}
      >
        <Pressable
          accessible={false}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="box-none"
          style={[contentStyles.modal, styles.placement, isWide && styles.wide]}
        >
          <View
            accessibilityViewIsModal
            onAccessibilityEscape={onClose}
            style={styles.sheet}
          >
            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.content}
            >
              <View style={styles.header}>
                <View style={styles.headerCopy}>
                  <AppText accessibilityRole="header" style={styles.title}>
                    {t('journal.filter.title')}
                  </AppText>
                  {petName ? (
                    <AppText style={styles.scope} variant="subheadline">
                      {t('journal.currentPetScope', { name: petName })}
                    </AppText>
                  ) : null}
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

              <View style={styles.tagSection}>
                <AppText variant="headline" style={styles.sectionTitle}>
                  {t('journal.tagFilter')}
                </AppText>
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
                        style={[
                          styles.tag,
                          draftTag === value && styles.selectedTag,
                        ]}
                      >
                        <AppText
                          style={
                            draftTag === value
                              ? styles.selectedText
                              : styles.scope
                          }
                          variant="footnote"
                        >
                          {value
                            ? t(`posts.tags.${value}`)
                            : t('journal.filter.all')}
                        </AppText>
                      </View>
                    </Pressable>
                  ))}
                </View>
              </View>
              <View style={styles.tagSection}>
                <AppText variant="headline" style={styles.sectionTitle}>
                  {t('journal.filter.dateRange')}
                </AppText>
                <View style={styles.presets}>
                  <FilterPreset
                    selected={!customRange}
                    label={t('journal.filter.all')}
                    onPress={() => apply(undefined)}
                  />
                  <FilterPreset
                    selected={matchesPreset(7)}
                    label={t('journal.filter.lastSevenDays')}
                    onPress={() => applyPreset(7)}
                  />
                  <FilterPreset
                    selected={matchesPreset(30)}
                    label={t('journal.filter.lastThirtyDays')}
                    onPress={() => applyPreset(30)}
                  />
                </View>
              </View>
              <View style={styles.customSection}>
                <AppText variant="headline" style={styles.sectionTitle}>
                  {t('journal.filter.custom')}
                </AppText>
                <View style={[styles.dateFields, stacked && styles.stacked]}>
                  <View style={stacked ? styles.dateRow : styles.dateColumn}>
                    <JournalDateField
                      inline={stacked}
                      label={t('journal.filter.startDate')}
                      onChange={(startDate) => {
                        setCustomRange(true);
                        setDraft((current) => ({ ...current, startDate }));
                      }}
                      value={draft.startDate}
                    />
                  </View>
                  <View style={stacked ? styles.dateRow : styles.dateColumn}>
                    <JournalDateField
                      inline={stacked}
                      label={t('journal.filter.endDate')}
                      onChange={(endDate) => {
                        setCustomRange(true);
                        setDraft((current) => ({ ...current, endDate }));
                      }}
                      value={draft.endDate}
                    />
                  </View>
                </View>
                {!isValid ? (
                  <AppText
                    accessibilityRole="alert"
                    tone="error"
                    variant="footnote"
                  >
                    {t('journal.filter.invalidRange')}
                  </AppText>
                ) : null}
              </View>
            </ScrollView>
            <View
              style={[
                styles.actions,
                fontScale > 1.4 && height > 500 && styles.stacked,
              ]}
            >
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
            </View>
          </View>
        </View>
      </ModalScreen>
    </Modal>
  );
}

function FilterPreset({
  selected,
  label,
  onPress,
}: {
  selected: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.preset,
        selected && styles.selectedTag,
        pressed && styles.pressed,
      ]}
    >
      <AppText
        style={[styles.presetLabel, selected && styles.selectedText]}
        variant="footnote"
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: { backgroundColor: 'rgba(0,0,0,0.32)' },
  viewport: { maxWidth: '100%', paddingHorizontal: 0 },
  placement: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  wide: { justifyContent: 'center', paddingHorizontal: 20 },
  sheet: {
    backgroundColor: homeColors.background,
    borderRadius: 26,
    maxHeight: '100%',
    overflow: 'hidden',
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600',
    color: homeColors.text,
  },
  sectionTitle: { fontSize: 16, color: homeColors.text },
  actions: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    padding: 16,
    paddingTop: 12,
    borderTopColor: homeColors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },

  scope: { color: homeColors.secondaryText },
  close: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagSection: { gap: 6 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 },
  tagTarget: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  tag: {
    borderRadius: 18,
    paddingHorizontal: 11,
    paddingVertical: 6,
    backgroundColor: homeColors.controlSurface,
  },
  selectedTag: { backgroundColor: homeColors.controlText },
  selectedText: { color: homeColors.surface },
  clearAction: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexShrink: 1,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  apply: {
    flexGrow: 1,
    flexShrink: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 24,
    backgroundColor: homeColors.controlText,
  },
  content: { padding: 16, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  headerCopy: { flex: 1, gap: 4 },
  presets: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  presetLabel: {
    textAlign: 'center',
    color: homeColors.text,
    fontWeight: '500',
  },
  preset: {
    flexGrow: 1,
    flexBasis: 86,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: homeColors.surface,
  },
  customSection: { gap: 8 },
  dateFields: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    paddingVertical: 12,
    rowGap: 8,
  },
  dateRow: { flexDirection: 'row' },
  dateColumn: {
    flexGrow: 1,
    alignItems: 'center',
    minWidth: '50%',
    maxWidth: '100%',
  },
  stacked: { flexDirection: 'column', paddingHorizontal: 14 },
  pressed: { opacity: 0.65 },
});

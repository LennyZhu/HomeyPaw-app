import { useContentLayout } from '@/components/content-container';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { IconButton } from '@/components/icon-button';
import { checkInAppearance } from '@/features/care/check-in-appearance';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';
import { lightColors, radius, spacing } from '@/theme';

import {
  buildCalendarMonth,
  formatCalendarDate,
  formatCalendarMonth,
  getCalendarWeekdayLabels,
} from '../calendar-date';
import {
  scheduleItemsByDate,
  summarizeScheduleDay,
} from '../care-schedule-model';
import type { CareScheduleItem } from '../care-schedule-types';

type Props = {
  isUpdating?: boolean;
  items: CareScheduleItem[];
  month: string;
  onNextMonth?: (() => void) | undefined;
  onPreviousMonth?: (() => void) | undefined;
  onSelectDate: (date: string) => void;
  selectedDate: string;
  today: string;
};

export function ScheduleMonthCalendar({
  isUpdating = false,
  items,
  month,
  onNextMonth,
  onPreviousMonth,
  onSelectDate,
  selectedDate,
  today,
}: Props) {
  const { i18n, t } = useTranslation();
  const { isWide, width } = useContentLayout();
  const cells = buildCalendarMonth(month);
  const weekdays = getCalendarWeekdayLabels(i18n.language);
  const itemsByDate = scheduleItemsByDate(items);

  return (
    <View accessibilityState={{ busy: isUpdating }} style={styles.calendar}>
      <View style={styles.monthHeader}>
        <AppText
          accessibilityRole="header"
          maxFontSizeMultiplier={1.5}
          style={styles.monthTitle}
          variant="title3"
        >
          {formatCalendarMonth(month, i18n.language)}
        </AppText>
        {onPreviousMonth && onNextMonth ? (
          <View style={styles.monthActions}>
            <IconButton
              accessibilityLabel={t('schedule.previousMonth')}
              icon="chevron-back"
              color={homeColors.text}
              size={20}
              onPress={onPreviousMonth}
            />
            <IconButton
              accessibilityLabel={t('schedule.nextMonth')}
              icon="chevron-forward"
              color={homeColors.text}
              size={20}
              onPress={onNextMonth}
            />
          </View>
        ) : null}
      </View>

      <View accessibilityRole="header" style={styles.weekdays}>
        {weekdays.map((weekday, index) => (
          <View key={`${weekday}-${index}`} style={styles.weekdayCell}>
            <AppText
              maxFontSizeMultiplier={1.4}
              style={styles.weekday}
              tone="tertiary"
              variant="caption"
            >
              {weekday}
            </AppText>
          </View>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((cell) => {
          const summary = summarizeScheduleDay(itemsByDate[cell.date] ?? []);
          const isSelected = selectedDate === cell.date;
          const isToday = today === cell.date;
          const overflow = Math.max(summary.members.length - 2, 0);
          const crowded =
            !isWide &&
            (overflow > 0 || summary.unassignedCount > 0 || width < 355);
          const visibleMembers =
            crowded && summary.members.length > 1
              ? summary.members.slice(0, 1)
              : summary.members.slice(0, 2);
          const remaining = summary.members.length - visibleMembers.length;
          const denseMarkers =
            !isWide && remaining > 0 && summary.unassignedCount > 0;
          const disabled = !cell.inMonth;
          const accessibilityLabel = t('schedule.calendar.dateAccessibility', {
            completedCount: summary.completedCount,
            date: formatCalendarDate(cell.date, i18n.language),
            itemCount: summary.itemCount,
            memberCount: summary.memberIds.length,
            today: isToday ? t('schedule.calendar.todaySuffix') : '',
            unassignedCount: summary.unassignedCount,
          });

          return (
            <View key={cell.date} style={styles.cellFrame}>
              <Pressable
                accessibilityLabel={accessibilityLabel}
                accessibilityRole="button"
                accessibilityState={{ disabled, selected: isSelected }}
                disabled={disabled}
                hitSlop={2}
                onPress={() => onSelectDate(cell.date)}
                style={({ pressed }) => [
                  styles.cell,
                  isWide && styles.wideCell,
                  disabled && styles.disabledCell,
                  pressed && styles.pressedCell,
                ]}
              >
                <View
                  style={[
                    styles.dateBadge,
                    isSelected && styles.selectedDate,
                    isToday && !disabled && styles.todayRing,
                  ]}
                >
                  <AppText
                    maxFontSizeMultiplier={1.35}
                    style={[
                      styles.dayNumber,
                      (isToday || isSelected) && styles.emphasis,
                      disabled && styles.outsideNumber,
                    ]}
                    variant="footnote"
                  >
                    {cell.day}
                  </AppText>
                </View>
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={styles.markerArea}
                >
                  <View style={styles.memberCluster}>
                    {visibleMembers.map((member, index) => (
                      <View
                        key={member.userId}
                        style={[
                          styles.avatarRing,
                          index > 0 && styles.overlapAvatar,
                        ]}
                      >
                        <Avatar
                          accessibilityLabel={member.displayName ?? ''}
                          name={member.displayName ?? ''}
                          size={denseMarkers ? 14 : 16}
                          fallbackColors={journalAvatarColors}
                          source={createStorageImageSource(
                            profileAvatarBucket,
                            member.avatarPath ?? '',
                            member.avatarUrl,
                          )}
                        />
                      </View>
                    ))}
                    {remaining > 0 ? (
                      <AppText
                        allowFontScaling
                        maxFontSizeMultiplier={1.15}
                        style={styles.overflowCount}
                        variant="caption"
                      >
                        +{remaining}
                      </AppText>
                    ) : null}
                  </View>
                  {summary.unassignedCount > 0 ? (
                    <View
                      style={[
                        styles.unassignedMarker,
                        denseMarkers && styles.denseHand,
                      ]}
                    >
                      <Ionicons
                        color={checkInAppearance.feeding.ink}
                        name="hand-left-outline"
                        size={10}
                      />
                    </View>
                  ) : null}
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  calendar: { gap: 2 },
  monthHeader: {
    paddingLeft: 10,
    minHeight: 44,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  monthTitle: {
    flex: 1,
    color: homeColors.text,
    fontWeight: '600',
    fontSize: 18,
    lineHeight: 24,
  },
  weekday: {
    color: homeColors.secondaryText,
    fontWeight: '500',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  cellFrame: { width: `${100 / 7}%` },
  cell: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  wideCell: { minHeight: 50 },
  dateBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 26,
    minHeight: 26,
    paddingHorizontal: 2,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  selectedDate: { backgroundColor: '#D9EBE0' },
  todayRing: { borderColor: checkInAppearance.walk.ink },
  emphasis: { color: '#274F40', fontWeight: '700' },
  dayNumber: {
    fontVariant: ['tabular-nums'],
    color: homeColors.text,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
  },

  denseHand: { width: 12, height: 12, marginLeft: -1 },
  monthActions: { flexDirection: 'row', gap: spacing.xs },
  weekdays: { flexDirection: 'row' },
  weekdayCell: { alignItems: 'center', width: `${100 / 7}%` },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  disabledCell: { opacity: 0.3 },
  pressedCell: { opacity: 0.62 },
  outsideNumber: { color: lightColors.textTertiary },
  markerArea: {
    width: '100%',
    minHeight: 18,
    flexDirection: 'row',
    gap: 1,
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  memberCluster: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  avatarRing: {
    borderColor: homeColors.surface,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  overlapAvatar: { marginLeft: -6 },
  overflowCount: {
    color: homeColors.secondaryText,
    fontSize: 9,
    fontWeight: '700',
    lineHeight: 12,
    marginLeft: 1,
  },
  unassignedMarker: {
    width: 14,
    height: 14,
    alignItems: 'center',
    backgroundColor: checkInAppearance.feeding.tint,
    borderRadius: radius.full,
    justifyContent: 'center',
  },
});

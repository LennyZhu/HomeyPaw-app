import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { homeColors } from '@/theme/home-and-tabs';

type Props = {
  date: string;
  dateLabel: string;
  onDateChange: (date: string) => void;
  onTimeChange: (time: string) => void;
  time: string;
  timeLabel: string;
};

export function TaskDateTimeFields(props: Props) {
  return (
    <View>
      <View style={styles.field}>
        <AppText style={styles.label}>{props.dateLabel}</AppText>
        <TextInput
          accessibilityLabel={props.dateLabel}
          onChangeText={props.onDateChange}
          placeholder="YYYY-MM-DD"
          style={styles.input}
          value={props.date}
        />
      </View>
      <View style={[styles.field, styles.divider]}>
        <AppText style={styles.label}>{props.timeLabel}</AppText>
        <TextInput
          accessibilityLabel={props.timeLabel}
          onChangeText={props.onTimeChange}
          placeholder="HH:mm"
          style={styles.input}
          value={props.time}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: 9,
  },
  divider: {
    borderTopColor: homeColors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: { color: homeColors.secondaryText, fontSize: 15, lineHeight: 21 },
  input: {
    flexGrow: 1,
    textAlign: 'right',
    minHeight: 44,
    fontSize: 16,
    color: homeColors.text,
    fontWeight: '500',
    maxWidth: '100%',
  },
});

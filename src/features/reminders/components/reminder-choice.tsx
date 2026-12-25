import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState, type ComponentProps } from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import {
  contentStyles,
  useContentLayout,
} from '@/components/content-container';
import { IconButton } from '@/components/icon-button';
import { modalSupportedOrientations } from '@/config/orientation';
import { homeColors as colors } from '@/theme/home-and-tabs';

type SymbolStyle = {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  ink: string;
  tint: string;
};

type Props<T extends string> = {
  title: string;
  value: T;
  options: readonly T[];
  label: (value: T) => string;
  symbol?: (value: T) => SymbolStyle;
  onChange: (value: T) => void;
};

export function ReminderChoice<T extends string>({
  title,
  value,
  options,
  label,
  symbol,
  onChange,
}: Props<T>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { isWide } = useContentLayout('modal');
  const selected = symbol?.(value);
  const close = () => setOpen(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, label(value)].join(', ')}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        {selected ? (
          <ChoiceIcon appearance={selected} />
        ) : (
          <Ionicons
            name="repeat-outline"
            size={21}
            color={colors.controlSecondaryText}
          />
        )}
        <AppText style={styles.title}>{title}</AppText>
        <AppText style={styles.value}>{label(value)}</AppText>
        <Ionicons
          name="chevron-forward"
          size={16}
          color={colors.secondaryText}
        />
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="fade"
        supportedOrientations={modalSupportedOrientations}
        onRequestClose={close}
      >
        <View style={[styles.overlay, isWide && styles.center]}>
          <Pressable
            accessible={false}
            style={StyleSheet.absoluteFill}
            onPress={close}
          />
          <SafeAreaView
            edges={isWide ? [] : ['bottom']}
            accessibilityViewIsModal
            style={[styles.sheet, isWide && styles.round]}
          >
            <View style={styles.header}>
              <AppText accessibilityRole="header" style={styles.heading}>
                {title}
              </AppText>
              <IconButton
                accessibilityLabel={t('common.close')}
                icon="close"
                color={colors.text}
                onPress={close}
              />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
              {options.map((option) => {
                const checked = option === value;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityLabel={label(option)}
                    accessibilityState={{ checked }}
                    onPress={() => {
                      onChange(option);
                      close();
                    }}
                    style={({ pressed }) => [
                      styles.row,
                      pressed && styles.pressed,
                    ]}
                  >
                    {symbol ? <ChoiceIcon appearance={symbol(option)} /> : null}
                    <AppText
                      style={[styles.option, checked && styles.selected]}
                    >
                      {label(option)}
                    </AppText>
                    {checked ? (
                      <Ionicons
                        name="checkmark"
                        color={colors.controlText}
                        size={22}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}

function ChoiceIcon({ appearance }: { appearance: SymbolStyle }) {
  return (
    <View style={[styles.icon, { backgroundColor: appearance.tint }]}>
      <MaterialCommunityIcons
        accessible={false}
        name={appearance.icon}
        color={appearance.ink}
        size={21}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  trigger: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 56,
  },
  title: {
    flexShrink: 1,
    color: colors.secondaryText,
    fontSize: 15,
    lineHeight: 21,
  },
  value: {
    flex: 1,
    textAlign: 'right',
    color: colors.text,
    fontWeight: '500',
    fontSize: 16,
    lineHeight: 22,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  center: { justifyContent: 'center', padding: 24 },
  sheet: {
    ...contentStyles.modal,
    maxHeight: '84%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  round: { borderRadius: 24 },
  header: {
    minHeight: 62,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  heading: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: colors.text,
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  option: { fontSize: 16, lineHeight: 22, flex: 1, color: colors.text },
  selected: { fontWeight: '600', color: colors.controlText },
  pressed: { opacity: 0.6 },
});

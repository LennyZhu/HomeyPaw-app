import { LastCare } from '@/features/care/components/last-care';
import { useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { ModalScreen } from '@/components/modal-screen';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { useContentLayout } from '@/components/content-container';
import { modalSupportedOrientations } from '@/config/orientation';
import { checkInAppearance } from '@/features/care/check-in-appearance';
import { CareActivityHeader } from '@/features/care/components/care-editor';
import { typography } from '@/theme';
import { homeColors } from '@/theme/home-and-tabs';
import type { CareType } from '@/types/database';
import { CareDateTimeField } from '@/features/care/components/care-date-time-field';
import { isValidActualCareTime } from '@/features/schedule/care-completion-time';

type Props = {
  petId?: string | undefined;
  careType: CareType | null;
  scheduledFor?: string;
  timeZone?: string;
  isCompleting: boolean;
  onClose: () => void;
  onComplete: (input: {
    durationMinutes: number | null;
    note: string | null;
    occurredAt?: string | null;
  }) => Promise<string | void>;
  title: string;
  visible: boolean;
};

export function TaskCompletionModal({
  petId,
  careType,
  scheduledFor,
  timeZone,
  isCompleting,
  onClose,
  onComplete,
  title,
  visible,
}: Props) {
  const { t, i18n } = useTranslation();
  const { isWide, width, fontScale } = useContentLayout('modal');
  const appearance =
    careType && careType !== 'health' ? checkInAppearance[careType] : null;
  const submitting = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [duration, setDuration] = useState('');
  const [timeChoice, setTimeChoice] = useState<
    'planned' | 'now' | 'other' | null
  >(null);
  const [customTime, setCustomTime] = useState(() => new Date().toISOString());
  const actualTime =
    timeChoice === 'planned'
      ? scheduledFor
      : timeChoice === 'now'
        ? null // The server records the first successful completion time.
        : timeChoice === 'other'
          ? customTime
          : undefined;
  const validTime =
    !scheduledFor ||
    timeChoice === 'now' ||
    Boolean(actualTime && isValidActualCareTime(actualTime));
  const formatTime = (value: string) =>
    new Intl.DateTimeFormat(i18n.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone,
    }).format(new Date(value));

  const durationValue = duration ? Number(duration) : null;
  const invalidDuration =
    durationValue !== null &&
    (!Number.isInteger(durationValue) ||
      durationValue < 1 ||
      durationValue > 1440);
  const submit = async () => {
    if (isCompleting || submitting.current || !validTime || invalidDuration)
      return;
    submitting.current = true;
    setError(null);
    try {
      const failure = await onComplete({
        durationMinutes: durationValue,
        note: note.trim() || null,
        ...(scheduledFor && actualTime !== undefined
          ? { occurredAt: actualTime }
          : {}),
      });
      // The presenter dismisses on success. Keep the draft mounted on failure.
      if (failure) setError(failure);
    } finally {
      submitting.current = false;
    }
  };

  const close = () => {
    if (!isCompleting && !submitting.current) onClose();
  };

  return (
    <Modal
      animationType="fade"
      onRequestClose={close}
      supportedOrientations={modalSupportedOrientations}
      transparent
      visible={visible}
    >
      <ModalScreen
        scroll={false}
        style={styles.overlay}
        contentContainerStyle={[styles.placement, isWide && styles.wide]}
      >
        <View
          accessibilityViewIsModal
          onAccessibilityEscape={close}
          style={styles.sheet}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            bounces={false}
            contentContainerStyle={styles.content}
          >
            <View style={styles.group}>
              <CareActivityHeader appearance={appearance} label={title} />
              {petId &&
              careType &&
              careType !== 'other' &&
              careType !== 'health' ? (
                <LastCare
                  petId={petId}
                  type={careType}
                  occurredAt={actualTime}
                />
              ) : null}
              {scheduledFor ? (
                <View style={styles.field}>
                  <AppText style={styles.label}>
                    {t('reminders.complete.actualTime.question')}
                  </AppText>
                  <View
                    accessibilityRole="radiogroup"
                    accessibilityLabel={t(
                      'reminders.complete.actualTime.question',
                    )}
                  >
                    {(['planned', 'now', 'other'] as const).map((choice) => {
                      const disabled =
                        isCompleting ||
                        (choice === 'planned' &&
                          !isValidActualCareTime(scheduledFor));
                      return (
                        <Pressable
                          accessibilityRole="radio"
                          accessibilityState={{
                            checked: timeChoice === choice,
                            disabled,
                          }}
                          disabled={disabled}
                          key={choice}
                          onPress={() => setTimeChoice(choice)}
                          style={({ pressed }) => [
                            styles.timeChoice,
                            disabled && styles.disabled,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View
                            style={[
                              styles.radio,
                              timeChoice === choice && styles.radioSelected,
                            ]}
                          />
                          <View style={styles.choiceCopy}>
                            <AppText style={styles.choiceTitle}>
                              {t(
                                `reminders.complete.actualTime.${choice}Choice`,
                              )}
                            </AppText>
                            {choice !== 'other' ? (
                              <AppText style={styles.hint}>
                                {choice === 'planned'
                                  ? formatTime(scheduledFor)
                                  : t('reminders.complete.actualTime.nowHint')}
                              </AppText>
                            ) : null}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                  {!isValidActualCareTime(scheduledFor) ? (
                    <AppText style={styles.hint}>
                      {t('reminders.complete.actualTime.futurePlanned')}
                    </AppText>
                  ) : null}
                  {timeChoice === 'other' ? (
                    <CareDateTimeField
                      checkIn
                      editable={!isCompleting}
                      updateWhileTyping
                      allowFutureMinutes={0}
                      error={
                        isValidActualCareTime(customTime)
                          ? undefined
                          : t('reminders.complete.actualTime.invalid')
                      }
                      label={t('care.fields.occurredAt')}
                      onChange={setCustomTime}
                      timeZone={timeZone}
                      value={customTime}
                    />
                  ) : null}
                </View>
              ) : null}

              {careType === 'walk' ? (
                <View style={styles.field}>
                  <AppText style={styles.label}>
                    {t('care.fields.duration')}
                  </AppText>
                  <TextInput
                    accessibilityLabel={t('care.fields.duration')}
                    editable={!isCompleting}
                    keyboardType="number-pad"
                    maxLength={4}
                    onChangeText={setDuration}
                    placeholder={t('care.form.durationPlaceholder')}
                    placeholderTextColor={homeColors.secondaryText}
                    style={[styles.input, invalidDuration && styles.invalid]}
                    value={duration}
                  />
                  {invalidDuration ? (
                    <AppText accessibilityRole="alert" style={styles.error}>
                      {t('care.validation.durationInvalid')}
                    </AppText>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.field}>
                <AppText style={styles.label}>
                  {t('reminders.complete.note')}
                </AppText>
                <TextInput
                  accessibilityLabel={t('reminders.complete.note')}
                  editable={!isCompleting}
                  maxLength={200}
                  multiline
                  onChangeText={setNote}
                  placeholder={t('reminders.complete.notePlaceholder')}
                  placeholderTextColor={homeColors.secondaryText}
                  style={[styles.input, styles.note]}
                  textAlignVertical="top"
                  value={note}
                />
              </View>
            </View>
            {error ? (
              <AppText accessibilityRole="alert" style={styles.error}>
                {error}
              </AppText>
            ) : null}
            <View
              style={[
                styles.actions,
                (width < 360 || fontScale > 1.2) && styles.stacked,
              ]}
            >
              <AppButton
                disabled={isCompleting}
                label={t('common.cancel')}
                onPress={onClose}
                variant="secondary"
                style={styles.cancel}
              />
              <AppButton
                style={styles.confirm}
                disabled={!validTime || invalidDuration}
                label={t('reminders.complete.action')}
                loading={isCompleting}
                onPress={submit}
              />
            </View>
          </ScrollView>
        </View>
      </ModalScreen>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { backgroundColor: 'rgba(0,0,0,0.32)' },
  placement: {
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  wide: { justifyContent: 'center', paddingHorizontal: 20 },
  sheet: {
    maxHeight: '100%',
    borderRadius: 26,
    backgroundColor: homeColors.background,
    overflow: 'hidden',
  },
  content: { padding: 16, gap: 12 },
  group: {
    backgroundColor: homeColors.surface,
    padding: 18,
    gap: 14,
    borderRadius: 20,
  },
  field: { gap: 8 },
  label: {
    color: homeColors.text,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
  },
  timeChoice: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  choiceCopy: { flex: 1, gap: 2 },
  choiceTitle: { fontSize: 16, lineHeight: 22, color: homeColors.text },
  hint: { fontSize: 13, lineHeight: 18, color: homeColors.secondaryText },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: homeColors.secondaryText,
  },
  radioSelected: { borderWidth: 6, borderColor: homeColors.controlText },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.62 },
  input: {
    ...typography.body,
    minHeight: 50,
    backgroundColor: homeColors.controlSurface,
    color: homeColors.text,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  invalid: { borderWidth: 1, borderColor: homeColors.danger },
  error: { color: homeColors.danger, fontSize: 14, lineHeight: 20 },
  note: {
    minHeight: 68,
    backgroundColor: homeColors.surface,
    paddingHorizontal: 0,
    paddingTop: 2,
  },
  actions: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  stacked: { flexDirection: 'column-reverse' },
  cancel: {
    flexGrow: 1,
    minHeight: 50,
    paddingHorizontal: 12,
    backgroundColor: homeColors.controlSurface,
  },
  confirm: {
    flexGrow: 2,
    minHeight: 50,
    paddingHorizontal: 12,
    backgroundColor: homeColors.controlText,
  },
});

import { contentStyles } from '@/components/content-container';
import * as Crypto from 'expo-crypto';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  EditorAction,
  EditorStatus,
  ScheduleEditor,
} from '@/features/schedule/components/schedule-editor';
import { AppText } from '@/components/app-text';
import { getDeviceTimeZone, getLocalDateOnly } from '@/features/care/care-date';
import { PetSwitcherModal } from '@/features/pets/components/pet-switcher-modal';
import { NoPetState } from '@/features/pets/components/no-pet-state';
import { useCurrentPet } from '@/features/pets/use-current-pet';
import { stageScheduleReminderReturn } from '@/features/schedule/schedule-reminder-return';
import {
  getCareTaskNotificationPermission,
  requestCareTaskNotificationPermission,
  syncCareTaskNotifications,
} from '@/services/care-task-notifications';
import {
  hasShownCareTaskNotificationPreprompt,
  markCareTaskNotificationPrepromptShown,
} from '@/services/care-task-notification-store';
import { homeColors } from '@/theme/home-and-tabs';

import { useCreateCareTask } from './care-task-queries';
import {
  getNewReminderCompletionNavigation,
  getReminderFormCancelNavigation,
  type ReminderCompletionNavigation,
} from './reminder-navigation';
import type { CareTaskFormValues } from './care-task-schema';
import { CareTaskForm } from './components/care-task-form';
import { useAuth } from '../auth/auth-context';

function defaultValues(requestedDate?: string): CareTaskFormValues {
  const next = new Date(Date.now() + 60 * 60_000);
  next.setMinutes(Math.ceil(next.getMinutes() / 5) * 5, 0, 0);
  const date = /^\d{4}-\d{2}-\d{2}$/u.test(requestedDate ?? '')
    ? requestedDate!
    : getLocalDateOnly(next);
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const jsDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return {
    careType: 'feeding',
    category: 'standard',
    date,
    localTime: `${next.getHours().toString().padStart(2, '0')}:${next
      .getMinutes()
      .toString()
      .padStart(2, '0')}`,
    monthDay: String(day),
    note: '',
    scheduleType: 'once',
    title: '',
    weekDays: [jsDay === 0 ? 7 : jsDay],
    endMode: 'never',
    endsOn: date,
  };
}

export default function NewCareTaskScreen() {
  const params = useLocalSearchParams<{
    date?: string | string[];
    petId?: string | string[];
    returnTo?: string | string[];
    scheduleDate?: string | string[];
    scheduleDraftId?: string | string[];
    source?: string | string[];
  }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();
  const petsState = useCurrentPet();
  const createTask = useCreateCareTask();
  const requestedPetId = Array.isArray(params.petId)
    ? params.petId[0]
    : params.petId;
  const requestedDate = Array.isArray(params.date)
    ? params.date[0]
    : params.date;
  const requestedReturnTo = Array.isArray(params.returnTo)
    ? params.returnTo[0]
    : params.returnTo;
  const requestedScheduleDate = Array.isArray(params.scheduleDate)
    ? params.scheduleDate[0]
    : params.scheduleDate;
  const requestedScheduleDraftId = Array.isArray(params.scheduleDraftId)
    ? params.scheduleDraftId[0]
    : params.scheduleDraftId;
  const requestedSource = Array.isArray(params.source)
    ? params.source[0]
    : params.source;
  const [selectedPetId, setSelectedPetId] = useState<string | null>(() =>
    requestedPetId && petsState.pets.some((pet) => pet.id === requestedPetId)
      ? requestedPetId
      : petsState.currentPetId,
  );
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [showPermissionPrompt, setShowPermissionPrompt] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [timeZone] = useState(() => getDeviceTimeZone());
  const [values] = useState(() => defaultValues(requestedDate));
  const [taskId] = useState(() => Crypto.randomUUID());
  const effectivePetId = selectedPetId ?? petsState.currentPetId;
  const selectedPet =
    petsState.pets.find((pet) => pet.id === effectivePetId) ??
    petsState.currentPet;

  const applyNavigation = (navigation: ReminderCompletionNavigation) => {
    if (navigation.kind === 'back') {
      router.back();
    } else {
      router.replace(navigation.href as Href);
    }
  };
  const finish = () =>
    applyNavigation(
      getNewReminderCompletionNavigation({
        canGoBack: router.canGoBack(),
        returnTo: requestedReturnTo,
        source: requestedSource,
      }),
    );
  const cancel = () =>
    applyNavigation(
      getReminderFormCancelNavigation(router.canGoBack(), '/reminders'),
    );

  const submit = async (formValues: CareTaskFormValues) => {
    if (!selectedPet) return;
    setSubmitError(null);
    try {
      await createTask.mutateAsync({
        petId: selectedPet.id,
        taskId,
        timeZone,
        values: formValues,
      });
      if (
        requestedSource === 'schedule' &&
        requestedScheduleDraftId &&
        requestedScheduleDate
      ) {
        stageScheduleReminderReturn({
          draftId: requestedScheduleDraftId,
          petId: selectedPet.id,
          scheduleDate: requestedScheduleDate,
          taskId,
        });
      }
      const permission = await getCareTaskNotificationPermission();
      const hasShownPreprompt = user
        ? await hasShownCareTaskNotificationPreprompt(user.id)
        : true;
      if (permission === 'undetermined' && user && !hasShownPreprompt) {
        setShowPermissionPrompt(true);
      } else {
        finish();
      }
    } catch {
      setSubmitError(t('reminders.errors.save'));
    }
  };

  const allowNotifications = async () => {
    if (user) {
      await markCareTaskNotificationPrepromptShown(user.id).catch(
        () => undefined,
      );
    }
    await requestCareTaskNotificationPermission().catch(() => 'denied');
    if (user) {
      await syncCareTaskNotifications(user.id).catch(() => undefined);
    }
    setShowPermissionPrompt(false);
    finish();
  };

  const deferNotifications = async () => {
    if (user) {
      await markCareTaskNotificationPrepromptShown(user.id).catch(
        () => undefined,
      );
    }
    setShowPermissionPrompt(false);
    finish();
  };

  return (
    <>
      {selectedPet ? (
        <CareTaskForm
          title={t('reminders.new.title')}
          subtitle={t('reminders.new.subtitle')}
          pet={selectedPet}
          onSwitchPet={() => setIsSwitcherOpen(true)}
          onBack={cancel}
          initialValues={values}
          onSubmit={submit}
          submitError={submitError}
          timeZone={timeZone}
        />
      ) : (
        <ScheduleEditor title={t('reminders.new.title')} onBack={cancel}>
          {petsState.isPending && !petsState.isError ? (
            <EditorStatus message={t('common.loading')} />
          ) : petsState.isError ? (
            <EditorStatus
              message={t('reminders.errors.load')}
              retry={() => void petsState.refetch()}
            />
          ) : (
            <NoPetState
              petsState={petsState}
              title={t('care.empty.noPetTitle')}
              body={t('care.empty.noPetBody')}
            />
          )}
        </ScheduleEditor>
      )}

      <PetSwitcherModal
        canAddPet={petsState.canAddPet}
        currentPetId={selectedPet?.id ?? null}
        onAddPet={() => {
          setIsSwitcherOpen(false);
          router.push('/pets/new');
        }}
        onClose={() => setIsSwitcherOpen(false)}
        onSelectPet={(petId) => {
          setSelectedPetId(petId);
          petsState.setCurrentPetId(petId);
          setIsSwitcherOpen(false);
        }}
        pets={petsState.pets}
        visible={isSwitcherOpen}
      />

      <Modal
        animationType="fade"
        transparent
        visible={showPermissionPrompt}
        onRequestClose={() => void deferNotifications()}
      >
        <View style={styles.overlay}>
          <View style={styles.permissionCard}>
            <ScrollView contentContainerStyle={styles.prompt} bounces={false}>
              <AppText accessibilityRole="header" style={styles.promptTitle}>
                {t('reminders.permission.promptTitle')}
              </AppText>
              <AppText style={styles.promptBody}>
                {t('reminders.permission.promptBody')}
              </AppText>
              <EditorAction
                tone="save"
                label={t('reminders.permission.allow')}
                onPress={() => void allowNotifications()}
              />
              <EditorAction
                label={t('reminders.permission.later')}
                onPress={() => void deferNotifications()}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.32)',
    padding: 24,
  },
  permissionCard: {
    ...contentStyles.modal,
    maxHeight: '80%',
    backgroundColor: homeColors.surface,
    borderRadius: 24,
    overflow: 'hidden',
  },
  prompt: { gap: 10, padding: 22 },
  promptTitle: {
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '600',
    color: homeColors.text,
  },
  promptBody: {
    color: homeColors.secondaryText,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 6,
  },
});

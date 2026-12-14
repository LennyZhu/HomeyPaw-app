import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { useFeedback } from '@/components/feedback-provider';
import { useAuth } from '@/features/auth/auth-context';
import { usePets } from '@/features/pets/pet-queries';
import { logError } from '@/lib/logger';
import { homeColors } from '@/theme/home-and-tabs';

import type { CareFormValues } from './care-schema';
import { useCareLog, useUpdateCareLog } from './care-queries';
import { careLogLabel } from './care-types';
import { checkInAppearance } from './check-in-appearance';
import {
  CareEditor,
  CareEditorPet,
  CareActivityHeader,
} from './components/care-editor';
import { CareForm } from './components/care-form';

export default function EditCareScreen() {
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const { user } = useAuth();
  const { t } = useTranslation();
  const router = useRouter();
  const { showFeedback } = useFeedback();
  const logQuery = useCareLog(id);
  const petsQuery = usePets();
  const updateCare = useUpdateCareLog(id, logQuery.data?.time_zone);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const log = logQuery.data;
  const pet = petsQuery.data?.find((candidate) => candidate.id === log?.pet_id);
  const initialValues = useMemo<CareFormValues | null>(
    () =>
      log
        ? {
            durationMinutes: log.duration_minutes
              ? String(log.duration_minutes)
              : '',
            note: log.note ?? '',
            occurredAt: log.occurred_at,
          }
        : null,
    [log],
  );

  const title = t('care.edit.title');
  if (logQuery.isPending || petsQuery.isPending) {
    return (
      <CareEditor title={title}>
        <View style={styles.status}>
          <ActivityIndicator color={homeColors.controlText} />
          <AppText style={styles.message}>{t('care.loading.edit')}</AppText>
        </View>
      </CareEditor>
    );
  }

  if (!log || !pet || log.performed_by !== user?.id || !initialValues) {
    const loadFailed = logQuery.isError || petsQuery.isError;
    return (
      <CareEditor title={title}>
        <View style={styles.status}>
          <AppText accessibilityRole="alert" style={styles.message}>
            {loadFailed ? t('care.errors.load') : t('care.errors.authorOnly')}
          </AppText>
          {loadFailed ? (
            <AppButton
              label={t('common.retry')}
              style={styles.button}
              onPress={() => {
                if (logQuery.isError) void logQuery.refetch();
                if (petsQuery.isError) void petsQuery.refetch();
              }}
            />
          ) : null}
        </View>
      </CareEditor>
    );
  }

  const kind = log.care_type === 'health' ? log.health_subtype : log.care_type;
  return (
    <CareEditor title={title}>
      <CareEditorPet pet={pet} />
      <CareForm
        key={log.id}
        checkInHeader={
          <CareActivityHeader
            appearance={kind ? checkInAppearance[kind] : null}
            label={careLogLabel(log, t)}
          />
        }
        careType={log.care_type}
        timeZone={log.time_zone}
        allowFutureMinutes={0}
        healthSubtype={log.health_subtype}
        initialValues={initialValues}
        onSubmit={async (values) => {
          setSubmitError(null);
          try {
            await updateCare.mutateAsync(values);
            showFeedback(t('care.edit.saved'));
            router.replace('/care');
          } catch (error) {
            logError('care-update', error);
            setSubmitError(t('care.errors.update'));
          }
        }}
        petName={pet.name}
        submitError={submitError}
        submitLabel={t('common.save')}
      />
    </CareEditor>
  );
}

const styles = StyleSheet.create({
  status: { gap: 16, paddingVertical: 32 },
  message: { color: homeColors.secondaryText, textAlign: 'center' },
  button: { backgroundColor: homeColors.controlText },
});

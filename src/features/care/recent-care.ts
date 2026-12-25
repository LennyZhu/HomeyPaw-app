import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/features/auth/auth-context';
import { resolveHistoricalActorDisplayName } from '@/features/family/historical-actor';
import { requireSupabase } from '@/lib/supabase/client';
import type { CareType, HealthObservationType } from '@/types/database';
import { careKeys, fetchCarePerformers } from './care-queries';
import { careBounds } from './care-proximity';

export async function fetchRecentCare(
  petId: string,
  type: CareType,
  subtype: HealthObservationType | null,
  bounds?: NonNullable<ReturnType<typeof careBounds>>,
  excludeId?: string,
) {
  let query = requireSupabase()
    .from('care_logs')
    .select('id, occurred_at, time_zone, performed_by, duration_minutes')
    .eq('pet_id', petId)
    .eq('care_type', type);
  if (subtype) query = query.eq('health_subtype', subtype);
  if (bounds)
    query = query
      .gte('occurred_at', bounds.from)
      .lte('occurred_at', bounds.until);
  if (excludeId) query = query.neq('id', excludeId);
  const { data, error } = await query
    .order('occurred_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export type RecentCare = NonNullable<
  Awaited<ReturnType<typeof fetchRecentCare>>
>;

export function careTimestamp(log: RecentCare, language: string) {
  return new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: log.time_zone,
  }).format(new Date(log.occurred_at));
}

function ask(title: string, body: string, cancel: string, proceed: string) {
  return new Promise<boolean>((resolve) =>
    Alert.alert(
      title,
      body,
      [
        { text: cancel, style: 'cancel', onPress: () => resolve(false) },
        { text: proceed, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

type Check = {
  petId: string;
  type: CareType | null;
  source: 'manual' | 'reminder' | 'schedule';
  occurredAt?: string | null | undefined;
  careId?: string;
};

export function useCareCheck(petId: string | null | undefined) {
  const userId = useAuth().user?.id;
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const scope = useRef<object | null>(null);
  const busy = useRef(false);
  const [checking, setChecking] = useState(false);
  useFocusEffect(
    useCallback(() => {
      scope.current = petId && userId ? { petId, userId } : null;
      return () => {
        scope.current = null;
      };
    }, [petId, userId]),
  );

  async function confirm(input: Check) {
    const session = scope.current;
    if (!userId || !session || !petId || input.petId !== petId || busy.current)
      return false;
    const { type, source } = input;
    const bounds = careBounds(
      type,
      input.occurredAt ? Date.parse(input.occurredAt) : Date.now(),
    );
    if (!type || !bounds) return true;
    busy.current = true;
    setChecking(true);
    try {
      const log = await fetchRecentCare(
        petId,
        type,
        null,
        bounds,
        input.careId,
      ).catch(() => undefined);
      if (scope.current !== session) return false;
      if (log === null) return true;
      const proceed = t(
        source === 'manual' ? 'care.smart.save' : 'care.smart.complete',
      );
      if (log === undefined) {
        return (
          (await ask(
            t('care.smart.unavailable'),
            t('care.smart.verify'),
            t('common.cancel'),
            proceed,
          )) && scope.current === session
        );
      }
      const people = log.performed_by
        ? await client
            .fetchQuery({
              queryKey: careKeys.performers(userId, petId),
              queryFn: () => fetchCarePerformers(petId),
              staleTime: 30_000,
              retry: false,
            })
            .catch(() => null)
        : [];
      if (scope.current !== session) return false;
      const name =
        people &&
        resolveHistoricalActorDisplayName({
          actorId: log.performed_by,
          displayName: people.find((p) => p.userId === log.performed_by)
            ?.displayName,
          t,
        });
      const detail = [
        name,
        careTimestamp(log, i18n.language),
        log.duration_minutes &&
          t('care.durationMinutes', { count: log.duration_minutes }),
      ]
        .filter(Boolean)
        .join(' · ');
      const body = [
        detail,
        type === 'medicine' && t('care.smart.medicine'),
        t(`care.smart.${source}`),
      ]
        .filter(Boolean)
        .join('\n\n');
      return (
        (await ask(
          t('care.smart.confirm', { type: t(`care.types.${type}`) }),
          body,
          t('common.cancel'),
          proceed,
        )) && scope.current === session
      );
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }
  return { checking, confirm };
}

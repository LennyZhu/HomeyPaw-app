import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { useAuth } from '@/features/auth/auth-context';
import { usePetMembers } from '@/features/family/family-queries';
import { resolveHistoricalActorDisplayName } from '@/features/family/historical-actor';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';
import type { CareType, HealthObservationType } from '@/types/database';
import { careKeys, useCarePerformers } from '../care-queries';
import { careBounds, isNearby } from '../care-proximity';
import { careTimestamp, fetchRecentCare } from '../recent-care';

type Props = {
  petId: string;
  type: CareType;
  subtype?: HealthObservationType | null | undefined;
  occurredAt?: string | null | undefined;
};

export function LastCare({ petId, type, subtype = null, occurredAt }: Props) {
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const key = [...careKeys.all(user?.id), 'last', petId, type, subtype];
  const latest = useQuery({
    queryKey: key,
    queryFn: () => fetchRecentCare(petId, type, subtype),
    enabled: Boolean(user),
    retry: false,
    refetchOnMount: 'always',
    gcTime: 0,
  });
  const actual = occurredAt ? Date.parse(occurredAt) : now;
  // A newer log can hide a match close to a backdated entry.
  const bounds = occurredAt ? careBounds(type, actual) : null;
  const checkOlder = Boolean(
    user &&
    bounds &&
    latest.data &&
    Date.parse(latest.data.occurred_at) > Date.parse(bounds.until),
  );
  const older = useQuery({
    queryKey: [...key, bounds?.from],
    enabled: checkOlder,
    queryFn: () => fetchRecentCare(petId, type, subtype, bounds!),
    retry: false,
    gcTime: 0,
  });
  const log =
    checkOlder && older.data && !older.isError ? older.data : latest.data;
  const actor = log?.performed_by;
  const performers = useCarePerformers(actor ? petId : null);
  const members = usePetMembers(actor ? petId : null);
  if (!user || !log || latest.isError) return null;
  const name =
    actor && !performers.data
      ? null
      : resolveHistoricalActorDisplayName({
          actorId: log.performed_by,
          displayName: performers.data?.find((p) => p.userId === actor)
            ?.displayName,
          t,
        });
  const member = members.data?.find((m) => m.userId === actor);
  const recent = isNearby(type, log.occurred_at, actual);
  const minutes = Math.floor((now - Date.parse(log.occurred_at)) / 60000);
  const relative =
    minutes < 0 || minutes >= 1440
      ? null
      : minutes === 0
        ? t('care.smart.now')
        : minutes < 60
          ? t('care.smart.minutes', { count: minutes })
          : t('care.smart.hours', { count: Math.floor(minutes / 60) });
  return (
    <View style={[styles.panel, recent && styles.warning]}>
      {name ? (
        <Avatar
          accessibilityLabel={name}
          name={name}
          size={26}
          fallbackColors={journalAvatarColors}
          source={
            member?.avatarPath
              ? createStorageImageSource(
                  profileAvatarBucket,
                  member.avatarPath,
                  member.avatarUrl,
                )
              : null
          }
        />
      ) : null}
      <View style={styles.copy}>
        <AppText style={[styles.title, recent && styles.ink]}>
          {[t(recent ? 'care.smart.near' : 'care.smart.last'), name, relative]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
        <AppText style={[styles.detail, recent && styles.ink]}>
          {[
            careTimestamp(log, i18n.language),
            log.duration_minutes &&
              t('care.durationMinutes', { count: log.duration_minutes }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
        {recent && type === 'medicine' ? (
          <AppText style={[styles.detail, styles.ink]}>
            {t('care.smart.medicine')}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: homeColors.background,
  },
  warning: { backgroundColor: '#FFF4DF' },
  copy: { flex: 1, gap: 2 },
  title: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    color: homeColors.text,
  },
  detail: { fontSize: 13, lineHeight: 18, color: homeColors.secondaryText },
  ink: { color: '#805B26' },
});

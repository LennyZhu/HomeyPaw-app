import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { FamilyNotice } from './family-management-layout';
import { useCurrentFamily } from './use-current-family';

export default function FamiliesScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { backendCapability, capabilityQuery, familiesQuery, petsQuery } =
    useCurrentFamily();
  const access = familiesQuery.data?.[0];
  const soleFamilyId =
    familiesQuery.data?.length === 1 ? access?.family.id : null;

  useEffect(() => {
    if (
      backendCapability === 'FAMILY_MULTI_PET' &&
      familiesQuery.isSuccess &&
      petsQuery.isSuccess &&
      soleFamilyId
    ) {
      router.replace({
        pathname: '/families/[id]',
        params: { id: soleFamilyId },
      });
    }
  }, [
    backendCapability,
    familiesQuery.isSuccess,
    petsQuery.isSuccess,
    router,
    soleFamilyId,
  ]);

  if (capabilityQuery.isError || petsQuery.isError) {
    return (
      <FamilyNotice
        icon="cloud-offline-outline"
        body={t('family.lifecycle.loadError')}
        primary={{
          label: t('common.retry'),
          onPress: () => {
            void capabilityQuery.refetch();
            if (!capabilityQuery.isError) void petsQuery.refetch();
          },
        }}
      />
    );
  }
  if (capabilityQuery.isPending || petsQuery.isPending) {
    return <FamilyNotice body={t('family.lifecycle.loading')} />;
  }

  if (backendCapability === 'LEGACY_PET') {
    return (
      <FamilyNotice
        icon="people-outline"
        body={t('family.bridge.legacyNotice')}
        primary={{
          label: t('profile.myPets'),
          onPress: () => router.push('/pets'),
        }}
        secondary={{
          label: t('family.join.action'),
          onPress: () => router.push('/join-family'),
        }}
      />
    );
  }

  if (
    familiesQuery.isPending ||
    (soleFamilyId && familiesQuery.isSuccess && petsQuery.isSuccess)
  ) {
    return <FamilyNotice body={t('family.lifecycle.loading')} />;
  }

  if (familiesQuery.isError || (familiesQuery.data?.length ?? 0) > 1) {
    return (
      <FamilyNotice
        icon="alert-circle-outline"
        body={t('family.lifecycle.loadError')}
        primary={{
          label: t('common.retry'),
          onPress: () => {
            void familiesQuery.refetch();
            void petsQuery.refetch();
          },
        }}
      />
    );
  }

  return (
    <FamilyNotice
      icon="people-outline"
      title={t('family.lifecycle.noFamilies')}
      body={t('family.single.noFamilyBody')}
      primary={{
        label: t('family.create.action'),
        onPress: () => router.push('/families/new'),
      }}
      secondary={{
        label: t('family.join.action'),
        onPress: () => router.push('/join-family'),
      }}
    />
  );
}

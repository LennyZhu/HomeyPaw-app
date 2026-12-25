import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/empty-state';

type Props = {
  petsState: { currentFamilyId: string | null; canAddPet: boolean };
  title: string;
  body: string;
};

export function NoPetState({ petsState, title, body }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  // With no selected family the existing new-pet route handles family setup
  // and the legacy first-pet flow. Only owners can add to a selected family.
  const canStart = !petsState.currentFamilyId || petsState.canAddPet;
  return (
    <EmptyState
      title={title}
      body={canStart ? body : t('pets.create.ownerOnly')}
      icon="paw-outline"
      {...(canStart
        ? {
            actionLabel: t('pets.empty.action'),
            onActionPress: () => router.push('/pets/new'),
          }
        : {})}
    />
  );
}

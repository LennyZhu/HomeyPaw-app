import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useFeedback } from '@/components/feedback-provider';

import { ProfileForm } from './components/profile-form';

export default function EditProfileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { showFeedback } = useFeedback();

  return (
    <ProfileForm
      onBack={() => router.back()}
      onSaved={() => {
        showFeedback(t('profile.edit.saved'));
        router.back();
      }}
      primaryLabel={t('common.save')}
    />
  );
}

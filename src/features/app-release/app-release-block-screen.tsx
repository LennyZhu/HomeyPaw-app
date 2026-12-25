import { useState } from 'react';
import { Alert, Linking, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppStatusMessage } from '@/components/app-status-message';
import { Screen } from '@/components/screen';
import { HOMEYPAW_APP_STORE_URL } from '@/features/profile/about-update';
import { homeColors } from '@/theme/home-and-tabs';

type Props = {
  mode: 'upgrade' | 'maintenance';
  message: string | null;
  recheck: () => Promise<void>;
};

export function AppReleaseBlockScreen({ mode, message, recheck }: Props) {
  const { t } = useTranslation();
  const [checking, setChecking] = useState(false);
  const openStore = async () => {
    try {
      await Linking.openURL(HOMEYPAW_APP_STORE_URL);
    } catch {
      Alert.alert(t('common.error'), t('about.appStoreOpenError'));
    }
  };
  const checkAgain = async () => {
    setChecking(true);
    try {
      await recheck();
    } finally {
      setChecking(false);
    }
  };
  const checkAction = {
    label: t('appRelease.checkAgain'),
    loading: checking,
    onPress: () => void checkAgain(),
  };
  return (
    <Screen
      modal
      scroll
      style={styles.screen}
      contentContainerStyle={styles.content}
    >
      <AppStatusMessage
        title={t(`appRelease.${mode}.title`)}
        body={message || t(`appRelease.${mode}.body`)}
        {...(mode === 'upgrade'
          ? {
              primary: {
                label: t('about.openAppStore'),
                onPress: () => void openStore(),
              },
              secondary: checkAction,
            }
          : { primary: checkAction })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  content: {
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
});

import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { AppStatusMessage } from '@/components/app-status-message';
import i18n from '@/i18n';
import { logError } from '@/lib/logger';
import { homeColors } from '@/theme/home-and-tabs';

type GlobalErrorScreenProps = {
  error: Error;
  retry: () => void;
};

export function GlobalErrorScreen({ error, retry }: GlobalErrorScreenProps) {
  useEffect(() => {
    logError('root-render-boundary', error);
    void SplashScreen.hideAsync();
  }, [error]);

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      bounces={false}
    >
      <AppStatusMessage
        title={i18n.t('globalError.title')}
        body={i18n.t('globalError.body')}
        primary={{ label: i18n.t('common.retry'), onPress: retry }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: homeColors.background },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 56,
  },
});

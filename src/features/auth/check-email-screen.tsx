import { useLocalSearchParams, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { homeColors as colors } from '@/theme/home-and-tabs';

import { AuthScreen, AuthSubmit } from './components/auth-screen';

export default function CheckEmailScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { email } = useLocalSearchParams<{ email?: string }>();

  return (
    <AuthScreen
      account="recovery"
      subtitle={t('auth.checkEmail.subtitle')}
      title={t('auth.checkEmail.title')}
    >
      {email ? (
        <View style={styles.recipient}>
          <Ionicons
            accessible={false}
            name="mail-outline"
            size={21}
            color={colors.controlSecondaryText}
          />
          <AppText selectable style={styles.email} variant="callout">
            {email}
          </AppText>
        </View>
      ) : null}
      <AppText style={styles.body} variant="subheadline">
        {t('auth.checkEmail.body')}
      </AppText>
      <AuthSubmit
        label={t('auth.checkEmail.backToSignIn')}
        onPress={() => router.replace('/sign-in')}
      />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  recipient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 16,
  },
  email: { color: colors.text, flexShrink: 1, fontWeight: '500' },
  body: { textAlign: 'center', color: colors.secondaryText, lineHeight: 22 },
});

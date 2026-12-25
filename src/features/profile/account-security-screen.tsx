import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { SettingsRow } from '@/components/settings-row';
import { Screen } from '@/components/screen';
import { useAuth } from '@/features/auth/auth-context';
import { familyLabel } from '@/features/family/family-label';
import { useFamilies } from '@/features/family/family-queries';
import { usePets } from '@/features/pets/pet-queries';
import { requireSupabase } from '@/lib/supabase/client';
import { homeColors } from '@/theme/home-and-tabs';

export default function AccountSecurityScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { signOut, user } = useAuth();
  const { bottom } = useSafeAreaInsets();
  const email = user?.email ?? t('profile.emailUnavailable');
  const familiesQuery = useFamilies();
  const petsQuery = usePets();
  const ownedFamily = familiesQuery.data?.find(
    (access) => access.membership.role === 'owner',
  )?.family;
  const [isDeleting, setIsDeleting] = useState(false);
  const [ownerBlocked, setOwnerBlocked] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [webConfirmationStep, setWebConfirmationStep] = useState<0 | 1 | 2>(0);

  const deleteAccount = async () => {
    setDeleteError(null);
    setIsDeleting(true);

    try {
      const { error } = await requireSupabase().functions.invoke(
        'delete-account',
        { body: { confirmation: 'DELETE_MY_ACCOUNT' } },
      );

      if (error) {
        const context = (
          error as {
            context?: { status?: number; json?: () => Promise<unknown> };
          }
        ).context;
        const payload =
          context?.status === 409 && context.json
            ? await context.json().catch(() => null)
            : null;
        if (
          context?.status === 409 &&
          payload &&
          typeof payload === 'object' &&
          'error' in payload &&
          payload.error === 'ACCOUNT_OWNS_FAMILY'
        ) {
          setOwnerBlocked(true);
          setWebConfirmationStep(0);
          await familiesQuery.refetch();
          await petsQuery.refetch();
          return;
        }
        throw error;
      }

      await signOut().catch(() => undefined);
    } catch {
      if (Platform.OS === 'web') {
        setDeleteError(t('accountSecurity.deleteError'));
      } else {
        Alert.alert(t('common.error'), t('accountSecurity.deleteError'));
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const confirmDeletionAgain = () => {
    Alert.alert(
      t('accountSecurity.finalConfirmTitle'),
      t('accountSecurity.finalConfirmBody'),
      [
        { style: 'cancel', text: t('common.cancel') },
        {
          style: 'destructive',
          text: t('accountSecurity.deleteAction'),
          onPress: () => void deleteAccount(),
        },
      ],
    );
  };

  const confirmDeletion = () => {
    if (Platform.OS === 'web') {
      setDeleteError(null);
      setWebConfirmationStep(1);
      return;
    }

    Alert.alert(
      t('accountSecurity.confirmTitle'),
      t('accountSecurity.confirmBody'),
      [
        { style: 'cancel', text: t('common.cancel') },
        {
          style: 'destructive',
          text: t('common.continue'),
          onPress: confirmDeletionAgain,
        },
      ],
    );
  };

  return (
    <Screen style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <IconButton
          accessibilityLabel={t('common.back')}
          icon="chevron-back"
          color={homeColors.text}
          size={26}
          style={styles.back}
          onPress={() =>
            router.canGoBack() ? router.back() : router.navigate('/profile')
          }
        />
        <AppText accessibilityRole="header" style={styles.title}>
          {t('accountSecurity.title')}
        </AppText>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: bottom + 24 }]}
      >
        <View style={styles.section}>
          <AppText accessibilityRole="header" style={styles.sectionTitle}>
            {t('auth.fields.email')}
          </AppText>
          <View style={[styles.group, styles.identity]}>
            <Ionicons
              accessible={false}
              name="mail-outline"
              size={22}
              color={homeColors.controlText}
            />
            <AppText style={styles.email} accessibilityLabel={email}>
              {email}
            </AppText>
          </View>
        </View>

        {ownerBlocked ? (
          <View style={[styles.group, styles.resolution]}>
            <AppText accessibilityRole="alert" style={styles.heading}>
              {t('accountSecurity.ownsFamilyTitle')}
            </AppText>
            <AppText style={styles.detail} tone="secondary">
              {t('accountSecurity.ownsFamilyBody')}
            </AppText>
            {ownedFamily ? (
              <View style={styles.divider}>
                <SettingsRow
                  neutral
                  last
                  icon="people-outline"
                  label={t('family.lifecycle.manage')}
                  subtitle={familyLabel(ownedFamily, petsQuery.data ?? [], t)}
                  onPress={() => router.push('/families')}
                />
              </View>
            ) : null}
            {familiesQuery.isError || petsQuery.isError ? (
              <AppText
                accessibilityRole="alert"
                style={styles.error}
                tone="error"
              >
                {t('family.lifecycle.loadError')}
              </AppText>
            ) : null}
          </View>
        ) : null}

        <View style={styles.section}>
          <AppText accessibilityRole="header" style={styles.sectionTitle}>
            {t('accountSecurity.dangerZone')}
          </AppText>
          <View style={styles.group}>
            {Platform.OS === 'web' && webConfirmationStep > 0 ? (
              <View style={styles.confirmation}>
                <AppText style={styles.heading} accessibilityRole="header">
                  {webConfirmationStep === 1
                    ? t('accountSecurity.confirmTitle')
                    : t('accountSecurity.finalConfirmTitle')}
                </AppText>
                <AppText style={styles.detail}>
                  {webConfirmationStep === 1
                    ? t('accountSecurity.confirmBody')
                    : t('accountSecurity.finalConfirmBody')}
                </AppText>
                <View style={styles.actions}>
                  <AppButton
                    disabled={isDeleting}
                    label={t('common.cancel')}
                    onPress={() => setWebConfirmationStep(0)}
                    variant="secondary"
                    style={styles.cancel}
                  />
                  <AppButton
                    label={
                      webConfirmationStep === 1
                        ? t('common.continue')
                        : t('accountSecurity.deleteAction')
                    }
                    loading={isDeleting}
                    onPress={() => {
                      if (webConfirmationStep === 1) {
                        setWebConfirmationStep(2);
                      } else {
                        void deleteAccount();
                      }
                    }}
                    variant="danger"
                    style={styles.confirmDelete}
                  />
                </View>
              </View>
            ) : (
              <SettingsRow
                neutral
                danger
                last
                icon="trash-outline"
                accessibilityLabel={`${t('accountSecurity.dangerZone')}: ${t('accountSecurity.deleteAction')}`}
                label={t('accountSecurity.deleteAction')}
                busy={isDeleting}
                onPress={confirmDeletion}
              />
            )}
          </View>
          <AppText style={styles.note} tone="secondary">
            {t('accountSecurity.deleteDescription')}
          </AppText>
          {deleteError ? (
            <AppText
              accessibilityRole="alert"
              style={[styles.note, styles.error]}
              tone="error"
              variant="footnote"
            >
              {deleteError}
            </AppText>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  content: { paddingHorizontal: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  back: { backgroundColor: 'transparent' },
  spacer: { width: 44 },
  title: {
    flex: 1,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    textAlign: 'center',
    color: homeColors.text,
  },
  scroll: { paddingHorizontal: 20, paddingTop: 12, gap: 24 },
  section: { gap: 7 },
  sectionTitle: {
    marginHorizontal: 16,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: homeColors.secondaryText,
  },
  group: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingVertical: 14,
  },
  email: {
    flex: 1,
    minWidth: 0,
    color: homeColors.text,
    fontSize: 16,
    lineHeight: 23,
  },
  resolution: { paddingTop: 16, paddingBottom: 8, gap: 10 },
  heading: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: homeColors.text,
  },
  detail: { fontSize: 14, lineHeight: 21, color: homeColors.secondaryText },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeColors.border,
  },
  note: {
    marginHorizontal: 16,
    fontSize: 13,
    lineHeight: 19,
    color: homeColors.secondaryText,
  },
  error: { color: homeColors.danger, paddingBottom: 8 },
  confirmation: { paddingVertical: 16, gap: 12 },
  actions: { gap: 10, marginTop: 4 },
  cancel: { backgroundColor: homeColors.controlSurface },
  confirmDelete: { backgroundColor: homeColors.danger },
});

import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { useFeedback } from '@/components/feedback-provider';
import { AuthField } from '@/features/auth/components/auth-field';
import {
  AuthScreen,
  AuthSecondaryAction,
  AuthSubmit,
} from '@/features/auth/components/auth-screen';
import { FormMessage } from '@/features/auth/components/form-message';
import { useAuth } from '@/features/auth/auth-context';
import { useCurrentFamilyStore } from '@/stores/current-family-store';
import { useCurrentPetStore } from '@/stores/current-pet-store';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';

import {
  petFamilyKeys,
  type InvitePreview,
  previewInvite,
  useJoinPet,
} from './family-queries';
import {
  isFamilyMemberLimitError,
  isFreeFamilyMemberLimitError,
} from './family-member-limit';
import { isAlreadyInFamilyError } from './family-single-membership';
import { useCurrentFamily } from './use-current-family';

function normalizeCode(value: string) {
  return value
    .toUpperCase()
    .replace(/[^23456789ABCDEFGHJKLMNPQRSTUVWXYZ]/g, '')
    .slice(0, 8);
}

async function isInvalidInviteError(error: unknown) {
  if (error instanceof FunctionsHttpError) {
    if (error.context.status >= 500) return false;

    try {
      const body: unknown = await error.context.clone().json();
      return Boolean(
        body &&
        typeof body === 'object' &&
        'error' in body &&
        typeof body.error === 'string' &&
        /^invite_invalid$/i.test(body.error),
      );
    } catch {
      return false;
    }
  }

  return Boolean(
    error &&
    typeof error === 'object' &&
    'message' in error &&
    /\binvite_invalid\b/i.test(String(error.message)),
  );
}

export default function JoinFamilyScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { showFeedback } = useFeedback();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const joinPet = useJoinPet();
  const familyContext = useCurrentFamily();
  const setCurrentFamilyId = useCurrentFamilyStore(
    (state) => state.setCurrentFamilyId,
  );
  const setCurrentPetId = useCurrentPetStore((state) => state.setCurrentPetId);
  const [code, setCode] = useState('');
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handlePreview = async () => {
    const normalized = normalizeCode(code);
    setErrorMessage(null);

    if (normalized.length !== 8) {
      setErrorMessage(t('family.errors.invalidInvite'));
      return;
    }

    setIsPreviewing(true);
    try {
      const result = await queryClient.fetchQuery({
        queryFn: () => previewInvite(normalized),
        queryKey: petFamilyKeys.invitePreview(user?.id, normalized),
        staleTime: 30_000,
      });
      setSubmittedCode(normalized);
      setPreview(result);
    } catch (error) {
      setPreview(null);
      setSubmittedCode(null);
      setErrorMessage(
        isAlreadyInFamilyError(error)
          ? t('family.single.alreadyInFamily')
          : (await isInvalidInviteError(error))
            ? t('family.errors.invalidInvite')
            : error instanceof FunctionsFetchError
              ? t('family.errors.network')
              : t('family.errors.verifyUnavailable'),
      );
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleJoin = async () => {
    if (!submittedCode || !preview) {
      return;
    }

    setErrorMessage(null);
    try {
      const result = await joinPet.mutateAsync(submittedCode);
      if (result.familyId) {
        setCurrentFamilyId(result.familyId, user?.id ?? null);
      }
      setCurrentPetId(result.petId, user?.id ?? null);
      const message =
        result.status === 'already_member'
          ? t('family.join.alreadyMember', { name: result.petName })
          : t('family.join.joined', { name: result.petName });

      showFeedback(message);
      router.replace(`/pets/${result.petId}`);
    } catch (error) {
      setErrorMessage(
        isAlreadyInFamilyError(error)
          ? t('family.single.alreadyInFamily')
          : isFreeFamilyMemberLimitError(error)
            ? t('family.errors.freeMemberLimit')
            : isFamilyMemberLimitError(error)
              ? t('family.errors.memberLimit')
              : (await isInvalidInviteError(error))
                ? t('family.errors.invalidInvite')
                : t('family.errors.network'),
      );
    }
  };

  const title = t('family.join.title');
  if (
    familyContext.capabilityQuery.isError ||
    familyContext.petsQuery.isError ||
    (familyContext.backendCapability === 'FAMILY_MULTI_PET' &&
      familyContext.familiesQuery.isError)
  ) {
    return (
      <AuthScreen account="family" title={title}>
        <FormMessage account message={t('family.lifecycle.loadError')} />
        <AuthSubmit
          label={t('common.retry')}
          onPress={() => {
            void familyContext.capabilityQuery.refetch();
            if (familyContext.capabilityQuery.isError) return;
            if (familyContext.backendCapability === 'FAMILY_MULTI_PET') {
              void familyContext.familiesQuery.refetch();
            }
            void familyContext.petsQuery.refetch();
          }}
        />
      </AuthScreen>
    );
  }
  if (
    familyContext.capabilityQuery.isPending ||
    familyContext.petsQuery.isPending ||
    (familyContext.backendCapability === 'FAMILY_MULTI_PET' &&
      familyContext.familiesQuery.isPending)
  ) {
    return (
      <AuthScreen
        account="family"
        title={title}
        subtitle={t('family.lifecycle.loading')}
      >
        <ActivityIndicator color={homeColors.secondaryText} />
      </AuthScreen>
    );
  }
  if (familyContext.currentFamilyId) {
    return (
      <AuthScreen
        account="family"
        title={title}
        subtitle={t('family.single.alreadyInFamily')}
      >
        <AuthSubmit
          label={t('family.lifecycle.manage')}
          onPress={() => router.replace('/families')}
        />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      account="family"
      title={title}
      subtitle={preview ? '' : t('family.join.subtitle')}
    >
      <AuthField
        grouped
        label={t('family.join.codeLabel')}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={8}
        editable={!isPreviewing && !joinPet.isPending}
        onChangeText={(value) => {
          setCode(normalizeCode(value));
          setPreview(null);
          setSubmittedCode(null);
          setErrorMessage(null);
        }}
        placeholder={t('family.join.codePlaceholder')}
        returnKeyType="done"
        style={code ? styles.code : undefined}
        value={code}
      />
      {preview ? (
        <View style={styles.preview}>
          <View style={styles.identity}>
            <Avatar
              accessibilityLabel={t('pets.avatar.accessibility', {
                name: preview.petName,
              })}
              name={preview.petName}
              fallbackColors={journalAvatarColors}
              size={64}
              source={preview.avatarUrl ?? undefined}
            />
            <View style={styles.details}>
              <AppText style={styles.name}>{preview.petName}</AppText>
              <AppText style={styles.meta}>
                {preview.petBreed
                  ? `${preview.petBreed} · ${t(`pets.codes.${preview.petSpecies}`)}`
                  : t(`pets.codes.${preview.petSpecies}`)}
              </AppText>
            </View>
          </View>
          <AppText style={styles.invitation} accessibilityLiveRegion="polite">
            {t('family.join.invitedBy', {
              inviter: preview.inviterDisplayName,
              name: preview.petName,
            })}
          </AppText>
        </View>
      ) : null}
      {errorMessage ? <FormMessage account message={errorMessage} /> : null}
      {preview ? (
        <AuthSubmit
          label={t('family.join.confirm')}
          loading={joinPet.isPending}
          onPress={() => void handleJoin()}
        />
      ) : (
        <AuthSubmit
          disabled={code.length !== 8}
          label={t('common.continue')}
          loading={isPreviewing}
          onPress={() => {
            Keyboard.dismiss();
            void handlePreview();
          }}
        />
      )}
      <AuthSecondaryAction
        label={t('common.cancel')}
        onPress={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace('/profile');
          }
        }}
      />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  code: { letterSpacing: 1.5, fontWeight: '600' },
  preview: {
    backgroundColor: homeColors.surface,
    borderRadius: 18,
    padding: 18,
    gap: 14,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    flexWrap: 'wrap',
  },
  details: { flexGrow: 1, flexBasis: 120, flexShrink: 1, gap: 3 },
  name: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600',
    color: homeColors.text,
  },
  meta: { fontSize: 14, lineHeight: 20, color: homeColors.secondaryText },
  invitation: {
    fontSize: 15,
    lineHeight: 22,
    color: homeColors.controlSecondaryText,
  },
});

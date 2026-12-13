import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { useContentLayout } from '@/components/content-container';
import { useFeedback } from '@/components/feedback-provider';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { useAuth } from '@/features/auth/auth-context';
import {
  freeFamilyMemberLimit,
  plusFamilyMemberLimit,
} from '@/features/family/family-member-limit';
import { useCurrentFamily } from '@/features/family/use-current-family';
import { homeColors } from '@/theme/home-and-tabs';
import { FamilyStorageSummary } from './components/family-storage-summary';
import { FamilyPlusBadge } from './components/family-plus-badge';
import { useFamilyPlus } from './use-family-plus';
import { emptyFamilyPlusServerSnapshot } from './family-plus-data';
import {
  isFamilyPlusAvailable,
  isFamilyPlusSandbox,
  isFamilyPlusRelease,
} from './family-plus-environment';
import {
  useFamilyPlusPurchases,
  type FamilyPlusPurchases,
} from './use-family-plus-purchases';
import {
  canSelectFamilyPlusPlan,
  familyPlusPrice,
  familyPlanStorageBytes,
  formatStorageBytes,
  yearlyPriceDetail,
  familyPlusIdentity,
  familyPlusTransition,
  familyPlusBenefitsTitle,
  type FamilyPlusAction,
  type FamilyPlusPeriod,
  type FamilyPlusRole,
  type FamilyPlusSnapshot,
} from './family-plus-presentation';
import {
  canUseFamilyPlusPreview,
  familyPlusPreviewAction,
  familyPlusPreviewScenes,
  familyPlusPreviewSnapshot,
  type FamilyPlusPreviewScene,
} from './family-plus-preview';

// Existing published policy addresses; no payment or provider URL here.
export const familyPlusLegalLinks = {
  terms: 'https://homeypaw.vercel.app/terms',
  privacy: 'https://homeypaw.vercel.app/privacy',
} as const;

export default function FamilyPlusScreen() {
  if (!isFamilyPlusAvailable()) return null;
  return <FamilyPlusDevelopmentScreen />;
}

function FamilyPlusDevelopmentScreen() {
  const { user } = useAuth();
  const context = useCurrentFamily();
  const preview = useFamilyPlus({
    userId: user?.id ?? null,
    familyId: context.currentFamilyId,
    role: context.currentMembership?.role ?? null,
    loading: context.familiesQuery.isPending,
    error: context.familiesQuery.isError,
  });
  return (
    <FamilyPlusPreview
      key={`${user?.id}:${context.currentFamilyId}:${context.currentMembership?.role}`}
      initialRole={context.currentMembership?.role ?? null}
      hasFamily={Boolean(context.currentFamilyId && context.currentMembership)}
      familyLoading={context.familiesQuery.isPending}
      familyError={context.familiesQuery.isError}
      retryFamily={() => void context.familiesQuery.refetch()}
      scene={preview.scene}
      onSceneChange={preview.setScene}
      mode={preview.mode}
      serverSnapshot={preview.mode === 'server' ? preview.snapshot : null}
      onServerMode={preview.setServerMode}
      onServerRetry={preview.retry}
      serverRole={preview.role}
      billingContext={{
        userId: user?.id ?? null,
        familyId: context.currentFamilyId,
      }}
    />
  );
}

export function FamilyPlusPreview({
  initialRole,
  hasFamily,
  familyLoading,
  familyError,
  retryFamily,
  scene,
  onSceneChange,
  mode = 'preview',
  serverSnapshot,
  onServerMode,
  onServerRetry,
  serverRole,
  billing: suppliedBilling,
  billingContext,
  isolatedTest = false,
}: {
  initialRole: FamilyPlusRole;
  hasFamily: boolean;
  familyLoading: boolean;
  familyError: boolean;
  retryFamily: () => void;
  scene: FamilyPlusPreviewScene;
  onSceneChange: (scene: FamilyPlusPreviewScene) => void;
  mode?: 'preview' | 'server';
  serverSnapshot?: FamilyPlusSnapshot | null;
  onServerMode?: () => void;
  onServerRetry?: () => void;
  serverRole?: FamilyPlusRole;
  billing?: FamilyPlusPurchases | undefined;
  billingContext?: { userId: string | null; familyId: string | null };
  isolatedTest?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { showFeedback } = useFeedback();
  // This component is keyed by real user/Family/canonical role by its parent.
  // Purchase feedback, packages and pending UI cannot survive a scope change.
  const ownedBilling = useFamilyPlusPurchases({
    userId: billingContext?.userId ?? null,
    familyId: billingContext?.familyId ?? null,
    role: mode === 'server' ? (serverRole ?? null) : null,
    server:
      !suppliedBilling &&
      (isFamilyPlusSandbox() || isFamilyPlusRelease()) &&
      mode === 'server',
  });
  const billing =
    suppliedBilling ??
    (isFamilyPlusSandbox() || isFamilyPlusRelease() ? ownedBilling : undefined);
  const [role, setRole] = useState(initialRole);
  const [period, setPeriod] = useState<FamilyPlusPeriod>('yearly');
  const [toolsOpen, setToolsOpen] = useState(false);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const { fontScale, width } = useContentLayout();
  const stackedComparison = fontScale > 1.2 || width < 375;
  const familyReady =
    hasFamily && initialRole !== null && !familyLoading && !familyError;
  const previewRole = initialRole === 'owner' ? role : initialRole;
  const effectiveScene = familyLoading
    ? 'loading'
    : familyError
      ? 'error'
      : !hasFamily
        ? 'empty'
        : initialRole === null
          ? 'unavailable'
          : scene;
  const snapshot =
    mode === 'server'
      ? {
          ...(serverSnapshot ?? emptyFamilyPlusServerSnapshot),
          prices: billing?.prices ?? [],
        }
      : familyPlusPreviewSnapshot(__DEV__, effectiveScene);
  const locale = i18n.resolvedLanguage ?? 'zh-HK';
  // Only use a live limit for the corresponding tier. A transition quota
  // or unknown membership must not redefine either advertised plan.
  const current = familyPlusIdentity(snapshot, mode === 'preview' && __DEV__);
  const detailsRole = familyReady
    ? mode === 'server'
      ? (serverRole ?? null)
      : previewRole
    : null;
  const showsCharge =
    !['loading', 'empty', 'error', 'offline'].includes(effectiveScene) &&
    (mode === 'preview' || Boolean(billing)) &&
    canSelectFamilyPlusPlan(detailsRole, current.status) &&
    Boolean(familyPlusPrice(snapshot.prices, period));
  const liveLimit =
    snapshot.source === 'server' ? snapshot.storage?.limitBytes : undefined;
  const planInfo = {
    free: {
      limit: freeFamilyMemberLimit,
      capacity: formatStorageBytes(
        current.status === 'free' && liveLimit
          ? liveLimit
          : familyPlanStorageBytes.free,
        locale,
      ),
    },
    plus: {
      limit: plusFamilyMemberLimit,
      capacity: formatStorageBytes(
        current.showBadge && liveLimit
          ? liveLimit
          : familyPlanStorageBytes.plus,
        locale,
      ),
    },
  };
  const onAction = (action: FamilyPlusAction) => {
    if (mode === 'server' && billing) {
      void billing.action(action, period);
      return;
    }
    if (mode !== 'preview') return;
    const outcome = familyPlusPreviewAction(
      __DEV__,
      familyReady && initialRole === 'owner' ? previewRole : null,
      action,
    );
    showFeedback(t(`familyPlus.${outcome}`), 'info');
  };
  const openLegal = (kind: keyof typeof familyPlusLegalLinks) => {
    void Linking.openURL(familyPlusLegalLinks[kind]).catch(() =>
      showFeedback(t('familyPlus.linkError'), 'error'),
    );
  };

  return (
    <Screen modal style={styles.screen} contentContainerStyle={styles.frame}>
      <View style={styles.header}>
        <IconButton
          icon="chevron-back"
          size={26}
          color={homeColors.text}
          style={styles.back}
          accessibilityLabel={t('common.back')}
          onPress={() => router.back()}
        />
        <AppText accessibilityRole="header" style={styles.title}>
          Family Plus
        </AppText>
        <View style={styles.spacer} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {isolatedTest || isFamilyPlusSandbox() ? (
          <View style={styles.previewNotice}>
            <AppText style={styles.caption} variant="footnote">
              {t('familyPlus.purchase.sandboxNotice')}
            </AppText>
          </View>
        ) : isFamilyPlusRelease() ? null : (
          <View style={styles.previewNotice}>
            <View
              style={[
                styles.previewSummary,
                fontScale > 1.3 && styles.stackedSummary,
              ]}
            >
              <AppText
                tone="secondary"
                variant="footnote"
                style={[styles.caption, fontScale <= 1.3 && styles.grow]}
              >
                {t(
                  mode === 'preview'
                    ? 'familyPlus.previewSummary'
                    : 'familyPlus.localReadOnly',
                )}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: toolsOpen }}
                onPress={() => setToolsOpen(!toolsOpen)}
                style={styles.textAction}
              >
                <AppText tone="primary" variant="footnote" style={styles.link}>
                  {t(
                    toolsOpen
                      ? 'familyPlus.hideScenes'
                      : 'familyPlus.showScenes',
                  )}
                </AppText>
              </Pressable>
            </View>
            {toolsOpen ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  onPress={onServerMode}
                  style={styles.textAction}
                >
                  <AppText
                    tone="secondary"
                    variant="footnote"
                    style={styles.link}
                  >
                    {t('familyPlus.readLocal')}
                  </AppText>
                </Pressable>
                <AppText style={styles.caption} variant="footnote">
                  {t(
                    mode === 'preview'
                      ? 'familyPlus.previewNotice'
                      : 'familyPlus.localReadInfo',
                  )}
                </AppText>
                <View style={styles.options}>
                  {familyPlusPreviewScenes.map((item) => (
                    <PreviewOption
                      key={item}
                      selected={scene === item}
                      label={t(`familyPlus.scenes.${item}`)}
                      onPress={() => onSceneChange(item)}
                    />
                  ))}
                </View>
                {mode === 'preview' &&
                initialRole === 'owner' &&
                familyReady ? (
                  <>
                    <AppText style={styles.caption} variant="footnote">
                      {t('familyPlus.rolePreview')}
                    </AppText>
                    <View style={styles.options}>
                      {(['owner', 'member', 'viewer'] as const).map((item) => (
                        <PreviewOption
                          key={item}
                          selected={role === item}
                          label={t(`family.roles.${item}`)}
                          onPress={() => setRole(item)}
                        />
                      ))}
                    </View>
                  </>
                ) : null}
              </>
            ) : null}
          </View>
        )}

        {effectiveScene === 'loading' ? (
          <View accessibilityRole="progressbar" style={styles.stateNotice}>
            <ActivityIndicator color={homeColors.controlText} />
            <AppText style={styles.detail}>{t('familyPlus.loading')}</AppText>
          </View>
        ) : ['empty', 'error', 'offline'].includes(effectiveScene) ? (
          <View accessibilityLiveRegion="polite" style={styles.stateNotice}>
            <AppText variant="headline" style={styles.label}>
              {t(`familyPlus.scenes.${effectiveScene}`)}
            </AppText>
            <AppText style={styles.detail}>
              {t(
                mode === 'server' && effectiveScene === 'error'
                  ? billing
                    ? 'familyPlus.purchase.summaryUnavailable'
                    : 'familyPlus.localNotReady'
                  : `familyPlus.dataState.${effectiveScene}`,
              )}
            </AppText>
            {effectiveScene !== 'empty' ? (
              <AppButton
                variant="secondary"
                style={styles.secondaryButton}
                label={t('familyPlus.retry')}
                onPress={() => {
                  if (familyError) retryFamily();
                  else if (mode === 'server') onServerRetry?.();
                  else onSceneChange('unavailable');
                }}
              />
            ) : null}
          </View>
        ) : (
          <FamilyPlusDetails
            plusPlan={planInfo.plus}
            snapshot={snapshot}
            role={detailsRole}
            previewActions={mode === 'preview'}
            period={period}
            onSelectPeriod={setPeriod}
            onAction={onAction}
            billing={billing}
          />
        )}

        <View style={styles.table}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('familyPlus.compareTitle')}
            accessibilityState={{ expanded: comparisonOpen }}
            onPress={() => setComparisonOpen(!comparisonOpen)}
            style={styles.disclosure}
          >
            <Ionicons
              name="git-compare-outline"
              color={homeColors.controlText}
              size={20}
              accessible={false}
            />
            <AppText style={[styles.label, styles.grow]}>
              {t('familyPlus.compareTitle')}
            </AppText>
            <Ionicons
              name={comparisonOpen ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={homeColors.secondaryText}
              accessible={false}
            />
          </Pressable>
          {comparisonOpen ? (
            <View style={styles.divider}>
              {!stackedComparison ? (
                <View style={styles.comparisonRow}>
                  <View style={styles.featureColumn} />
                  <AppText style={styles.freeHeading}>Free</AppText>
                  <AppText style={styles.plusHeading}>Family Plus</AppText>
                </View>
              ) : null}
              {(['space', 'members', 'video', 'care'] as const).map(
                (feature, index) => (
                  <View
                    key={feature}
                    style={[
                      styles.comparisonRow,
                      (index > 0 || !stackedComparison) && styles.divider,
                      stackedComparison && styles.stacked,
                    ]}
                  >
                    <AppText
                      style={
                        stackedComparison ? styles.label : styles.featureColumn
                      }
                    >
                      {t(`familyPlus.features.${feature}`)}
                    </AppText>
                    <AppText
                      style={
                        stackedComparison ? styles.detail : styles.freeColumn
                      }
                    >
                      {stackedComparison ? 'Free · ' : null}
                      {t(`familyPlus.free.${feature}`, planInfo.free)}
                    </AppText>
                    <AppText
                      style={
                        stackedComparison ? styles.label : styles.plusColumn
                      }
                    >
                      {stackedComparison ? 'Family Plus · ' : null}
                      {t(`familyPlus.plus.${feature}`, planInfo.plus)}
                    </AppText>
                  </View>
                ),
              )}
              <AppText style={styles.note}>{t('familyPlus.coreFree')}</AppText>
            </View>
          ) : null}
        </View>
        <View style={styles.legal}>
          <View style={styles.legalGroup}>
            <AppText accessibilityRole="header" style={styles.legalTitle}>
              {t('familyPlus.legal.video')}
            </AppText>
            <AppText style={styles.detail}>
              {t('familyPlus.videoLimits')}
            </AppText>
            <AppText style={styles.detail}>
              {t('familyPlus.membersIncludeOwner')}
            </AppText>
          </View>
          <View style={styles.legalGroup}>
            <AppText accessibilityRole="header" style={styles.legalTitle}>
              {t('familyPlus.legal.subscription')}
            </AppText>
            <AppText style={styles.detail}>
              {t(
                showsCharge
                  ? 'familyPlus.purchase.storeNotice'
                  : 'familyPlus.renewal',
              )}
            </AppText>
            <AppText style={styles.detail}>{t('familyPlus.payer')}</AppText>
          </View>
          <View style={styles.legalGroup}>
            <View
              style={styles.options}
              accessibilityLabel={t('familyPlus.legal.links')}
            >
              {(['terms', 'privacy'] as const).map((kind) => (
                <Pressable
                  key={kind}
                  accessibilityRole="link"
                  onPress={() => openLegal(kind)}
                  style={styles.textAction}
                >
                  <AppText
                    tone="secondary"
                    variant="footnote"
                    style={styles.link}
                  >
                    {t(`about.${kind}`)}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

function PreviewOption({
  label,
  selected,
  disabled = false,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.previewOption, selected && styles.previewSelected]}
    >
      <AppText
        variant="footnote"
        style={selected ? styles.selectedText : styles.detail}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

export function FamilyPlusDetails({
  plusPlan,
  snapshot,
  role,
  period,
  onSelectPeriod,
  onAction,
  previewActions = true,
  billing,
}: {
  plusPlan?: { capacity: string; limit: number };
  snapshot: FamilyPlusSnapshot;
  role: FamilyPlusRole;
  period: FamilyPlusPeriod;
  onSelectPeriod: (period: FamilyPlusPeriod) => void;
  onAction: (action: FamilyPlusAction) => void;
  previewActions?: boolean;
  billing?: FamilyPlusPurchases | undefined;
}) {
  const { t, i18n } = useTranslation();
  const { isWide, fontScale } = useContentLayout();
  const identity = familyPlusIdentity(
    snapshot,
    canUseFamilyPlusPreview(__DEV__, process.env.EXPO_PUBLIC_SUPABASE_URL),
  );
  const canSelect =
    (previewActions || Boolean(billing)) &&
    canSelectFamilyPlusPlan(role, identity.status);
  const wide = isWide && fontScale < 1.4;
  const referencePrices = snapshot.prices.some(
    (price) => price.source === 'development-reference',
  );
  const transition = familyPlusTransition(snapshot);
  const annual =
    !previewActions &&
    canSelect &&
    billing?.productsStatus === 'success' &&
    !billing.productsError
      ? yearlyPriceDetail(snapshot.prices, i18n.resolvedLanguage ?? 'zh-HK')
      : null;
  const selectedPrice = familyPlusPrice(snapshot.prices, period);
  const purchaseLabel = previewActions
    ? t('familyPlus.previewPurchase')
    : selectedPrice
      ? t(`familyPlus.purchase.subscribe.${period}`, {
          price: selectedPrice.priceString,
        })
      : t('familyPlus.purchase.buy');
  const priceNote = billing?.productsLoading
    ? 'loadingPrices'
    : billing?.productsStatus === 'error' ||
        (billing?.productsStatus === 'success' && !selectedPrice)
      ? 'productsUnavailable'
      : billing?.productsStatus === 'idle' && billing.ready
        ? 'pricesNotLoaded'
        : null;
  const simpleStatus =
    identity.status === 'free' || identity.status === 'active';
  const offerFirst =
    canSelect && identity.status === 'free' && !billing?.pendingIntent;
  const benefits = (
    <FamilyPlusBenefits
      title={
        billing?.pendingIntent
          ? 'learnTitle'
          : familyPlusBenefitsTitle(role, identity)
      }
      plan={
        plusPlan ?? {
          limit: plusFamilyMemberLimit,
          capacity: formatStorageBytes(
            familyPlanStorageBytes.plus,
            i18n.resolvedLanguage ?? 'zh-HK',
          ),
        }
      }
      showHeadline={offerFirst}
    />
  );
  const billingNotice =
    !billing || role !== 'owner'
      ? null
      : !billing.ready
        ? 'notReady'
        : billing.pendingIntent
          ? 'pendingPurchase'
          : billing.blocked && !identity.showBadge
            ? 'blocked'
            : null;
  const showMessage =
    billing?.message &&
    billing.message !== billingNotice &&
    !(billingNotice === 'pendingPurchase' && billing.message === 'pending');
  return (
    <>
      {offerFirst ? benefits : null}
      <View style={styles.group}>
        <View style={styles.status}>
          <View style={styles.identityHeading}>
            <AppText
              accessibilityRole="header"
              variant="headline"
              style={styles.identityTitle}
            >
              {t(`familyPlus.status.${identity.status}`)}
            </AppText>
            <FamilyPlusBadge
              snapshot={snapshot}
              colors={{
                background: homeColors.controlText,
                text: homeColors.surface,
              }}
            />
          </View>
          {!simpleStatus ? (
            <AppText style={styles.detail} variant="subheadline">
              {t(`familyPlus.statusBody.${identity.status}`, {
                capacity: formatStorageBytes(
                  snapshot.storage?.limitBytes ??
                    familyPlanStorageBytes.transition,
                  i18n.resolvedLanguage ?? 'zh-HK',
                ),
              })}
            </AppText>
          ) : null}
          {transition ? (
            <AppText style={styles.caption} variant="footnote">
              {transition.expired
                ? t('familyPlus.transitionEnded')
                : t('familyPlus.transitionDeadline', {
                    count: transition.remainingDays,
                    date: new Intl.DateTimeFormat(
                      i18n.resolvedLanguage ?? 'zh-HK',
                      { dateStyle: 'medium', timeStyle: 'short' },
                    ).format(new Date(transition.endsAt)),
                  })}
            </AppText>
          ) : null}
        </View>
        <FamilyStorageSummary snapshot={snapshot} />
      </View>
      {role && role !== 'owner' ? (
        <AppText style={styles.detail}>{t('familyPlus.ownerOnly')}</AppText>
      ) : null}
      {billingNotice ? (
        <AppText accessibilityLiveRegion="polite" style={styles.notice}>
          {t(`familyPlus.purchase.${billingNotice}`)}
        </AppText>
      ) : null}
      {showMessage ? (
        <AppText accessibilityLiveRegion="polite" style={styles.detail}>
          {t(`familyPlus.purchase.${billing?.message}`)}
        </AppText>
      ) : null}
      {!offerFirst && canSelect ? benefits : null}
      {canSelect ? (
        <View style={styles.section}>
          <AppText accessibilityRole="header" style={styles.sectionTitle}>
            {t('familyPlus.choosePlan')}
          </AppText>
          {referencePrices ? (
            <AppText style={styles.detail}>
              {t('familyPlus.referencePrices')}
            </AppText>
          ) : null}
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('familyPlus.choosePlan')}
            style={[styles.plans, wide && styles.widePlans]}
          >
            {(['monthly', 'yearly'] as const).map((item) => {
              const price = familyPlusPrice(snapshot.prices, item);
              const selected = period === item;
              return (
                <Pressable
                  key={item}
                  accessibilityRole="radio"
                  accessibilityState={{
                    checked: selected,
                    disabled: billing?.busy ?? false,
                  }}
                  disabled={billing?.busy ?? false}
                  onPress={() => onSelectPeriod(item)}
                  style={[
                    styles.plan,
                    wide && styles.grow,
                    selected && styles.selectedPlan,
                  ]}
                >
                  <View style={styles.planRow}>
                    <Ionicons
                      accessible={false}
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      color={
                        selected
                          ? homeColors.controlText
                          : homeColors.secondaryText
                      }
                      size={22}
                    />
                    <View style={styles.planCopy}>
                      <View style={styles.planHeading}>
                        <AppText variant="headline" style={styles.period}>
                          {t(`familyPlus.period.${item}`)}
                        </AppText>
                        {item === 'yearly' && annual ? (
                          <View style={styles.saving}>
                            <AppText style={styles.savingText}>
                              {t('familyPlus.yearlySaving', {
                                percent: annual.saving,
                              })}
                            </AppText>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.priceBlock}>
                        <AppText variant="title3" style={styles.planPrice}>
                          {price
                            ? price.priceString
                            : t('familyPlus.priceUnavailable')}
                          {price ? ` / ${t(`familyPlus.unit.${item}`)}` : ''}
                        </AppText>
                        {item === 'yearly' && annual ? (
                          <AppText style={styles.caption} variant="footnote">
                            {t('familyPlus.monthlyAverage', {
                              price: annual.average,
                            })}
                          </AppText>
                        ) : null}
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
          {selectedPrice ? (
            <View accessibilityLiveRegion="polite" style={styles.chargeSummary}>
              <AppText style={styles.total}>
                {t(`familyPlus.purchase.total.${period}`, {
                  price: selectedPrice.priceString,
                })}
              </AppText>
              <AppText style={styles.charge}>
                {t(`familyPlus.charge.${period}`)}
              </AppText>
            </View>
          ) : null}
          {priceNote ? (
            <AppText
              accessibilityLiveRegion="polite"
              style={
                priceNote === 'productsUnavailable'
                  ? styles.error
                  : styles.detail
              }
            >
              {t(`familyPlus.purchase.${priceNote}`)}
            </AppText>
          ) : null}
          <AppButton
            variant="primary"
            style={styles.purchaseButton}
            label={purchaseLabel}
            loading={billing?.busy ?? false}
            disabled={
              !previewActions &&
              (!billing?.ready ||
                billing.blocked ||
                billing.productsError ||
                !selectedPrice)
            }
            onPress={() => onAction('purchase')}
          />
        </View>
      ) : null}
      {role === 'owner' && (previewActions || billing) ? (
        <View style={styles.management}>
          {(['restore', 'manage'] as const).map((action) => {
            const disabled = billing
              ? billing.busy || !billing.managementReady
              : false;
            const primary = action === 'manage' && identity.showBadge;
            return (
              <Pressable
                key={action}
                accessibilityRole="button"
                disabled={disabled}
                accessibilityState={{ disabled }}
                onPress={() => onAction(action)}
                style={[
                  styles.textAction,
                  primary && styles.managePrimary,
                  disabled && styles.disabled,
                ]}
              >
                <AppText style={primary ? styles.manageLabel : styles.link}>
                  {t(
                    previewActions
                      ? `familyPlus.${action}`
                      : `familyPlus.purchase.${action}`,
                  )}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {!canSelect ? benefits : null}
      {billing && role === 'owner' ? (
        <View style={styles.utilities}>
          {canSelect ? (
            <AppButton
              variant="secondary"
              style={styles.utilityButton}
              disabled={billing.busy || billing.productsLoading}
              label={t('familyPlus.purchase.reload')}
              onPress={() => void billing.reload()}
            />
          ) : null}
          <AppButton
            variant="secondary"
            style={styles.utilityButton}
            disabled={billing.busy || !billing.managementReady}
            label={t('familyPlus.purchase.refresh')}
            onPress={() => void billing.action('refresh', period)}
          />
        </View>
      ) : null}
    </>
  );
}

function FamilyPlusBenefits({
  title,
  plan,
  showHeadline,
}: {
  title: ReturnType<typeof familyPlusBenefitsTitle>;
  plan: { capacity: string; limit: number };
  showHeadline: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.hero}>
      <View style={styles.brand}>
        <MaterialCommunityIcons
          name="crown-outline"
          size={23}
          color={homeColors.surface}
          accessible={false}
        />
        <AppText accessibilityRole="header" style={styles.brandName}>
          {t(`familyPlus.benefits.${title}`)}
        </AppText>
      </View>
      {showHeadline ? (
        <AppText style={styles.heroDetail}>{t('familyPlus.headline')}</AppText>
      ) : null}
      <View style={styles.metrics}>
        <View
          style={styles.metric}
          accessible
          accessibilityLabel={t('familyPlus.benefits.space', plan)}
        >
          <AppText style={styles.metricValue}>{plan.capacity}</AppText>
          <AppText style={styles.heroDetail}>
            {t('familyPlus.features.space')}
          </AppText>
        </View>
        <View
          style={styles.metric}
          accessible
          accessibilityLabel={t('familyPlus.benefits.members', plan)}
        >
          <AppText style={styles.metricValue}>
            {t('familyPlus.heroMembers', plan)}
          </AppText>
          <AppText style={styles.heroDetail}>
            {t('familyPlus.features.members')}
          </AppText>
        </View>
      </View>
      <View style={styles.perks}>
        <View style={styles.perk}>
          <Ionicons
            name="people-outline"
            accessible={false}
            color={homeColors.surface}
            size={17}
          />
          <AppText style={styles.heroDetail}>
            {t('familyPlus.benefits.sharing')}
          </AppText>
        </View>
        <View style={styles.perk}>
          <Ionicons
            name="videocam-outline"
            accessible={false}
            color={homeColors.surface}
            size={17}
          />
          <AppText style={styles.heroDetail}>
            {t('familyPlus.benefits.video')}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const group = {
  backgroundColor: homeColors.surface,
  borderRadius: 18,
  padding: 16,
};
const detail = {
  fontSize: 14,
  lineHeight: 21,
  color: homeColors.secondaryText,
};
const caption = {
  fontSize: 13,
  lineHeight: 19,
  color: homeColors.secondaryText,
};
const column = {
  flex: 1,
  minWidth: 0,
  fontSize: 14,
  lineHeight: 20,
  color: homeColors.text,
};
const styles = StyleSheet.create({
  screen: { backgroundColor: homeColors.background },
  frame: { paddingHorizontal: 0 },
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
  content: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 16,
  },
  hero: {
    backgroundColor: '#353432',
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 3,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 3,
  },
  brandName: {
    color: homeColors.surface,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    flexShrink: 1,
  },
  heroDetail: { ...caption, color: '#E6E5E3', flexShrink: 1 },
  perks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 18,
    rowGap: 6,
    marginTop: 9,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#FFFFFF40',
  },
  perk: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    maxWidth: '100%',
  },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 },
  metric: { flexGrow: 1, flexBasis: 116, maxWidth: '100%' },
  metricValue: {
    color: homeColors.surface,
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  disclosure: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    gap: 12,
    paddingVertical: 8,
  },
  notice: {
    ...detail,
    color: homeColors.text,
    fontWeight: '500',
    paddingHorizontal: 4,
  },
  saving: {
    backgroundColor: homeColors.controlSurface,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: '100%',
  },
  savingText: {
    color: homeColors.controlText,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  grow: { flex: 1, minWidth: 0 },
  section: { gap: 10 },
  sectionTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: homeColors.text,
    marginHorizontal: 4,
  },
  label: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '500',
    color: homeColors.text,
  },
  detail,
  caption,
  note: { ...detail, paddingBottom: 12 },
  error: { ...detail, color: homeColors.danger },
  previewNotice: {
    backgroundColor: homeColors.controlSurface,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: -8,
    gap: 8,
  },
  previewSummary: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stackedSummary: { flexDirection: 'column', alignItems: 'flex-start' },
  textAction: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
    maxWidth: '100%',
  },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  previewOption: {
    minHeight: 44,
    maxWidth: '100%',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: homeColors.surface,
  },
  previewSelected: { backgroundColor: homeColors.controlText },
  selectedText: { color: homeColors.surface },
  group,
  status: {
    gap: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: homeColors.border,
    paddingBottom: 10,
    marginBottom: 10,
  },
  identityHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  identityTitle: {
    flexShrink: 1,
    maxWidth: '100%',
    color: homeColors.text,
    fontSize: 18,
    lineHeight: 24,
  },
  stateNotice: { ...group, gap: 12 },
  plans: { gap: 10 },
  widePlans: { flexDirection: 'row', alignItems: 'stretch' },
  plan: {
    minWidth: 0,
    gap: 5,
    padding: 15,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: homeColors.surface,
    backgroundColor: homeColors.surface,
  },
  selectedPlan: { borderColor: homeColors.controlText },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  planCopy: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  priceBlock: { flexGrow: 1, maxWidth: '100%', alignItems: 'flex-end', gap: 2 },
  period: {
    color: homeColors.text,
    fontSize: 16,
    lineHeight: 22,
    flexShrink: 1,
  },
  planHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    maxWidth: '100%',
    alignItems: 'center',
    gap: 6,
  },
  planPrice: {
    minWidth: 0,
    maxWidth: '100%',
    flexShrink: 1,
    color: homeColors.text,
    fontSize: 21,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },
  chargeSummary: { alignItems: 'center', gap: 3, paddingVertical: 2 },
  total: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    textAlign: 'center',
    color: homeColors.text,
  },
  charge: { ...detail, textAlign: 'center' },
  purchaseButton: {
    paddingVertical: 12,
    backgroundColor: homeColors.controlText,
  },
  secondaryButton: { backgroundColor: homeColors.controlSurface },
  utilities: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -8 },
  utilityButton: {
    flexBasis: 130,
    flexGrow: 1,
    maxWidth: '100%',
    paddingHorizontal: 8,
    backgroundColor: homeColors.controlSurface,
  },
  managePrimary: {
    backgroundColor: homeColors.controlText,
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  manageLabel: {
    color: homeColors.surface,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
  },
  management: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    flexWrap: 'wrap',
    columnGap: 12,
    marginTop: -4,
  },
  disabled: { opacity: 0.5 },
  table: { ...group, paddingVertical: 3 },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeColors.border,
  },
  comparisonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 4 },
  featureColumn: { ...column, flex: 1.1 },
  freeHeading: {
    ...column,
    textAlign: 'center',
    fontWeight: '600',
    color: homeColors.secondaryText,
  },
  plusHeading: { ...column, textAlign: 'center', fontWeight: '600' },
  freeColumn: {
    ...column,
    textAlign: 'center',
    color: homeColors.secondaryText,
  },
  plusColumn: { ...column, textAlign: 'center', fontWeight: '500' },
  legal: { gap: 12, paddingHorizontal: 4 },
  legalTitle: {
    color: homeColors.controlText,
    fontWeight: '600',
    fontSize: 14,
    lineHeight: 20,
  },
  legalGroup: { gap: 4 },
  link: {
    color: homeColors.controlText,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    textDecorationLine: 'underline',
  },
});

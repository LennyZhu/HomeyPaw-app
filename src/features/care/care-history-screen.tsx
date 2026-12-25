import { contentStyles } from '@/components/content-container';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, useRouter } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppButton } from '@/components/app-button';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { PetAvatar } from '@/features/pets/components/pet-avatar';
import { useFeedback } from '@/components/feedback-provider';
import { IconButton } from '@/components/icon-button';
import { useAuth } from '@/features/auth/auth-context';
import { resolveHistoricalActorDisplayName } from '@/features/family/historical-actor';
import { createStorageImageSource } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import {
  type PetMemberSummary,
  usePetMembers,
} from '@/features/family/family-queries';
import { PetSwitcherModal } from '@/features/pets/components/pet-switcher-modal';
import { useCurrentPet } from '@/features/pets/use-current-pet';
import { homeColors, journalAvatarColors } from '@/theme/home-and-tabs';
import type { CareLog } from '@/types/database';

import { formatCareDate, formatCareTime, getCareDateKind } from './care-date';
import {
  useCareHistory,
  useCarePerformers,
  useDeleteCareLog,
} from './care-queries';
import { careLogLabel } from './care-types';
import { checkInAppearance } from './check-in-appearance';
import { createTimeline } from './care-timeline';
import { CareLogActionsModal } from './components/care-log-actions-modal';

export default function CareHistoryScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { showFeedback } = useFeedback();
  const { user } = useAuth();
  const petsState = useCurrentPet();
  const petId = petsState.currentPetId;
  const historyQuery = useCareHistory(petId);
  const performersQuery = useCarePerformers(petId);
  const membersQuery = usePetMembers(petId);
  const deleteCare = useDeleteCareLog();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [actionTarget, setActionTarget] = useState<CareLog | null>(null);
  const logs = useMemo(
    () => historyQuery.data?.pages.flatMap((page) => page.logs) ?? [],
    [historyQuery.data],
  );
  const timeline = useMemo(() => createTimeline(logs), [logs]);
  const pet = petsState.currentPet;
  const performerNames = useMemo(
    () =>
      Object.fromEntries(
        (performersQuery.data ?? []).map((p) => [p.userId, p.displayName]),
      ),
    [performersQuery.data],
  );
  const members = useMemo(
    () => new Map(membersQuery.data?.map((member) => [member.userId, member])),
    [membersQuery.data],
  );
  const role = user ? members.get(user.id)?.role : undefined;
  const currentScope = Boolean(
    petId && pet?.id === petId && petsState.isSuccess && membersQuery.isSuccess,
  );
  const canRecord = currentScope && (role === 'owner' || role === 'member');
  const isOwner = role === 'owner';
  const targetCanEdit = actionTarget?.performed_by === user?.id;
  const targetCanDelete = Boolean(
    actionTarget && (isOwner || actionTarget.performed_by === user?.id),
  );
  const error =
    petsState.isError ||
    historyQuery.isError ||
    performersQuery.isError ||
    membersQuery.isError;

  const confirmDelete = (log: CareLog) => {
    Alert.alert(t('care.delete.title'), t('care.delete.body'), [
      { style: 'cancel', text: t('common.cancel') },
      {
        style: 'destructive',
        text: t('care.delete.action'),
        onPress: () => {
          void deleteCare
            .mutateAsync(log.id)
            .catch(() => showFeedback(t('care.errors.delete'), 'error'));
        },
      },
    ]);
  };

  const retry = () => {
    if (petsState.isError) void petsState.refetch();
    if (!petId) return;
    if (historyQuery.isFetchNextPageError) void historyQuery.fetchNextPage();
    else if (historyQuery.isError) void historyQuery.refetch();
    if (membersQuery.isError) void membersQuery.refetch();
    if (performersQuery.isError) void performersQuery.refetch();
  };
  const failure = error ? (
    <View style={styles.failure}>
      <AppText accessibilityRole="alert" style={styles.error}>
        {t('care.errors.load')}
      </AppText>
      <AppButton
        label={t('common.retry')}
        onPress={retry}
        style={styles.button}
      />
    </View>
  ) : null;
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={[styles.header, !canRecord && styles.noAction]}>
        <IconButton
          accessibilityLabel={t('common.back')}
          icon="chevron-back"
          onPress={() => router.back()}
          color={homeColors.text}
          size={24}
          style={styles.clear}
        />
        <AppText accessibilityRole="header" style={styles.title}>
          {t('home.careHistory')}
        </AppText>
        {canRecord ? (
          <IconButton
            accessibilityLabel={t('care.home.add')}
            accessibilityValue={{ text: pet?.name ?? '' }}
            icon="add"
            onPress={() => router.push('/create')}
            color={homeColors.text}
            size={28}
            style={styles.clear}
          />
        ) : null}
      </View>
      <FlatList
        ListEmptyComponent={
          <View style={styles.state}>
            {error ? (
              failure
            ) : petsState.isPending || (petId && historyQuery.isPending) ? (
              <ActivityIndicator
                color={homeColors.controlText}
                accessibilityRole="progressbar"
              />
            ) : (
              <HistoryEmpty
                canRecord={canRecord}
                petName={pet?.name}
                onActionPress={() => router.push('/create')}
              />
            )}
          </View>
        }
        ListFooterComponent={
          historyQuery.isFetchingNextPage ? (
            <ActivityIndicator
              style={styles.spinner}
              color={homeColors.controlText}
            />
          ) : historyQuery.isFetchNextPageError && logs.length ? (
            failure
          ) : null
        }
        ListHeaderComponent={
          <>
            {pet ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${pet.name}, ${t('care.form.changePet')}`}
                onPress={() => setSwitcherOpen(true)}
                style={({ pressed }) => [
                  styles.petSelector,
                  pressed && styles.pressed,
                ]}
              >
                <PetAvatar
                  avatarPath={pet.avatar_path}
                  name={pet.name}
                  size={46}
                  fallbackColors={journalAvatarColors}
                  accessibilityLabel={pet.name}
                />
                <AppText style={styles.petName}>{pet.name}</AppText>
                <Ionicons
                  name="chevron-down"
                  color={homeColors.controlText}
                  size={17}
                  accessible={false}
                />
              </Pressable>
            ) : null}
            {logs.length > 0 && !historyQuery.isFetchNextPageError
              ? failure
              : null}
          </>
        }
        contentContainerStyle={styles.content}
        data={timeline}
        initialNumToRender={10}
        keyboardDismissMode="on-drag"
        key={petId ?? 'none'}
        keyExtractor={(item) => item.id}
        maxToRenderPerBatch={10}
        onEndReached={() => {
          if (
            historyQuery.hasNextPage &&
            !historyQuery.isFetching &&
            !historyQuery.isFetchNextPageError
          )
            void historyQuery.fetchNextPage();
        }}
        onEndReachedThreshold={0.35}
        refreshControl={
          <RefreshControl
            refreshing={
              historyQuery.isRefetching && !historyQuery.isFetchingNextPage
            }
            onRefresh={() => {
              void historyQuery.refetch();
              void performersQuery.refetch();
            }}
            tintColor={homeColors.controlText}
          />
        }
        renderItem={({ item }) =>
          item.kind === 'header' ? (
            <DayHeading date={item.date} />
          ) : (
            <CareRow
              first={item.first}
              last={item.last}
              hasActions={Boolean(
                isOwner || item.log.performed_by === user?.id,
              )}
              log={item.log}
              onActions={() => setActionTarget(item.log)}
              member={
                currentScope && item.log.performed_by
                  ? members.get(item.log.performed_by)
                  : undefined
              }
              performerName={
                item.log.performed_by &&
                !performersQuery.data &&
                (performersQuery.isPending || performersQuery.isError)
                  ? null
                  : resolveHistoricalActorDisplayName({
                      actorId: item.log.performed_by,
                      displayName: item.log.performed_by
                        ? performerNames[item.log.performed_by]
                        : null,
                      t,
                    })
              }
            />
          )
        }
        showsVerticalScrollIndicator={false}
        style={styles.list}
        updateCellsBatchingPeriod={50}
        windowSize={7}
      />
      <PetSwitcherModal
        canAddPet={petsState.canAddPet}
        currentPetId={petId}
        onAddPet={() => {
          setSwitcherOpen(false);
          router.push('/pets/new');
        }}
        onClose={() => setSwitcherOpen(false)}
        onSelectPet={(id) => {
          setActionTarget(null);
          petsState.setCurrentPetId(id);
          setSwitcherOpen(false);
        }}
        pets={petsState.pets}
        visible={switcherOpen}
      />
      <CareLogActionsModal
        canDelete={targetCanDelete}
        canEdit={targetCanEdit}
        onCancel={() => setActionTarget(null)}
        onDelete={() => {
          if (!actionTarget) return;
          const target = actionTarget;
          setActionTarget(null);
          confirmDelete(target);
        }}
        onEdit={() => {
          if (!actionTarget) return;
          const target = actionTarget;
          setActionTarget(null);
          router.push(`/care/${target.id}/edit` as Href);
        }}
        visible={Boolean(actionTarget)}
      />
    </SafeAreaView>
  );
}

function HistoryEmpty({
  canRecord,
  petName,
  onActionPress,
}: {
  canRecord: boolean;
  petName: string | undefined;
  onActionPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <View style={styles.emptyIcon}>
        <MaterialCommunityIcons
          name="clipboard-clock-outline"
          size={30}
          color={checkInAppearance.feeding.ink}
          accessible={false}
        />
      </View>
      <AppText accessibilityRole="header" style={styles.title}>
        {t(
          petName === undefined ? 'care.empty.noPetTitle' : 'care.empty.title',
        )}
      </AppText>
      {petName === undefined || canRecord ? (
        <AppText style={styles.emptyBody}>
          {petName === undefined
            ? t('care.empty.noPetBody')
            : t('care.empty.body', { name: petName })}
        </AppText>
      ) : null}
      {canRecord ? (
        <AppButton
          label={t('care.empty.action')}
          onPress={onActionPress}
          style={styles.button}
        />
      ) : null}
    </>
  );
}

function DayHeading({ date }: { date: string }) {
  const { i18n, t } = useTranslation();
  const kind = getCareDateKind(date);
  const fullDate = formatCareDate(date, i18n.language);
  const relative =
    kind === 'today'
      ? t('journal.today')
      : kind === 'yesterday'
        ? t('journal.yesterday')
        : null;
  return (
    <View style={styles.dateHeader}>
      <AppText accessibilityRole="header" style={styles.day}>
        {relative ?? fullDate}
      </AppText>
      {relative ? <AppText style={styles.meta}>{fullDate}</AppText> : null}
    </View>
  );
}

function CareRow({
  first,
  last,
  hasActions,
  log,
  onActions,
  performerName,
  member,
}: {
  first: boolean;
  last: boolean;
  hasActions: boolean;
  log: CareLog;
  onActions: () => void;
  performerName: string | null;
  member: PetMemberSummary | undefined;
}) {
  const { i18n, t } = useTranslation();
  const kind = log.care_type === 'health' ? log.health_subtype : log.care_type;
  const appearance = kind ? checkInAppearance[kind] : null;
  const time = formatCareTime(log.occurred_at, log.time_zone, i18n.language);
  const label = careLogLabel(log, t);
  const actor =
    performerName === null
      ? null
      : t('care.performedBy', { name: performerName });
  const duration = log.duration_minutes
    ? t('care.durationMinutes', { count: log.duration_minutes })
    : null;
  const compact = !log.note;
  return (
    <View style={[styles.row, first && styles.first, last && styles.last]}>
      <View
        style={[
          styles.icon,
          compact && styles.compactIcon,
          { backgroundColor: appearance?.tint ?? homeColors.controlSurface },
        ]}
      >
        <MaterialCommunityIcons
          name={appearance?.icon ?? 'heart-outline'}
          color={appearance?.ink ?? homeColors.controlSecondaryText}
          size={24}
          accessible={false}
        />
      </View>
      <View
        style={[
          styles.copy,
          compact && styles.compactCopy,
          !last && styles.divider,
        ]}
      >
        <View style={styles.main}>
          <View style={styles.titleLine}>
            <AppText style={styles.activity}>{label}</AppText>
            {hasActions ? (
              <IconButton
                accessibilityLabel={t('care.history.actions.label')}
                accessibilityValue={{
                  text: [label, time, actor].filter(Boolean).join(', '),
                }}
                icon="ellipsis-horizontal"
                onPress={onActions}
                color={homeColors.secondaryText}
                size={20}
                style={styles.actionsButton}
              />
            ) : null}
          </View>
          <View style={styles.metaLine}>
            {performerName || duration ? (
              <View
                accessible
                accessibilityLabel={[actor, duration]
                  .filter(Boolean)
                  .join(', ')}
                style={styles.byline}
              >
                {performerName ? (
                  <Avatar
                    accessibilityLabel={performerName}
                    fallbackColors={journalAvatarColors}
                    name={performerName}
                    size={20}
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
                <AppText style={[styles.meta, styles.bylineText]}>
                  {[performerName, duration].filter(Boolean).join(' · ')}
                </AppText>
              </View>
            ) : null}
            <AppText style={styles.time}>{time}</AppText>
          </View>
        </View>
        {log.note ? (
          <AppText style={styles.note} selectable>
            {log.note}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: homeColors.background },
  header: {
    ...contentStyles.readable,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  noAction: { paddingRight: 52 },
  clear: { backgroundColor: 'transparent' },
  title: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: homeColors.text,
    textAlign: 'center',
    flexShrink: 1,
    width: '100%',
  },
  list: { ...contentStyles.readable, flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 32 },
  petSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    paddingBottom: 4,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  petName: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '600',
    color: homeColors.text,
    flexShrink: 1,
  },
  pressed: { opacity: 0.6 },
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 32,
    paddingBottom: 76,
  },
  failure: { alignItems: 'center', gap: 8, paddingVertical: 16 },
  error: { color: homeColors.danger, textAlign: 'center' },
  emptyIcon: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 32,
    backgroundColor: checkInAppearance.feeding.tint,
    marginBottom: 6,
  },
  emptyBody: {
    color: homeColors.secondaryText,
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 21,
  },
  button: { backgroundColor: homeColors.controlText, marginTop: 10 },
  spinner: { paddingVertical: 20 },
  dateHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 10,
    rowGap: 2,
    marginTop: 22,
    marginBottom: 9,
    paddingHorizontal: 3,
  },
  day: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: homeColors.text,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: homeColors.surface,
    paddingHorizontal: 14,
  },
  first: { borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  last: { borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    marginTop: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactIcon: { marginTop: 11 },
  compactCopy: { paddingTop: 0, paddingBottom: 8 },
  byline: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    flexGrow: 1,
    flexBasis: '50%',
  },
  bylineText: { flexShrink: 1 },
  copy: { flex: 1, paddingTop: 5, paddingBottom: 13, gap: 6 },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: homeColors.border,
  },
  main: { gap: 2 },
  // Keep the full touch target inside this record, using the space around
  // the title and above the non-interactive timestamp.
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: -14,
    zIndex: 1,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: 8,
    rowGap: 2,
  },
  activity: {
    flex: 1,
    paddingTop: 8,
    paddingBottom: 14,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: homeColors.text,
    maxWidth: '100%',
  },
  time: {
    marginLeft: 'auto',
    textAlign: 'right',
    fontSize: 14,
    lineHeight: 20,
    color: homeColors.controlSecondaryText,
    fontVariant: ['tabular-nums'],
    maxWidth: '100%',
  },
  meta: {
    fontSize: 13,
    lineHeight: 19,
    color: homeColors.secondaryText,
    maxWidth: '100%',
  },
  note: { fontSize: 15, lineHeight: 22, color: homeColors.avatarInitial },
  actionsButton: {
    backgroundColor: 'transparent',
    alignItems: 'flex-end',
    paddingBottom: 6,
  },
});

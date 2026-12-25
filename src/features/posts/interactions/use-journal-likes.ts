import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { requireSupabase } from '@/lib/supabase/client';
import { watchJournal } from './journal-realtime';
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { AccessibleFamily } from '@/features/family/family-types';
import type { Pet, PetMemberRole, Post } from '@/types/database';
import {
  getJournalInteractions,
  probeJournalInteractions,
} from './interaction-client';
import { capabilityKey } from './interaction-rpc';

export type Journal = Pick<Post, 'id' | 'pet_id'>;
export type LikeSession = NonNullable<
  ReturnType<typeof getJournalInteractions>
>;

// Never create a writer during render. Subscribe to the same authoritative
// Family and Pet caches that the interaction client uses, including deep links.
export function useJournalLikes(
  userId: string | undefined,
  petId: string | null,
  role: PetMemberRole | undefined,
  source: readonly Journal[] | Journal | null | undefined,
) {
  const client = useQueryClient();
  const cache = client.getQueryCache();
  const [session, setSession] = useState<LikeSession>();
  const [refreshIndex, setRefreshIndex] = useState(0);
  const refresh = useCallback(() => setRefreshIndex((n) => n + 1), []);
  const active = useSyncExternalStore(cache.subscribe, () => {
    if (
      !userId ||
      !petId ||
      !role ||
      client.getQueryData(['backend-capability', userId]) !== 'FAMILY_MULTI_PET'
    )
      return null;
    const familyId = client
      .getQueryData<Pet[]>(['pets', userId])
      ?.find((p) => p.id === petId)?.family_id;
    const list = client.getQueryState<AccessibleFamily[]>([
      'families',
      userId,
      'list',
    ]);
    const m = list?.data?.find((a) => a.family.id === familyId)?.membership;
    if (
      !m?.interaction_membership_id ||
      m.role !== role ||
      m.user_id !== userId ||
      list?.isInvalidated ||
      list?.status !== 'success'
    )
      return null;
    return m.interaction_membership_id;
  });
  const ids = source
    ? ('id' in source ? [source] : source)
        .filter((p) => p.pet_id === petId)
        .map((p) => p.id)
        .join(',')
    : '';
  const enabled = Boolean(ids && active);
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const ready = enabled && focused;
  const expired = useSyncExternalStore(
    cache.subscribe,
    () => !!session && !session.isActive(),
  );
  useEffect(() => {
    if (!ready || !userId || !petId) return;
    let cancelled = false;
    const start = async () => {
      const capability = client.getQueryState(capabilityKey(userId));
      if (
        capability?.status !== 'success' ||
        capability.data !== 'supported' ||
        Date.now() - capability.dataUpdatedAt > 300000
      ) {
        if ((await probeJournalInteractions(client, userId)) !== 'supported') {
          if (!cancelled) setSession(undefined);
          return;
        }
      }
      if (!cancelled) setSession(getJournalInteractions(client, userId, petId));
    };
    void start().catch(() => {
      if (!cancelled) setSession(undefined);
    });
    return () => {
      cancelled = true;
    };
  }, [client, userId, petId, role, active, ready, refreshIndex, expired]);
  const current =
    enabled &&
    session?.isActive() &&
    session.userId === userId &&
    session.marker[3] === active &&
    session.marker[4] === petId &&
    session.role === role
      ? session
      : undefined;
  const visible = useRef(new Set<string>());
  useEffect(() => {
    visible.current = new Set(ids.split(',').filter(Boolean));
  }, [ids]);
  useEffect(() => {
    if (!current || !focused) return;
    let active = AppState.currentState === 'active';
    let online = true;
    let stop: (() => void) | undefined;
    const sync = () => {
      if (active && online && current.isActive()) {
        stop ??= watchJournal(
          requireSupabase(),
          current,
          () => visible.current,
        );
      } else {
        stop?.();
        stop = undefined;
      }
    };
    const listener = AppState.addEventListener('change', (state) => {
      active = state === 'active';
      sync();
    });
    const unsubscribe = NetInfo.addEventListener((state) => {
      online =
        state.isConnected !== false && state.isInternetReachable !== false;
      sync();
    });
    sync();
    return () => {
      listener.remove();
      unsubscribe();
      stop?.();
    };
  }, [current, focused]);
  const previous = useRef<{
    session: LikeSession;
    ids: string;
    refreshIndex: number;
  } | null>(null);
  useEffect(() => {
    if (!focused || !current || !petId) {
      previous.current = null;
      return;
    }
    const last = previous.current;
    const force =
      !!last && last.session === current && last.refreshIndex !== refreshIndex;
    const appended =
      !force && last?.session === current && ids.startsWith(last.ids + ',');
    const next = appended ? ids.slice(last.ids.length + 1) : ids;
    previous.current = { session: current, ids, refreshIndex };
    // A metadata failure must never interrupt the journal query or media.
    void current
      .loadPage(
        next.split(',').map((id) => ({ id, pet_id: petId })),
        force,
      )
      .catch(() => {
        if (previous.current?.ids === ids) previous.current = null;
      });
  }, [current, ids, petId, focused, refreshIndex]);
  return { session: current, refresh };
}

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useIsFocused, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { requireSupabase } from '@/lib/supabase/client';
import type { Database } from '@/types/database';

export type Notice =
  Database['public']['Functions']['get_my_notifications']['Returns'][number];
type Cursor = Pick<Notice, 'id' | 'created_at'>;
export const inboxKey = (userId: string | undefined) =>
  ['journal-inbox', userId] as const;

export function useUnreadNotifications(userId: string | undefined) {
  const focused = useIsFocused();
  const query = useQuery({
    refetchInterval: focused ? 30000 : false,
    queryKey: [...inboxKey(userId), 'unread'],
    enabled: !!userId,
    staleTime: 0,
    retry: false,
    networkMode: 'always',
    queryFn: async ({ signal }) => {
      const { data, error } = await requireSupabase()
        .rpc('get_my_notification_unread_count', {})
        .abortSignal(signal);
      if (error) throw error;
      return data;
    },
  });
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      if (userId) void refetch({ cancelRefetch: false });
    }, [userId, refetch]),
  );
  return query;
}

export function useInbox(userId: string | undefined) {
  return useInfiniteQuery({
    enabled: !!userId,
    queryKey: [...inboxKey(userId), 'list'],
    gcTime: 0,
    staleTime: 0,
    retry: false,
    networkMode: 'always',
    initialPageParam: null as Cursor | null,
    queryFn: async ({ signal, pageParam }) => {
      const { data, error } = await requireSupabase()
        .rpc(
          'get_my_notifications',
          pageParam
            ? { before_at: pageParam.created_at, before_id: pageParam.id }
            : {},
        )
        .abortSignal(signal);
      if (error) throw error;
      return data;
    },
    getNextPageParam: (page) => (page.length === 20 ? page.at(-1) : undefined),
  });
}

export async function readNotifications(item?: Pick<Notice, 'id'>) {
  const client = requireSupabase();
  if (item) {
    const { data, error } = await client.rpc('open_my_notification', {
      target_id: item.id,
    });
    if (error) throw error;
    return data;
  }
  const { error } = await client.rpc('mark_all_my_notifications_read', {});
  if (error) throw error;
  return null;
}

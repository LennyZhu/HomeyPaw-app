import type { QueryClient } from '@tanstack/react-query';
import type { Database } from '@/types/database';

type Functions = Database['public']['Functions'];
type Endpoint =
  | 'get_post_interaction_summaries'
  | 'set_post_like'
  | 'get_post_likers'
  | 'get_post_comments'
  | 'create_post_reply'
  | 'create_post_comment'
  | 'delete_post_comment';
export type InteractionRpc = <N extends Endpoint>(
  name: N,
  args: Functions[N]['Args'],
  signal: AbortSignal,
) => Promise<Functions[N]['Returns']>;
export type Summary = Functions['set_post_like']['Returns'][number];
export type Cursor = Pick<
  Functions['get_post_likers']['Returns'][number],
  'created_at' | 'id'
>;
export const root = 'post-interactions';
export const summaries = 'get_post_interaction_summaries';

export function classifyInteractionError(error: unknown) {
  const {
    code,
    message = '',
    status,
  } = (error ?? {}) as { code?: string; message?: string; status?: number };
  if (status === 401) return 'auth';
  if (status === 403 || code === '42501') return 'permission';
  if (code === '22023') return 'conflict';
  if (
    /APP_UPDATE_REQUIRED|APP_MAINTENANCE|APP_RELEASE_POLICY_UNAVAILABLE|PRE_CUTOVER_RELEASE_LOCK/.test(
      message,
    )
  )
    return 'gate';
  if (
    code === 'PGRST202' &&
    /(?:^|\s)(?:public\.)?get_post_interaction_summaries\s*\(\s*target_post_ids\s*\)/i.test(
      message,
    )
  )
    return 'unavailable';
  if (
    status === 0 ||
    status === 408 ||
    status === 504 ||
    code === 'ETIMEDOUT' ||
    (!code &&
      /network|fetch failed|failed to fetch|timed? ?out|aborterror|offline/i.test(
        message,
      ))
  )
    return 'network';
  return 'service';
}

export const capabilityKey = (userId: string) =>
  [root, userId, 'capability'] as const;
export function interactionCapability(client: QueryClient, userId: string) {
  const state = client.getQueryState<'supported' | 'unavailable'>(
    capabilityKey(userId),
  );
  return state?.status === 'error' ? 'error' : (state?.data ?? 'unknown');
}
export function probeInteractions(
  client: QueryClient,
  userId: string,
  rpc: InteractionRpc,
) {
  return client.fetchQuery({
    queryKey: capabilityKey(userId),
    retry: false,
    networkMode: 'always',
    staleTime: 0,
    queryFn: async ({ signal }) => {
      try {
        const data = await rpc(summaries, { target_post_ids: [] }, signal);
        if (!Array.isArray(data) || data.length !== 0)
          throw new Error('Invalid interaction probe');
        return 'supported' as const;
      } catch (error) {
        if (classifyInteractionError(error) === 'unavailable')
          return 'unavailable' as const;
        throw error;
      }
    },
  });
}

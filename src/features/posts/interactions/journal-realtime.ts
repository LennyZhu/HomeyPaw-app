import type { RealtimeChannel } from '@supabase/supabase-js';
import type { requireSupabase } from '@/lib/supabase/client';
import type { LikeSession } from './use-journal-likes';

const kinds = ['journal_likes', 'journal_comments'];
// Supabase reuses channels by topic. Serialize removal across screen handoffs.
let removal: Promise<unknown> = Promise.resolve();

export function watchJournal(
  client: ReturnType<typeof requireSupabase>,
  session: LikeSession,
  ids: () => ReadonlySet<string>,
) {
  const [, , family, membership] = session.marker;
  const controller = new AbortController();
  let room: RealtimeChannel | undefined;
  let epoch = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let backoff = 1000;
  let validating = false,
    again = false,
    refreshing = false;
  let dirty = new Map<string, Set<string>>();
  const current = () => !controller.signal.aborted && session.isActive();
  function detach() {
    const old = room;
    room = undefined;
    if (old) removal = client.removeChannel(old).catch(() => undefined);
  }
  function stop() {
    controller.abort();
    clearInterval(heartbeat);
    clearTimeout(timer);
    clearTimeout(retry);
    dirty.clear();
    detach();
  }
  function queue(id: string, kind: string) {
    if (!ids().has(id)) return;
    const set = dirty.get(id) ?? new Set<string>();
    set.add(kind);
    dirty.set(id, set);
    if (!refreshing && !timer) timer = setTimeout(flush, 120);
  }
  async function flush() {
    timer = undefined;
    if (!current()) return;
    refreshing = true;
    const batch = dirty;
    dirty = new Map();
    for (const id of batch.keys()) if (!ids().has(id)) batch.delete(id);
    try {
      if (batch.size) await session.reconcile(batch);
    } catch {
      if (current()) reconnect();
    } finally {
      refreshing = false;
      if (current() && dirty.size && !timer) timer = setTimeout(flush, 120);
    }
  }
  function reconnect() {
    if (!current() || retry) return;
    detach();
    retry = setTimeout(() => {
      retry = undefined;
      void validate();
    }, backoff);
    backoff = Math.min(backoff * 2, 15000);
  }
  async function validate() {
    if (!current() || retry) return;
    if (validating) {
      again = true;
      return;
    }
    validating = true;
    try {
      const auth = await client.auth.getSession();
      if (!current()) return;
      if (auth.data.session?.user.id !== session.userId) {
        stop();
        session.close();
        return;
      }
      const { data, error, status } = await client
        .rpc('get_journal_channel_version', {
          target_family_id: family,
          expected_membership_id: membership,
          expected_role: session.role,
        })
        .abortSignal(controller.signal);
      if (!current()) return;
      if (error) {
        if (error.code === '42501' || status === 403) {
          stop();
          session.accessLost();
          return;
        }
        if (error.code === 'PGRST202') {
          stop();
          return;
        }
        reconnect();
        return;
      }
      if (!Number.isSafeInteger(data) || !data || data < 1) {
        reconnect();
        return;
      }
      if (room && epoch === data) return;
      detach();
      await removal;
      if (!current()) return;
      await client.realtime.setAuth();
      if (!current()) return;
      epoch = data;
      const channel = client.channel(`family:${family}:journal:v${epoch}`, {
        config: { private: true },
      });
      room = channel;
      const active = () => current() && room === channel;
      for (const kind of kinds) {
        channel.on('broadcast', { event: kind }, ({ payload }) => {
          if (active() && typeof payload?.post_id === 'string')
            queue(payload.post_id, kind);
        });
      }
      channel
        .on('broadcast', { event: 'journal_rotated' }, () => {
          if (active()) {
            detach();
            void validate();
          }
        })
        .subscribe((status) => {
          if (!active()) return;
          if (status === 'SUBSCRIBED') {
            backoff = 1000;
            for (const id of ids()) for (const kind of kinds) queue(id, kind);
          } else if (['CLOSED', 'TIMED_OUT', 'CHANNEL_ERROR'].includes(status))
            reconnect();
        });
    } catch {
      reconnect();
    } finally {
      validating = false;
      if (again) {
        again = false;
        void validate();
      }
    }
  }
  const heartbeat = setInterval(() => void validate(), 15000);
  void validate();
  return stop;
}

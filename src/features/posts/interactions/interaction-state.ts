import type { QueryClient } from '@tanstack/react-query';
import type { AccessibleFamily } from '@/features/family/family-types';
import type { Pet, Post } from '@/types/database';
import {
  classifyInteractionError,
  root,
  summaries,
  type InteractionRpc,
  type Cursor,
  type Summary,
} from './interaction-rpc';

type Services = {
  rpc: InteractionRpc;
  uuid: () => string;
  sign: (path: string, signal: AbortSignal) => Promise<string>;
};
type Journal = Pick<Post, 'id' | 'pet_id'>;
type Pending = { confirmed: Summary; target: boolean; result: Promise<void> };
type Slot = { version: number; controller: AbortController; pending?: Pending };
const sessions = new WeakMap<
  QueryClient,
  Map<string, ReturnType<typeof createSession>>
>();

export function normalizeComment(input: string) {
  return input.replace(/^[\s\u0085]+|[\s\u0085]+$/gu, '');
}

export function forgetInteractionPost(
  client: QueryClient,
  userId: string,
  postId: string,
) {
  for (const session of sessions.get(client)?.values() ?? []) {
    if (session.userId === userId) session.forget(postId);
  }
}

// The provider clears the QueryClient on identity changes. The same client
// owns all writers (including writes from different mounted screens).
export function interactionsFor(
  client: QueryClient,
  userId: string,
  petId: string,
  services: Services,
) {
  const familyList = ['families', userId, 'list'];
  const pets = ['pets', userId];
  const getMembership = () => {
    if (
      client.getQueryData(['backend-capability', userId]) !== 'FAMILY_MULTI_PET'
    )
      return;
    const familyId = client
      .getQueryData<Pet[]>(pets)
      ?.find((p) => p.id === petId)?.family_id;
    const access = client
      .getQueryData<AccessibleFamily[]>(familyList)
      ?.find((a) => a.family.id === familyId);
    const m = access?.membership;
    if (
      m &&
      m.user_id === userId &&
      m.family_id === familyId &&
      m.interaction_membership_id
    )
      return m;
  };
  const membership = getMembership();
  if (!membership || client.getQueryState(familyList)?.isInvalidated) return;
  const {
    family_id: familyId,
    interaction_membership_id: membershipId,
    role,
  } = membership;
  const key = [root, userId, familyId, membershipId, petId] as const;
  const registry =
    sessions.get(client) ?? new Map<string, ReturnType<typeof createSession>>();
  sessions.set(client, registry);
  const id = JSON.stringify(key);
  const existing = registry.get(id);
  if (existing) return existing;
  const session = createSession(client, key, role, services, () => {
    registry.delete(id);
    unsubscribe();
  });
  registry.set(id, session);
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type !== 'removed' && event.type !== 'updated') return;
    const [name, user, kind, family] = event.query.queryKey;
    if (user !== userId) return;
    if (
      name === root &&
      event.type === 'removed' &&
      event.query.queryKey === session.marker
    ) {
      session.close();
      return;
    }
    if (
      name !== 'families' &&
      name !== 'pets' &&
      name !== 'backend-capability' &&
      name !== 'family'
    )
      return;
    const next = getMembership();
    if (
      !next ||
      next.role !== role ||
      next.interaction_membership_id !== membershipId ||
      next.family_id !== familyId
    ) {
      session.close();
      return;
    }
    if (
      event.type === 'updated' &&
      event.action.type === 'success' &&
      kind === 'members' &&
      ((name === 'families' && family === familyId) ||
        (name === 'family' && family === petId))
    ) {
      const members = event.query.state.data as {
        userId?: string;
        user_id?: string;
        role: string;
      }[];
      const self = members.find((m) => (m.userId ?? m.user_id) === userId);
      if (self?.role !== role) {
        session.close();
        void client.invalidateQueries({ queryKey: familyList });
      } else session.clearPeople();
    }
  });
  return session;
}

function createSession(
  client: QueryClient,
  key: readonly [string, string, string, string, string],
  role: AccessibleFamily['membership']['role'],
  { rpc, uuid, sign }: Services,
  release: () => void,
) {
  const [, userId, , membershipId, petId] = key;
  const marker = [...key, 'active'] as const;
  client
    .getQueryCache()
    .build(client, { queryKey: marker, gcTime: Infinity })
    .setData(true);
  const slots = new Map<string, Slot>();
  let closed = false;
  const postKey = (id: string) => [...key, 'post', id] as const;
  const summaryKey = (id: string) => [...postKey(id), 'summary'] as const;
  const peopleKey = (id: string) => [...postKey(id), 'likers'] as const;
  const commentsKey = (id: string) => [...postKey(id), 'comments'] as const;
  function forget(id: string, cancelBatch = true) {
    const slot = slots.get(id);
    slots.delete(id);
    slot?.controller.abort();
    client.removeQueries({ queryKey: postKey(id) });
    if (cancelBatch)
      client.removeQueries({
        queryKey: [...key, 'batch'],
        predicate: (q) => q.queryKey.includes(id),
      });
  }
  function close() {
    if (closed) return;
    closed = true;
    release();
    for (const slot of slots.values()) slot.controller.abort();
    slots.clear();
    client.removeQueries({ queryKey: key });
  }
  function clearPeople() {
    client.removeQueries({
      queryKey: key,
      predicate: (q) =>
        q.queryKey[7] === 'likers' || q.queryKey[7] === 'comments',
    });
  }
  function check(signal?: AbortSignal) {
    if (closed || signal?.aborted) throw new Error('Interaction scope expired');
  }
  function accessLost() {
    close();
    client.removeQueries({ queryKey: [root, userId, key[2]] });
    void client.invalidateQueries({ queryKey: ['families', userId, 'list'] });
  }
  function handle(error: unknown): never {
    const kind = classifyInteractionError(error);
    if (!closed && (kind === 'permission' || kind === 'auth')) {
      accessLost();
    }
    throw error;
  }
  function slotFor(post: Journal) {
    check();
    if (!post.id || post.pet_id !== petId)
      throw new Error('Wrong journal scope');
    let slot = slots.get(post.id);
    if (!slot) {
      slot = { version: 0, controller: new AbortController() };
      slots.set(post.id, slot);
    }
    return slot;
  }
  function confirmed(id: string) {
    const data = client.getQueryData<Summary>(summaryKey(id));
    if (!data) throw new Error('Interaction summary required');
    return data;
  }
  function publish(
    id: string,
    value: Summary,
    target = value.liked_by_me,
    pending = false,
  ) {
    const { like_count, comment_count, liked_by_me } = value;
    client.setQueryData(summaryKey(id), {
      post_id: id,
      comment_count,
      liked_by_me: target,
      like_count: Math.max(
        0,
        like_count + Number(target) - Number(liked_by_me),
      ),
      pending,
    });
  }
  function validate(row: Summary | undefined, id: string) {
    if (
      !row ||
      row.post_id !== id ||
      typeof row.liked_by_me !== 'boolean' ||
      ![row.like_count, row.comment_count].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      )
    )
      throw new Error('Invalid interaction summary');
    return row;
  }
  async function read(ids: string[], signal: AbortSignal) {
    check(signal);
    const rows = await rpc(summaries, { target_post_ids: ids }, signal);
    check(signal);
    const values = new Map<string, Summary>();
    for (const row of rows) {
      if (row.membership_id !== membershipId) {
        throw Object.assign(new Error('Membership changed'), { code: '42501' });
      }
      if (!ids.includes(row.post_id))
        throw new Error('Unexpected interaction summary');
      values.set(row.post_id, validate(row, row.post_id));
    }
    return values;
  }
  // Fetch just the page supplied by the caller. Batch entries hold no counts.
  async function loadPage(
    posts: readonly Journal[],
    refresh = false,
    live = false,
  ) {
    const ids = [
      ...new Set(
        posts.map((post) => {
          slotFor(post);
          return post.id;
        }),
      ),
    ]
      .sort()
      .filter((id) => {
        const state = client.getQueryState(summaryKey(id));
        return (
          refresh ||
          !state?.data ||
          state.isInvalidated ||
          Date.now() - state.dataUpdatedAt > 30000
        );
      });
    for (let i = 0; i < ids.length; i += 50) {
      check();
      const group = ids.slice(i, i + 50).filter((id) => slots.has(id));
      if (!group.length) continue;
      await client
        .fetchQuery({
          queryKey: [...key, 'batch', ...(live ? ['live'] : []), ...group],
          retry: false,
          staleTime: 0,
          gcTime: 0,
          networkMode: 'always',
          queryFn: async ({ signal }) => {
            const snapshots = group.map((id) => {
              const slot = slots.get(id)!;
              return { id, slot, version: ++slot.version };
            });
            const rows = await read(group, signal);
            check(signal);
            for (const { id, slot, version } of snapshots) {
              if (slots.get(id) !== slot || slot.version !== version) continue;
              const row = rows.get(id);
              if (!row) {
                forget(id, false);
                continue;
              }
              if (!slot.pending) publish(id, row);
            }
            return true;
          },
        })
        .catch(handle);
    }
  }
  function requireContributor() {
    if (role !== 'member' && role !== 'owner')
      throw new Error('Contributor required');
  }
  async function drain(id: string, slot: Slot, op: Pending) {
    const signal = slot.controller.signal;
    let uncertain = false;
    try {
      while (op.target !== op.confirmed.liked_by_me) {
        check(signal);
        const liked = op.target;
        try {
          const rows = await rpc(
            'set_post_like',
            { target_post_id: id, liked, expected_membership_id: membershipId },
            signal,
          );
          check(signal);
          const next = validate(rows[0], id);
          if (next.liked_by_me !== liked) throw new Error('Unconfirmed like');
          op.confirmed = next;
        } catch (error) {
          check(signal);
          const kind = classifyInteractionError(error);
          if (kind === 'permission' || kind === 'auth') handle(error);
          if (kind !== 'network') {
            if (op.target !== liked && kind !== 'gate') continue;
            throw error;
          }
          // A timeout may have committed. Read once, never blindly replay.
          uncertain = true;
          const actual = await read([id], signal).then((rows) => rows.get(id));
          check(signal);
          if (!actual) {
            forget(id);
            throw error;
          }
          op.confirmed = actual;
          uncertain = false;
          if (op.target === liked && actual.liked_by_me !== liked) throw error;
        }
        client.removeQueries({ queryKey: peopleKey(id) });
        publish(id, op.confirmed, op.target, true);
      }
    } catch (error) {
      if (!signal.aborted && classifyInteractionError(error) === 'network') {
        client.removeQueries({ queryKey: peopleKey(id) });
      }
      handle(error);
    } finally {
      if (!signal.aborted) {
        delete slot.pending;
        slot.version++;
        publish(id, op.confirmed);
        if (uncertain)
          void client.invalidateQueries({
            queryKey: summaryKey(id),
            refetchType: 'none',
          });
      }
    }
  }
  function setLike(post: Journal, target: boolean) {
    const slot = slotFor(post);
    if (target) requireContributor();
    const id = post.id;
    if (slot.pending) {
      slot.pending.target = target;
      publish(id, slot.pending.confirmed, target, true);
      return slot.pending.result;
    }
    const last = confirmed(id);
    if (last.liked_by_me === target) return Promise.resolve();
    const op: Pending = { confirmed: last, target, result: Promise.resolve() };
    slot.version++;
    slot.pending = op;
    publish(id, last, target, true);
    op.result = drain(id, slot, op);
    return op.result;
  }
  async function signedAvatar(
    prefix: readonly string[],
    author: string | null,
    path: string | null,
    signal: AbortSignal,
  ) {
    let avatarUrl: string | null = null;
    if (path && author && path.startsWith(author + '/')) {
      check(signal);
      avatarUrl = await client
        .fetchQuery({
          queryKey: [...prefix, 'avatar', path],
          queryFn: ({ signal: avatarSignal }) => sign(path, avatarSignal),
          staleTime: 55 * 60000,
          networkMode: 'always',
          retry: false,
        })
        .catch(() => null);
    }
    check(signal);
    return avatarUrl;
  }
  function likers(post: Journal, cursor: Cursor | null = null) {
    slotFor(post);
    const id = post.id;
    confirmed(id);
    const prefix = peopleKey(id);
    return client
      .fetchQuery({
        queryKey: [...prefix, 'page', cursor],
        retry: false,
        networkMode: 'always',
        staleTime: 0,
        queryFn: async ({ signal }) => {
          const rows = await rpc(
            'get_post_likers',
            {
              target_post_id: id,
              page_size: 20,
              before_at: cursor?.created_at ?? null,
              before_id: cursor?.id ?? null,
            },
            signal,
          );
          check(signal);
          const members = await Promise.all(
            rows.map(async (row) => {
              const path = row.avatar_path;
              const avatarUrl = await signedAvatar(
                prefix,
                row.user_id,
                path,
                signal,
              );
              return { ...row, avatarUrl };
            }),
          );
          check(signal);
          const last = rows.at(-1);
          return {
            members,
            next:
              rows.length === 20 && last
                ? { created_at: last.created_at, id: last.id }
                : null,
          };
        },
      })
      .catch(handle);
  }
  // Bind the request, including its UUID, before the first attempt. No
  // mutation hydration or offline queue can rebind it to another session.
  function comment(
    post: Journal,
    action: { body: string; replyTo?: string } | { deleteId: string },
  ) {
    const { signal } = slotFor(post).controller;
    const id = post.id;
    confirmed(id);
    const body = 'body' in action ? normalizeComment(action.body) : undefined;
    if (body !== undefined) {
      requireContributor();
      if (!body || Array.from(body).length > 500)
        throw new Error('Invalid comment');
    }
    const args =
      'body' in action
        ? {
            target_post_id: id,
            comment_body: body!,
            client_comment_id: uuid(),
            expected_membership_id: membershipId,
          }
        : {
            target_comment_id: action.deleteId,
            expected_membership_id: membershipId,
          };
    return async () => {
      check(signal);
      const result = await (
        args.comment_body !== undefined
          ? 'replyTo' in action && action.replyTo
            ? rpc(
                'create_post_reply',
                { ...args, parent_id: action.replyTo },
                signal,
              )
            : rpc('create_post_comment', args, signal)
          : rpc('delete_post_comment', args, signal)
      ).catch(handle);
      check(signal);
      // A committed write must never be reported as failed if a subsequent read fails.
      // A pre-write single-post query would otherwise be reused by fetchQuery.
      // Other in-flight batches already have per-post version checks.
      await client.cancelQueries({
        queryKey: [...key, 'batch', id],
        exact: true,
      });
      check(signal);
      await Promise.allSettled([
        client.resetQueries({ queryKey: commentsKey(id), exact: true }),
        refreshCounts(post),
      ]);
      return result;
    };
  }
  async function refreshCounts(post: Journal) {
    const slot = slotFor(post);
    await client.invalidateQueries({
      queryKey: summaryKey(post.id),
      refetchType: 'none',
    });
    await slot.pending?.result.catch(() => undefined);
    check(slot.controller.signal);
    await loadPage([post], true);
  }
  async function comments(
    post: Journal,
    cursor: Cursor | null = null,
    pageSignal?: AbortSignal,
  ) {
    const { signal } = slotFor(post).controller;
    confirmed(post.id);
    const active = pageSignal ?? signal;
    const data = await rpc(
      'get_post_comments',
      {
        target_post_id: post.id,
        page_size: 20,
        before_at: cursor?.created_at ?? null,
        before_id: cursor?.id ?? null,
      },
      active,
    ).catch(handle);
    check(signal);
    check(active);
    return Promise.all(
      data.map(async (row) => {
        const current = row.author_state === 'current' && !!row.author_id;
        const author = current ? row.author_id : null;
        const path =
          author && row.avatar_path?.startsWith(author + '/')
            ? row.avatar_path
            : null;
        const avatarUrl = await signedAvatar(
          commentsKey(post.id),
          author,
          path,
          active,
        );
        check(signal);
        return {
          ...row,
          author_id: author,
          display_name: current ? row.display_name : null,
          avatar_path: path,
          avatarUrl,
        };
      }),
    );
  }
  async function commentPage(
    post: Journal,
    cursor: Cursor | null,
    signal: AbortSignal,
  ) {
    const rows = await comments(post, cursor, signal);
    const last = rows.at(-1);
    return {
      rows,
      next:
        rows.length === 20 && last
          ? { created_at: last.created_at, id: last.id }
          : null,
    };
  }
  // Broadcasts are hints only. Never apply remote deltas or accept a new post
  // from the channel, and let the local like writer finish before reconciliation.
  async function reconcile(changes: Map<string, Set<string>>) {
    const entries = [...changes].flatMap(([id, kinds]) => {
      const slot = slots.get(id);
      return slot ? [{ id, kinds, slot }] : [];
    });
    await Promise.all(
      entries.map(({ slot }) => slot.pending?.result.catch(() => undefined)),
    );
    check();
    const valid = entries.filter(({ id, slot }) => slots.get(id) === slot);
    const posts = valid.map(({ id }) => ({ id, pet_id: petId }));
    // Separate from pre-event page requests; slot versions fence late replies.
    await loadPage(posts, true, true);
    check();
    await Promise.all(
      valid.map(async ({ id, kinds, slot }) => {
        if (slots.get(id) !== slot) return;
        const keys = [];
        if (kinds.has('journal_likes')) {
          await client.cancelQueries({ queryKey: [...peopleKey(id), 'page'] });
          keys.push([...peopleKey(id), 'sheet']);
        }
        if (kinds.has('journal_comments')) keys.push(commentsKey(id));
        await Promise.all(
          keys.map(async (queryKey) => {
            const filters = { queryKey, exact: true };
            // An initial list fetch cannot be superseded by invalidation alone.
            await client.cancelQueries(filters);
            if (slots.get(id) !== slot) return;
            await client.invalidateQueries(filters, { throwOnError: true });
          }),
        );
      }),
    );
  }
  return {
    reconcile,
    accessLost,
    userId,
    marker,
    role,
    peopleKey,
    commentsKey,
    commentPage,
    refreshCounts,
    isActive: () => !closed,
    summaryKey,
    loadPage,
    setLike,
    likers,
    comment,
    comments,
    forget,
    clearPeople,
    close,
  };
}

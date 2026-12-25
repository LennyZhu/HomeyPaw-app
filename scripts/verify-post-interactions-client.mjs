import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { randomUUID } from 'node:crypto';
import { QueryClient } from '@tanstack/react-query';
import {
  classifyInteractionError,
  probeInteractions,
  interactionCapability,
  summaries,
} from '../src/features/posts/interactions/interaction-rpc.ts';
import { shouldClearFamilyQuery } from '../src/features/family/family-context-state.ts';
import { shouldClearRevokedPetQuery } from '../src/features/pets/pet-access-state.ts';
registerHooks({
  resolve(name, ctx, next) {
    return next(name === './interaction-rpc' ? name + '.ts' : name, ctx);
  },
});
const { interactionsFor, forgetInteractionPost } =
  await import('../src/features/posts/interactions/interaction-state.ts');
const missing = {
  code: 'PGRST202',
  message:
    'Could not find the function public.get_post_interaction_summaries(target_post_ids) in the schema cache',
};
const timeout = Object.assign(new Error('network timeout'), { status: 0 });
const post = { id: 'p', pet_id: 'dog' };
const row = (liked = false, id = 'p', membership_id = 'first') => ({
  post_id: id,
  comment_count: 5,
  like_count: liked ? 3 : 2,
  liked_by_me: liked,
  membership_id,
});
const wait = () => Promise.withResolvers();
const tick = () => new Promise((resolve) => setImmediate(resolve));
const families = ['families', 'u', 'list'];
const pets = ['pets', 'u'];
const family = (role = 'member', nonce = 'first', user = 'u') => [
  {
    family: { id: 'f' },
    membership: {
      role,
      user_id: user,
      family_id: 'f',
      interaction_membership_id: nonce,
    },
  },
];
function setup(t) {
  const client = new QueryClient();
  t.after(() => client.clear());
  const calls = [];
  const handlers = {};
  const signed = [];
  const services = {
    uuid: randomUUID,
    sign: async (path) => {
      signed.push(path);
      return 'url';
    },
    rpc: async (name, args, signal) => {
      calls.push({ name, args, signal });
      if (handlers[name]) return handlers[name](args, signal);
      if (name === summaries)
        return args.target_post_ids.map((id) => row(false, id));
      if (name === 'set_post_like')
        return [row(args.liked, args.target_post_id)];
      throw Error(name);
    },
  };
  const login = (user) => {
    client.setQueryData(['backend-capability', user], 'FAMILY_MULTI_PET');
    client.setQueryData(
      ['families', user, 'list'],
      family('member', 'first', user),
    );
    client.setQueryData(
      ['pets', user],
      [
        { id: 'dog', family_id: 'f' },
        { id: 'cat', family_id: 'f' },
      ],
    );
  };
  login('u');
  const get = (pet = 'dog', user = 'u') =>
    interactionsFor(client, user, pet, services);
  const api = get();
  const value = (id = 'p') => client.getQueryData(api.summaryKey(id));
  const writes = () => calls.filter((c) => c.name === 'set_post_like');
  return {
    api,
    client,
    get,
    handlers,
    services,
    calls,
    signed,
    value,
    writes,
    login,
  };
}
async function ready(t) {
  const env = setup(t);
  await env.api.loadPage([post]);
  return env;
}
test('capability missing, stale cache, recovery and malformed response', async (t) => {
  const { client } = setup(t);
  const state = () => interactionCapability(client, 'u');
  const probe = (fn) => probeInteractions(client, 'u', fn);
  assert.equal(state(), 'unknown');
  for (let i = 0; i < 2; i++)
    assert.equal(
      await probe(async () => {
        throw missing;
      }),
      'unavailable',
    );
  assert.equal(
    await probe(async (n, args) => {
      assert.equal(n, summaries);
      assert.deepEqual(args, { target_post_ids: [] });
      return [];
    }),
    'supported',
  );
  await assert.rejects(probe(async () => null));
  assert.equal(state(), 'error');
});
for (const [error, expected] of [
  [missing, 'unavailable'],
  [
    { ...missing, message: 'public.get_post_interaction_summaries(other)' },
    'service',
  ],
  [{ ...missing, message: 'public.not_here(target_post_ids)' }, 'service'],
  [{ code: '42501' }, 'permission'],
  [{ status: 401 }, 'auth'],
  [{ status: 403 }, 'permission'],
  [timeout, 'network'],
  [{ code: '22023' }, 'conflict'],
  [{ message: 'APP_MAINTENANCE' }, 'gate'],
  [{ message: 'APP_UPDATE_REQUIRED' }, 'gate'],
  [{ code: 'XX000' }, 'service'],
]) {
  test('classify ' + JSON.stringify(error), () =>
    assert.equal(classifyInteractionError(error), expected),
  );
}
test('legacy and pre-social family backends are not routed to writes', (t) => {
  const { client, get } = setup(t);
  client.setQueryData(['backend-capability', 'u'], 'LEGACY_PET');
  assert.equal(get(), undefined);
  client.setQueryData(['backend-capability', 'u'], 'FAMILY_MULTI_PET');
  client.setQueryData(families, family('owner', null));
  assert.equal(get(), undefined);
});
test('one batch per new page, in-flight dedup, unique 50 chunk limit, no reads or liker prefetch', async (t) => {
  const { api, calls, get } = setup(t);
  const pages = Array.from({ length: 116 }, (_, i) => ({
    ...post,
    id: String(i),
  }));
  await Promise.all([
    api.loadPage(pages.slice(0, 10)),
    get().loadPage(pages.slice(0, 10).reverse()),
  ]);
  await api.loadPage(pages.slice(0, 20));
  await api.loadPage([...pages, ...pages]);
  assert.deepEqual(
    calls.map((c) => c.args.target_post_ids.length),
    [10, 10, 50, 46],
  );
  assert.ok(calls.every((c) => c.name === summaries));
  assert.throws(() => api.setLike({ ...post, pet_id: 'cat' }, true));
});
test('no invented zeros on errors or missing posts', async (t) => {
  const { api, handlers, value } = await ready(t);
  handlers[summaries] = () => {
    throw timeout;
  };
  await assert.rejects(api.loadPage([post], true));
  assert.equal(value().like_count, 2);
  handlers[summaries] = () => [];
  await api.loadPage([post], true);
  assert.equal(value(), undefined);
});
test('late reads cannot replace newer refresh or confirmed like', async (t) => {
  const { api, handlers, value } = setup(t);
  const slow = wait();
  handlers[summaries] = () => slow.promise;
  const old = api.loadPage([post, { ...post, id: 'q' }]);
  handlers[summaries] = () => [row()];
  await api.loadPage([post]);
  await api.setLike(post, true);
  slow.resolve([row(), row(false, 'q')]);
  await old;
  assert.equal(value().like_count, 3);
});
test('repeat targets, unlike and no negative count', async (t) => {
  const { api, value, writes } = await ready(t);
  for (const liked of [false, true, true, false, false])
    await api.setLike(post, liked);
  assert.deepEqual(
    writes().map((c) => c.args.liked),
    [true, false],
  );
  assert.equal(value().like_count, 2);
});
test('feed and detail share one writer, pending overlay survives refresh', async (t) => {
  const { api, get, handlers, value, writes } = await ready(t);
  const a = wait(),
    b = wait();
  handlers.set_post_like = ({ liked }) => (liked ? a.promise : b.promise);
  const first = api.setLike(post, true);
  assert.equal(value().like_count, 3);
  const second = get().setLike(post, false);
  assert.equal(writes().length, 1);
  handlers[summaries] = () => [row(true)];
  await api.loadPage([post], true);
  assert.equal(value().like_count, 2);
  a.resolve([row(true)]);
  await tick();
  assert.equal(writes().length, 2);
  assert.equal(value().liked_by_me, false);
  b.resolve([row()]);
  await Promise.all([first, second]);
  assert.equal(value().pending, false);
});
test('latest target coalesces and explicit failure rolls back', async (t) => {
  const { api, handlers, value, writes } = await ready(t);
  const a = wait();
  handlers.set_post_like = () => a.promise;
  const first = api.setLike(post, true);
  api.setLike(post, false);
  api.setLike(post, true);
  a.resolve([row(true)]);
  await first;
  assert.equal(writes().length, 1);
  handlers.set_post_like = () => {
    throw { code: '22023' };
  };
  await assert.rejects(api.setLike(post, false));
  assert.equal(value().like_count, 3);
});
for (const committed of [true, false, null])
  test('timeout readback ' + committed, async (t) => {
    const { api, handlers, value, writes } = await ready(t);
    handlers.set_post_like = () => {
      throw timeout;
    };
    handlers[summaries] = () => {
      if (committed === null) throw timeout;
      return [row(committed)];
    };
    if (committed) await api.setLike(post, true);
    else await assert.rejects(api.setLike(post, true));
    assert.equal(writes().length, 1);
    assert.equal(value().liked_by_me, !!committed);
  });
test('comment retry uses identical id and membership, all writes bound', async (t) => {
  const { api, handlers, calls } = await ready(t);
  let attempt = 0;
  handlers.create_post_comment = () => {
    if (!attempt++) throw timeout;
    return 'id';
  };
  const send = api.comment(post, { body: 'ok' });
  await assert.rejects(send());
  await send();
  assert.deepEqual(calls[1].args, calls[2].args);
  handlers.delete_post_comment = () => undefined;
  await api.comment(post, { deleteId: 'id' })();
  handlers.get_post_comments = () => [];
  assert.deepEqual(await api.comments(post), []);
  await api.setLike(post, true);
  assert.ok(
    calls
      .filter((c) => !c.name.startsWith('get_'))
      .every((c) => c.args.expected_membership_id === 'first'),
  );
});
test('explicit liker pagination, private avatar cache and write invalidation', async (t) => {
  const { api, handlers, signed, client, calls } = await ready(t);
  const rows = Array.from({ length: 20 }, (_, i) => ({
    id: String(i),
    created_at: '2026-01-01T00:00:00.123456Z',
    user_id: 'm',
    avatar_path: i ? 'm/a' : 'other/a',
  }));
  handlers.get_post_likers = () => rows;
  const page = await api.likers(post);
  assert.deepEqual(signed, ['m/a']);
  assert.equal(page.members[0].avatarUrl, null);
  await api.likers(post, page.next);
  assert.equal(calls.at(-1).args.before_id, '19');
  assert.equal(calls.at(-1).args.before_at, rows[0].created_at);
  await api.setLike(post, true);
  assert.ok(
    !client
      .getQueryCache()
      .findAll()
      .some((q) => q.queryKey.includes('likers')),
  );
});
test('late roster never signs after removal', async (t) => {
  const { api, handlers, signed, client } = await ready(t);
  const slow = wait();
  handlers.get_post_likers = () => slow.promise;
  const done = assert.rejects(api.likers(post));
  client.setQueryData(families, []);
  slow.resolve([{ user_id: 'm', avatar_path: 'm/a' }]);
  await done;
  await tick();
  assert.deepEqual(signed, []);
});
test('in flight signing cannot repopulate after logout', async (t) => {
  const { api, handlers, services, client } = setup(t);
  const slow = wait();
  services.sign = () => slow.promise;
  api.close();
  const other = interactionsFor(client, 'u', 'dog', services);
  await other.loadPage([post]);
  handlers.get_post_likers = () => [{ user_id: 'm', avatar_path: 'm/a' }];
  const done = assert.rejects(other.likers(post));
  await tick();
  client.clear();
  slow.resolve('private');
  await done;
  await tick();
  assert.equal(client.getQueryCache().getAll().length, 0);
});
for (const mode of [
  'account',
  'leave',
  'rejoin',
  'family',
  'pet',
  'post',
  'viewer',
  'denied',
])
  test('late writes discarded: ' + mode, async (t) => {
    const { api, handlers, value, writes, client, login, get } = await ready(t);
    const send = api.comment(post, { body: 'late' });
    const slow = wait();
    handlers.set_post_like = () => slow.promise;
    const done = assert.rejects(api.setLike(post, true));
    api.setLike(post, false);
    if (mode === 'account') {
      client.clear();
      login('other');
      assert.ok(get('dog', 'other'));
    }
    if (mode === 'leave') client.setQueryData(families, []);
    if (mode === 'family')
      client.removeQueries({
        predicate: (q) => shouldClearFamilyQuery(q.queryKey, 'u', 'f'),
      });
    if (mode === 'pet')
      client.removeQueries({
        predicate: (q) => shouldClearRevokedPetQuery(q.queryKey, 'u', 'dog'),
      });
    if (mode === 'post') forgetInteractionPost(client, 'u', 'p');
    if (mode === 'rejoin')
      client.setQueryData(families, family('member', 'new'));
    if (mode === 'viewer') client.setQueryData(families, family('viewer'));
    if (mode === 'denied') slow.reject({ code: '42501' });
    else slow.resolve([row(true)]);
    await done;
    await assert.rejects(send());
    assert.equal(writes().length, 1);
    assert.equal(value(), undefined);
    if (mode === 'rejoin') {
      handlers[summaries] = () => [row(false, 'p', 'new')];
      await get().loadPage([post]);
      await get().setLike(post, true);
      assert.equal(writes()[1].args.expected_membership_id, 'new');
    }
  });
test('viewer may withdraw and cannot create', async (t) => {
  const { client, get, handlers } = await ready(t);
  client.setQueryData(families, family('viewer'));
  handlers[summaries] = () => [row(true)];
  const viewer = get();
  await viewer.loadPage([post]);
  assert.throws(() => viewer.setLike(post, true));
  assert.throws(() => viewer.comment(post, { body: 'x' }));
  await viewer.setLike(post, false);
});
test('pet switching preserves other authorized cache', async (t) => {
  const { get, api, value } = await ready(t);
  await get('cat').loadPage([{ id: 'q', pet_id: 'cat' }]);
  assert.equal(get(), api);
  assert.equal(value().comment_count, 5);
});

test('a missing post does not cancel sibling results', async (t) => {
  const { api, value, handlers } = await ready(t);
  handlers[summaries] = () => [row(false, 'q')];
  await api.loadPage([post, { ...post, id: 'q' }], true);
  assert.equal(value(), undefined);
  assert.equal(value('q').like_count, 2);
});
test('changed server nonce fences both pets and rejects old comment intent', async (t) => {
  const { get, api, handlers, client, value } = await ready(t);
  const cat = get('cat');
  await cat.loadPage([{ id: 'q', pet_id: 'cat' }]);
  const send = api.comment(post, { body: 'late' });
  handlers[summaries] = () => [row(true, 'p', 'replacement')];
  await assert.rejects(api.loadPage([post], true), { code: '42501' });
  assert.equal(value(), undefined);
  assert.equal(client.getQueryData(cat.summaryKey('q')), undefined);
  assert.equal(get(), undefined);
  await assert.rejects(send());
});
test('commit unknown invalidates rollback and next page reload reconciles', async (t) => {
  const { api, handlers, client, value } = await ready(t);
  handlers.set_post_like = handlers[summaries] = () => {
    throw timeout;
  };
  await assert.rejects(api.setLike(post, true));
  assert.equal(client.getQueryState(api.summaryKey('p')).isInvalidated, true);
  handlers[summaries] = () => [row(true)];
  await api.loadPage([post]);
  assert.equal(value().liked_by_me, true);
});
test('second target after a timed-out commit uses readback, one compensating write', async (t) => {
  const { api, handlers, writes, value } = await ready(t);
  const slow = wait();
  handlers.set_post_like = ({ liked }) => (liked ? slow.promise : [row()]);
  handlers[summaries] = () => [row(true)];
  const result = api.setLike(post, true);
  api.setLike(post, false);
  slow.reject(timeout);
  await result;
  assert.deepEqual(
    writes().map((c) => c.args.liked),
    [true, false],
  );
  assert.equal(value().like_count, 2);
});
test('production adapter checks account, refreshes 401 without replay and filters cancelled avatar paths', async (t) => {
  const hooks = registerHooks({
    resolve(name, ctx, next) {
      if (name === '@/lib/supabase/client')
        return {
          shortCircuit: true,
          url: 'data:text/javascript,export const requireSupabase=()=>globalThis.socialFixture',
        };
      if (name === '@/features/profile/profile-avatar')
        return {
          shortCircuit: true,
          url: "data:text/javascript,export const profileAvatarBucket='profile-avatars'",
        };
      if (name === 'expo-crypto') return next('node:crypto', ctx);
      if (name === '@/features/media/storage-signed-url')
        return next(
          new URL(
            '../src/features/media/storage-signed-url.ts',
            import.meta.url,
          ).href,
          ctx,
        );
      if (name === './interaction-state') return next(name + '.ts', ctx);
      return next(name, ctx);
    },
  });
  t.after(() => {
    hooks.deregister();
    delete globalThis.socialFixture;
  });
  const { probeJournalInteractions } =
    await import('../src/features/posts/interactions/interaction-client.ts');
  const { createBatchSigner } =
    await import('../src/features/media/storage-signed-url.ts');
  const { client } = setup(t);
  const batches = [];
  let calls = 0,
    refreshes = 0;
  globalThis.socialFixture = {
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: 'u' }, access_token: 'test' } },
      }),
      refreshSession: async () => {
        refreshes++;
      },
    },
    rpc: () => {
      calls++;
      return {
        abortSignal: async () => ({ error: new Error('auth'), status: 401 }),
      };
    },
    storage: {
      from: () => ({
        createSignedUrls: async (paths) => {
          batches.push(paths);
          return { data: paths.map((path) => ({ path, signedUrl: 'ok' })) };
        },
      }),
    },
  };
  await assert.rejects(probeJournalInteractions(client, 'wrong'), {
    status: 401,
  });
  assert.equal(calls, 0);
  await assert.rejects(probeJournalInteractions(client, 'u'), { status: 401 });
  assert.equal(calls, 1);
  assert.equal(refreshes, 1);
  const sign = createBatchSigner('profile-avatars');
  const controller = new AbortController();
  const cancelled = assert.rejects(sign('former/photo', controller.signal));
  const current = sign('current/photo');
  controller.abort();
  await cancelled;
  assert.equal(await current, 'ok');
  assert.deepEqual(batches, [['current/photo']]);
});

test('comment cursors preserve microseconds and anonymous authors never use cached identity', async (t) => {
  const { api, handlers, calls, signed } = await ready(t);
  const rows = Array.from({ length: 20 }, (_, i) => ({
    id: String(i),
    created_at: '2026-12-15T08:30:00.123456Z',
    author_id: 'm',
    avatar_path: i === 2 ? 'other/secret' : 'm/pic',
    display_name: 'Name',
    author_state: i === 0 ? 'former' : i === 1 ? 'deleted' : 'current',
    body: 'Hello',
  }));
  handlers.get_post_comments = () => rows;
  const signal = new AbortController().signal;
  const page = await api.commentPage(post, null, signal);
  assert.deepEqual(signed, ['m/pic']);
  for (const r of page.rows.slice(0, 2)) {
    assert.equal(r.display_name, null);
    assert.equal(r.author_id, null);
    assert.equal(r.avatarUrl, null);
    assert.equal(r.avatar_path, null);
  }
  assert.equal(page.rows[2].avatarUrl, null);
  assert.equal(page.rows[3].avatarUrl, 'url');
  handlers.get_post_comments = () => [];
  assert.equal((await api.commentPage(post, page.next, signal)).next, null);
  assert.deepEqual(calls.at(-1).args, {
    target_post_id: 'p',
    page_size: 20,
    before_at: rows[19].created_at,
    before_id: '19',
  });
});
test('comment writes validate Unicode, reload real counts and preserve confirmed success when refresh fails', async (t) => {
  const { api, handlers, calls, value } = await ready(t);
  for (const body of [' \u0085\uFEFF', '🐾'.repeat(501)])
    assert.throws(() => api.comment(post, { body }));
  handlers.create_post_comment = () => 'comment';
  handlers[summaries] = () => [{ ...row(), comment_count: 6 }];
  assert.equal(
    await api.comment(post, { body: '  ' + '🐾'.repeat(500) + ' ' })(),
    'comment',
  );
  assert.equal(value().comment_count, 6);
  assert.equal(
    calls.find((c) => c.name === 'create_post_comment').args.comment_body,
    '🐾'.repeat(500),
  );
  handlers.delete_post_comment = () => undefined;
  handlers[summaries] = () => [row()];
  await api.comment(post, { deleteId: 'comment' })();
  assert.equal(value().comment_count, 5);
  handlers[summaries] = () => {
    throw timeout;
  };
  assert.equal(await api.comment(post, { body: 'test' })(), 'comment');
});
test('comment page completion after dismissal or role change cannot restore private rows', async (t) => {
  const { api, handlers, client } = await ready(t);
  const abort = new AbortController();
  const pending = wait();
  handlers.get_post_comments = () => pending.promise;
  const result = api.commentPage(post, null, abort.signal);
  abort.abort();
  pending.resolve([]);
  await assert.rejects(result);
  const retry = api.comment(post, { body: 'Hello' });
  client.setQueryData(families, family('viewer'));
  await assert.rejects(retry());
  assert.equal(api.isActive(), false);
});

test('a pre-send single post summary cannot replace the committed comment count', async (t) => {
  const { api, handlers, value } = await ready(t);
  const stale = wait();
  handlers[summaries] = () => stale.promise;
  const old = api.loadPage([post], true).catch(() => undefined);
  await tick();
  handlers.create_post_comment = () => 'saved';
  handlers[summaries] = () => [{ ...row(), comment_count: 6 }];
  const sent = api.comment(post, { body: 'new' })();
  await tick();
  stale.resolve([row()]);
  await Promise.all([old, sent]);
  assert.equal(value().comment_count, 6);
});

const { watchJournal } =
  await import('../src/features/posts/interactions/journal-realtime.ts');
test('live hints re-read only known posts, invalidate visible lists and fence earlier page results', async (t) => {
  const { api, client, handlers, calls, value } = await ready(t);
  const lag = wait();
  handlers[summaries] = () => lag.promise;
  const old = api.loadPage([post], true);
  await tick();
  const people = [...api.peopleKey('p'), 'sheet'];
  const comments = api.commentsKey('p');
  client.setQueryData(people, []);
  client.setQueryData(comments, []);
  handlers[summaries] = () => [{ ...row(true), comment_count: 8 }];
  await api.reconcile(
    new Map([
      ['p', new Set(['journal_likes', 'journal_comments'])],
      ['foreign', new Set(['journal_likes'])],
    ]),
  );
  assert.deepEqual(calls.at(-1).args.target_post_ids, ['p']);
  lag.resolve([row(false)]);
  await old;
  assert.equal(value().comment_count, 8);
  assert.equal(value().liked_by_me, true);
  assert(client.getQueryState(people).isInvalidated);
  assert(client.getQueryState(comments).isInvalidated);
});
test('private subscription coalesces, ignores wrong scope and late events, catches up and revokes', async (t) => {
  const { api, client, value } = await ready(t);
  let epoch = 1;
  const channels = [],
    removed = [],
    changes = [];
  const connection = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'u' } } } }),
    },
    realtime: { setAuth: async () => {} },
    rpc(name, args) {
      assert.equal(name, 'get_journal_channel_version');
      assert.deepEqual(args, {
        target_family_id: 'f',
        expected_membership_id: 'first',
        expected_role: 'member',
      });
      return {
        abortSignal: async () =>
          epoch ? { data: epoch } : { error: { code: '42501' } },
      };
    },
    channel(topic, options) {
      const listeners = {};
      const room = {
        topic,
        options,
        on(type, { event }, fn) {
          assert.equal(type, 'broadcast');
          listeners[event] = fn;
          return room;
        },
        subscribe(fn) {
          room.status = fn;
          fn('SUBSCRIBED');
        },
        emit(name, id) {
          listeners[name]({ payload: { post_id: id, like_count: 999 } });
        },
      };
      channels.push(room);
      return room;
    },
    removeChannel: async (room) => {
      removed.push(room);
    },
  };
  const stop = watchJournal(
    connection,
    { ...api, reconcile: async (batch) => changes.push(batch) },
    () => new Set(['p']),
  );
  t.after(stop);
  const settle = () => new Promise((r) => setTimeout(r, 180));
  await settle();
  const first = channels[0];
  assert.equal(first.topic, 'family:f:journal:v1');
  assert.equal(first.options.config.private, true);
  assert.equal(changes.length, 1);
  first.emit('journal_likes', 'foreign');
  first.emit('journal_likes', 'p');
  first.emit('journal_likes', 'p');
  first.emit('journal_comments', 'p');
  await settle();
  assert.equal(changes.length, 2);
  assert.deepEqual([...changes[1].keys()], ['p']);
  assert.equal(changes[1].get('p').size, 2);
  assert.equal(value().like_count, 2);
  epoch = 2;
  first.emit('journal_rotated');
  await settle();
  assert.equal(channels[1].topic, 'family:f:journal:v2');
  assert.equal(removed[0], first);
  first.emit('journal_comments', 'p');
  channels[1].status('CHANNEL_ERROR');
  await new Promise((r) => setTimeout(r, 1300));
  assert.equal(changes.length, 4);
  assert.equal(channels.length, 3);
  epoch = null;
  channels[2].emit('journal_rotated');
  await tick();
  assert(!api.isActive());
  assert.equal(value(), undefined);
  assert(client.getQueryState(families).isInvalidated);
  assert.equal(removed.length, 3);
});

test('reply retry preserves the target, membership and request key', async (t) => {
  const { api, handlers, calls } = await ready(t);
  let first = true;
  handlers.create_post_reply = () => {
    if (first) {
      first = false;
      throw timeout;
    }
    return 'saved';
  };
  const send = api.comment(post, { body: 'reply', replyTo: 'parent' });
  await assert.rejects(send());
  await send();
  const replies = calls.filter((c) => c.name === 'create_post_reply');
  assert.equal(replies.length, 2);
  assert.deepEqual(replies[0].args, replies[1].args);
  assert.equal(replies[0].args.parent_id, 'parent');
  assert.ok(replies[0].args.expected_membership_id);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const load = (path, dependencies = {}) => {
  const { outputText } = ts.transpileModule(read(path), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: path,
  });
  const exports = {};
  runInNewContext(outputText, {
    exports,
    require: (id) => {
      assert(Object.hasOwn(dependencies, id), id);
      return dependencies[id];
    },
  });
  return exports;
};
const feed = load('src/features/journal/journal-feed.ts');
const browsing = load('src/features/journal/journal-browsing.ts');
const select = load('src/features/posts/post-query-contract.ts');
const normalize = (value) => JSON.parse(JSON.stringify(value));

const filters = {
  media: 'photos',
  search: '  Café (pet).* [%_]  ',
  tag: 'walk',
};
const dateRange = { startDate: '2026-09-01', endDate: '2026-09-30' };
const term = filters.search.trim();
const pattern = feed.journalContentPattern(filters.search);
assert(new RegExp(pattern, 'iu').test(`About ${term.toLowerCase()} today`));
assert(!new RegExp(pattern, 'iu').test('Café pet --'));
assert.equal(feed.journalContentPattern('  '), '');
assert.equal(
  feed.journalSearchPredicate('海邊'),
  'content.imatch."海邊",location_name.imatch."海邊"',
);
assert.equal(
  feed.journalSearchPredicate('a,"b'),
  'content.imatch."a,\\"b",location_name.imatch."a,\\"b"',
);

let capability = 'FAMILY';
let userId = 'user-1';
let calls = [];
const fixture = Array.from({ length: 11 }, (_, index) => ({
  id: `post-${index}`,
  event_date: '2026-09-29',
  created_at: '2026-09-29T07:43:00Z',
  post_media: [],
  post_videos: null,
}));
const builder = {
  then: (resolve) =>
    Promise.resolve({ data: fixture, error: null }).then(resolve),
};
for (const method of [
  'select',
  'eq',
  'order',
  'limit',
  'filter',
  'gte',
  'lt',
  'or',
]) {
  builder[method] = (...args) => {
    calls.push([method, ...normalize(args)]);
    return builder;
  };
}
const { usePosts: queryForPosts, postKeys } = load(
  'src/features/posts/post-queries.ts',
  {
    '@tanstack/react-query': { useInfiniteQuery: (options) => options },
    '@/features/auth/auth-context': {
      useAuth: () => ({ user: userId ? { id: userId } : null }),
    },
    '@/features/family/backend-capability': {
      useBackendCapability: () => ({ data: capability }),
    },
    '@/features/family/family-queries': {},
    '@/features/media/storage-signed-url': {},
    '@/features/journal/journal-browsing': browsing,
    '@/features/journal/journal-feed': feed,
    '@/features/pets/pet-dates': {},
    '@/lib/supabase/client': {
      requireSupabase: () => ({
        from: (table) => {
          assert.equal(table, 'posts');
          return builder;
        },
      }),
    },
    './post-media': {},
    './interactions/interaction-state': load(
      'src/features/posts/interactions/interaction-state.ts',
      {
        './interaction-rpc': load(
          'src/features/posts/interactions/interaction-rpc.ts',
        ),
      },
    ),
    './post-publishing': {},
    './post-query-contract': select,
    './video/post-video-storage': {},
  },
);

const query = queryForPosts('pet-a', dateRange, filters);
assert.equal(query.enabled, true);
assert.deepEqual(normalize(query.queryKey), [
  'posts',
  'user-1',
  'list',
  'pet-a',
  '2026-09-01:2026-09-30',
  'photos',
  term,
  'walk',
]);
assert.deepEqual(normalize(postKeys.list('user-1', 'pet-a')), [
  'posts',
  'user-1',
  'list',
  'pet-a',
  'all',
]);
assert.notDeepEqual(
  normalize(query.queryKey),
  normalize(queryForPosts('pet-b', dateRange, filters).queryKey),
);
assert.notDeepEqual(
  normalize(query.queryKey),
  normalize(
    queryForPosts('pet-a', dateRange, { ...filters, tag: 'travel' }).queryKey,
  ),
);
const page = await query.queryFn({ pageParam: query.initialPageParam });
assert.equal(page.posts.length, 10);
assert.equal(page.nextCursor.id, 'post-9');
const bounds = browsing.toJournalCreatedAtBounds(dateRange);
assert.deepEqual(calls, [
  ['select', '*, post_media!inner(*), post_videos(*)'],
  ['eq', 'pet_id', 'pet-a'],
  ['order', 'event_date', { ascending: false }],
  ['order', 'created_at', { ascending: false }],
  ['order', 'id', { ascending: false }],
  ['order', 'position', { ascending: true, referencedTable: 'post_media' }],
  ['limit', 11],
  ['or', feed.journalSearchPredicate(term)],
  ['eq', 'tag', 'walk'],
  ['gte', 'created_at', bounds.startUtc],
  ['lt', 'created_at', bounds.endExclusiveUtc],
]);
calls = [];
await query.queryFn({ pageParam: query.getNextPageParam(page) });
assert.deepEqual(calls.slice(0, 2), [
  ['select', '*, post_media!inner(*), post_videos(*)'],
  ['eq', 'pet_id', 'pet-a'],
]);
assert(
  calls.some(
    ([method, predicate]) =>
      method === 'or' && predicate.includes('id.lt.post-9'),
  ),
);
calls = [];
await queryForPosts('pet-a', undefined, {
  media: 'videos',
  search: '',
}).queryFn({
  pageParam: null,
});
assert.deepEqual(calls[0], [
  'select',
  '*, post_media(*), post_videos!inner(*)',
]);
calls = [];
capability = 'LEGACY_PET';
const legacy = await queryForPosts('pet-a', undefined, {
  media: 'videos',
  search: '',
}).queryFn({ pageParam: null });
assert.deepEqual(normalize(legacy), { nextCursor: null, posts: [] });
assert.deepEqual(calls, []);
assert.equal(queryForPosts(null).enabled, false);
userId = null;
assert.equal(queryForPosts('pet-a').enabled, false);

const journal = read('src/features/journal/journal-screen.tsx');
const nine = {
  id: 'nine',
  post_media: Array.from({ length: 9 }, (_, index) => ({
    id: 'photo-' + index,
  })),
  post_videos: null,
};
const later = {
  id: 'later',
  post_media: [{ id: 'later-photo' }],
  post_videos: null,
};
const textOnly = { id: 'text', post_media: [], post_videos: null };
const videos = [1, 2, 3].map((id) => ({
  id: 'entry-' + id,
  post_media: [],
  post_videos: { id: 'video-' + id },
}));
const posts = [nine, textOnly, ...videos, nine, later, videos[1]];
const photoRows = feed.journalRows(posts, 'photos');
assert.deepEqual(normalize(photoRows.map((row) => row.length)), [3, 3, 3, 1]);
assert.deepEqual(normalize(photoRows.flat().map((item) => item.id)), [
  ...nine.post_media.map((photo) => photo.id),
  'later-photo',
]);
assert.equal(photoRows[2][2].photoIndex, 8);
assert.equal(photoRows[2][2].post, nine);
assert.equal(photoRows[3][0].photoIndex, 0);
const videoRows = feed.journalRows(posts, 'videos');
assert.deepEqual(
  normalize(videoRows.map((row) => row.map((item) => item.id))),
  [['video-1', 'video-2'], ['video-3']],
);
assert.equal(feed.journalRows([textOnly], 'all')[0][0].post, textOnly);
for (const mode of ['photos', 'videos']) {
  assert.equal(feed.journalRows([textOnly], mode).length, 0);
  assert.equal(feed.journalRows([], mode).length, 0);
}
assert(!journal.includes("setMedia('all')"));
assert(journal.includes('onOpenEntry={props.onPress}'));
assert(journal.includes('media: item.post.post_media'));
assert(journal.includes("t('journal.noPhotos')"));
assert(journal.includes("t('journal.noVideos')"));
assert(journal.includes('usePetMembers(petId)'));
assert(journal.includes('membersQuery.isError'));
assert.match(
  journal,
  /authorMember = item\.post\.author_id\s+\? membersById\[item\.post\.author_id\]\s+: undefined/u,
);
assert(journal.includes('parseDateOnly(post.event_date)'));
assert(!journal.includes('createTimelineItems'));
assert(!journal.includes('usePostReaders'));
assert.match(journal, /\{interactions \? <View|\{interactions \? \(/u);
assert(journal.includes("t('journal.searchEmpty')"));
assert(journal.includes("t('journal.filterEmpty')"));

const jsx = (type, props) => ({ type, props });
const imageStyle = {
  position: 'absolute',
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};
const { PostMediaPreview } = load(
  'src/features/posts/components/post-media-preview.tsx',
  {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'expo-image': { Image: 'Image' },
    '@expo/vector-icons/Ionicons': {},
    react: { useState: () => [undefined, () => {}] },
    'react-native': {
      View: 'View',
      Pressable: 'Pressable',
      StyleSheet: { create: (styles) => styles, absoluteFill: imageStyle },
    },
    'react-i18next': { useTranslation: () => ({ t: (key) => key }) },
    '@/components/app-text': { AppText: 'AppText' },
    '@/features/media/storage-signed-url': {
      createStorageImageSource: (_, path, uri) => (uri ? { uri, path } : null),
    },
    '@/theme/home-and-tabs': { homeColors: {} },
    '../post-media': { postMediaBucket: 'post-media' },
  },
);
const nodes = (node) =>
  Array.isArray(node)
    ? node.flatMap(nodes)
    : node?.props
      ? [node, ...nodes(node.props.children)]
      : [];
let opened;
let retries = [];
for (let count = 0; count <= 9; count++) {
  const media = Array.from({ length: count }, (_, index) => ({
    id: `photo-${index}`,
    storage_path: `path-${index}`,
    width: 1000,
    height: 750,
  }));
  const tree = PostMediaPreview({
    media,
    mediaUrls: { 'path-0': 'signed:photo' },
    hasLoadError: true,
    onPhotoPress: (index) => {
      opened = index;
    },
    onRetry: (path) => retries.push(path),
  });
  if (!count) assert.equal(tree, null);
  const tiles = nodes(tree).filter((node) => node.type.name === 'PhotoTile');
  assert.equal(tiles.length, Math.min(4, count));
  if (count === 1) {
    assert.equal(tiles[0].props.style[0].maxHeight, 420);
    assert.equal(tiles[0].props.style[0].width, '100%');
  }
  if (count === 2 || count >= 4) {
    const rows = count === 2 ? [tree] : tree.props.children;
    assert.equal(rows.length, count === 2 ? 1 : 2);
    assert.equal(tree.props.style.gap, 4);
    for (const row of rows) {
      assert.equal(row.props.style.flexDirection, 'row');
      assert.equal(row.props.style.gap, 4);
      assert.equal(row.props.children.length, 2);
      for (const tile of row.props.children) {
        assert.equal(tile.props.style.flex, 1);
        assert.equal(tile.props.style.aspectRatio, 1);
        assert.equal(tile.props.style.maxHeight, undefined);
      }
    }
  }
  if (count === 3) {
    assert.equal(tree.props.children.length, 2);
    assert.equal(tree.props.children[0].props.style.flex, 2);
    assert.equal(tree.props.children[1].props.style.flex, 1);
  }
  if (count) {
    const tile = tiles.at(-1);
    assert.equal(tile.props.remaining, Math.max(0, count - 4));
    const first = tiles[0].type(tiles[0].props);
    assert.equal(first.props.style[0].borderRadius, 12);
    const photo = nodes(first).find((node) => node.type === 'Image');
    assert.equal(photo.props.contentFit, 'cover');
    const rendered = tile.type(tile.props);
    const [open, retry] = nodes(rendered).filter(
      (node) => node.type === 'Pressable',
    );
    const stopPropagation = () => {};
    open.props.onPress({ stopPropagation });
    assert.equal(opened, Math.min(4, count) - 1);
    if (count > 1) {
      retry.props.onPress({ stopPropagation });
      assert.equal(retries.at(-1), `path-${opened}`);
    }
  }
}

console.log(
  'PASS: S08 source scope, filter composition, keyset pagination, legacy Video guard, media grids, overflow, retry and passive read boundaries.',
);

const batches = [];
let pathQueries;
const storage = load('src/features/media/storage-signed-url.ts', {
  react: { useCallback: (fn) => fn, useMemo: (fn) => fn() },
  '@tanstack/react-query': {
    useQueryClient: () => ({}),
    queryOptions: (options) => options,
    useQueries: ({ queries }) => {
      pathQueries = queries;
      return queries.map(() => ({ isPending: true }));
    },
  },
  '@/lib/supabase/client': {
    requireSupabase: () => ({
      storage: {
        from: (bucket) => ({
          async createSignedUrls(paths, ttl) {
            assert.equal(bucket, 'post-media');
            assert.equal(ttl, 3600);
            batches.push([...paths]);
            return {
              data: [...paths].reverse().map((path) => ({
                path,
                signedUrl: path === 'denied' ? null : 'signed:' + path,
                error: path === 'denied' ? 'denied' : null,
              })),
              error: null,
            };
          },
        }),
      },
    }),
  },
});
storage.useStorageSignedUrls('post-media', ['b', 'denied', 'a', 'b'], {
  batch: true,
});
assert.equal(pathQueries.length, 3);
const signed = await Promise.allSettled(
  pathQueries.map((query) => query.queryFn()),
);
assert.deepEqual(batches, [['a', 'b', 'denied']]);
assert.equal(signed[0].value, 'signed:a');
assert.equal(signed[1].value, 'signed:b');
assert.equal(signed[2].status, 'rejected');
assert.deepEqual(normalize(pathQueries[0].queryKey), [
  'storage-signed-url',
  'post-media',
  'a',
]);

const { PostVideoThumbnail } = load(
  'src/features/posts/components/post-video-thumbnail.tsx',
  {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'expo-image': { Image: 'Image' },
    '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Ionicons' },
    react: { useState: () => [null, () => {}] },
    'react-native': {
      View: 'View',
      Pressable: 'Pressable',
      StyleSheet: { create: (styles) => styles },
    },
    'react-i18next': { useTranslation: () => ({ t: (key) => key }) },
    '@/components/app-text': { AppText: 'AppText' },
    '@/theme/home-and-tabs': { homeColors: {} },
    '@/theme': { lightColors: {}, radius: {}, spacing: {} },
  },
);
let plays = 0;
for (const duration of [undefined, null, 0, NaN, 12400]) {
  const video = PostVideoThumbnail({
    library: true,
    journalStyle: true,
    thumbnailUrl: 'signed:video',
    video: { id: 'movie', width: 1920, height: 1080, duration_ms: duration },
    onPress: () => plays++,
  });
  const style = Object.assign({}, ...video.props.style({ pressed: false }));
  assert.equal(style.aspectRatio, 0.75);
  assert.equal(style.maxHeight, undefined);
  const rendered = nodes(video);
  assert.equal(
    rendered.find((node) => node.type === 'Image').props.contentFit,
    'cover',
  );
  const durationText = rendered.find((node) => node.type === 'AppText');
  assert.equal(durationText?.props.children, duration ? '0:12' : undefined);
  assert.equal(plays, 0);
  if (duration) video.props.onPress({ stopPropagation() {} });
}
assert.equal(plays, 1);
console.log(
  'PASS: Album and video rows, order and deduplication, source entry, empty modes, batch signing, partial failure and explicit playback.',
);

// Render the actual FlatList empty branch without launching a native runtime.
const emptyRoutes = [];
const emptyQueries = { data: { pages: [{ posts: [] }] } };
const membership = { isSuccess: true, data: [] };
const input = [];
let hookIndex = 0;
let selectedRange;
let likeSource;
const journalScreen = load('src/features/journal/journal-screen.tsx', {
  '@/features/posts/interactions/post-like-action': {
    PostLikeAction: 'PostLikeAction',
  },
  '@/features/posts/interactions/use-journal-likes': {
    useJournalLikes: (_user, _pet, _role, source) => {
      likeSource = source;
      return { session: { marker: ['test'] } };
    },
  },
  'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
  react: {
    useState(initial) {
      const index = hookIndex++;
      if (!(index in input)) input[index] = initial;
      return [
        input[index],
        (value) => {
          input[index] = value;
        },
      ];
    },
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useRef: (value) => ({ current: value }),
    useEffect: () => {},
  },
  'react-native': {
    StyleSheet: { create: (styles) => styles },
    View: 'View',
    FlatList: 'FlatList',
    Pressable: 'Pressable',
    ActivityIndicator: 'ActivityIndicator',
  },
  'expo-router/js-tabs': { useBottomTabBarHeight: () => 92 },
  'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
  'react-i18next': {
    useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
  },
  'expo-router': {
    useRouter: () => ({ push: (route) => emptyRoutes.push(route) }),
  },
  'expo-image': {},
  '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Ionicons' },
  '@/components/content-container': { contentStyles: {} },
  '@/components/app-text': { AppText: 'AppText' },
  '@/components/loading-view': {},
  '@/components/avatar-initial': {},
  '@/features/auth/auth-context': { useAuth: () => ({ user: { id: 'me' } }) },
  '@/features/family/family-queries': {
    usePetPostAuthors: () => ({ data: [] }),
    usePetMembers: () => membership,
  },
  '@/features/family/historical-actor': {
    resolveHistoricalActorDisplayName: () => 'Family',
  },
  '@/features/pets/pet-dates': {},
  '@/features/pets/use-current-pet': {
    useCurrentPet: () => ({ currentPetId: 'pet', currentPet: { id: 'pet' } }),
  },
  '@/features/posts/post-media': {},
  '@/features/posts/components/post-media-preview': {},
  '@/features/posts/components/post-photo-viewer': {},
  '@/features/posts/components/post-video-thumbnail': {},
  '@/features/posts/post-read-queries': {
    useFeedReaderCounts: (session) => ({
      counts: new Map(
        session ? emptyQueries.data.pages[0].posts.map((p) => [p.id, 3]) : [],
      ),
    }),
    useMarkPostRead: () => () => assert.fail('Passive read'),
  },
  '@/features/posts/post-read-state': {
    isPostReadAccessError: (error) => error?.code === '42501',
  },
  '@/features/posts/post-queries': {
    usePosts: () => emptyQueries,
    usePostVideoThumbnailUrls: () => ({}),
  },
  '@/features/media/storage-signed-url': {
    useStorageSignedUrls: () => ({}),
    createStorageImageSource: () => null,
  },
  '@/features/profile/profile-avatar': {},
  '@/theme/home-and-tabs': load('src/theme/home-and-tabs.ts'),
  '@/lib/manual-refresh': {},
  './components/journal-date-filter-modal': {},
  './journal-browsing': browsing,
  './journal-browsing-state': {
    useJournalFilterStore: (select) =>
      select({
        filters: {
          [browsing.createJournalContextKey('me', 'pet')]: selectedRange,
        },
        setFilter: (_, range) => {
          selectedRange = range;
        },
      }),
  },
  './journal-feed': feed,
  './manual-refresh': load('src/features/journal/manual-refresh.ts'),
}).default;
function emptyList() {
  hookIndex = 0;
  return nodes(journalScreen()).find((node) => node.type === 'FlatList').props;
}
assert.equal(emptyList().contentContainerStyle[1].paddingBottom, 116);
const emptyBranch = () => emptyList().ListEmptyComponent;
for (const [index, mode] of feed.journalMediaTypes.entries()) {
  nodes(emptyList().ListHeaderComponent)
    .filter((node) => node.props.accessibilityRole === 'tab')
    [index].props.onPress();
  const feedItem = {
    ...nine,
    pet_id: 'pet',
    post_videos: videos[0].post_videos,
  };
  emptyQueries.data.pages[0].posts = [feedItem];
  const list = emptyList();
  const entry = nodes(list.renderItem({ item: list.data[0] })).find(
    (n) => n.type.name === 'JournalEntry',
  );
  assert.equal(
    entry.props.interactions?.type,
    mode === 'all' ? 'PostLikeAction' : undefined,
  );
  if (mode === 'all')
    assert.equal(entry.props.interactions.props.readerCount, 3);
  if (mode === 'all') assert.equal(likeSource[0].id, feedItem.id);
  else assert.equal(likeSource, null);
  emptyQueries.data.pages[0].posts = [];
  for (const role of ['owner', 'member', 'viewer']) {
    membership.data = [
      { userId: 'other', role: 'owner' },
      { userId: 'me', role },
    ];
    const empty = emptyBranch();
    assert.equal(empty.props.media, mode);
    assert.equal(
      empty.props.title,
      ['journal.noEntries', 'journal.noPhotos', 'journal.noVideos'][index],
    );
    assert.equal(empty.props.body, 'journal.emptyBody.' + mode);
    const content = nodes(empty.type(empty.props));
    const icon = content.find((node) => node.type === 'Ionicons');
    assert.equal(
      icon.props.name,
      ['book-outline', 'images-outline', 'videocam-outline'][index],
    );
    assert.equal(icon.props.size, 28);
    const action = content.find((node) => node.type === 'Pressable');
    if (role === 'viewer') assert.equal(action, undefined);
    else {
      assert.equal(action.props.style({ pressed: false })[0].minHeight, 44);
      action.props.onPress();
      assert.equal(emptyRoutes.pop(), '/posts/new');
    }
  }
  membership.data = [{ userId: 'me', role: 'member' }];
  selectedRange = dateRange;
  const noMatch = emptyBranch();
  assert.equal(noMatch.props.action, 'journal.clearFilters');
  assert.equal(noMatch.props.media, mode);
  noMatch.props.onPress();
  assert.equal(selectedRange, undefined);
  assert.equal(emptyBranch().props.media, mode);
  assert.equal(emptyBranch().props.action, 'posts.empty.action');
}
emptyQueries.isError = true;
assert.equal(emptyBranch().props.title, 'posts.errors.load');
emptyQueries.isFetchNextPageError = true;
let pageRetries = 0;
emptyQueries.fetchNextPage = () => pageRetries++;
assert.equal(emptyBranch(), null);
emptyList().ListFooterComponent.props.onPress();
assert.equal(pageRetries, 1);
emptyQueries.isFetchNextPageError = false;
assert.equal(emptyBranch().props.action, 'common.retry');
emptyQueries.isError = false;
emptyQueries.isFetching = true;
assert.equal(emptyBranch().type, 'ActivityIndicator');
emptyQueries.isFetching = false;
emptyQueries.error = { code: '42501' };
assert.equal(emptyBranch().props.title, 'journal.accessUnavailable');
assert.equal(emptyBranch().props.action, 'common.retry');
membership.data = [];
emptyQueries.error = undefined;
assert.equal(emptyBranch().props.action, 'common.retry');
console.log(
  'PASS: Three journal empty states, owner/member creation, viewer restrictions, filtered reset, loading, failure and missing membership.',
);

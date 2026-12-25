import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

import { getUserAvatarInitial } from '../src/components/avatar-initial.ts';
import * as paging from '../src/features/posts/photo-viewer-state.ts';
const { clampPhotoViewerIndex } = paging;

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

const [detail, actions, avatar, viewer, enText, zhText] = await Promise.all([
  read('src/features/posts/post-detail-screen.tsx'),
  read('src/features/posts/components/post-actions-modal.tsx'),
  read('src/components/avatar.tsx'),
  read('src/features/posts/components/post-photo-viewer.tsx'),
  read('src/i18n/locales/en.json'),
  read('src/i18n/locales/zh-HK.json'),
]);

const carousel = await read(
  'src/features/posts/components/detail-photo-carousel.tsx',
);
assert.ok(!detail.includes('photoGrid'));
assert.ok(detail.includes('onOpen={openPhoto}'));
assert.ok(detail.includes('media={post.post_media}'));
assert.ok(!carousel.includes('markPostRead'));
assert.ok(!carousel.includes('usePostReaders'));
assert.equal((detail.match(/void markPostRead\(post\)/g) ?? []).length, 2);
assert.ok(detail.includes('initialIndex={viewerIndex}'));
assert.equal(clampPhotoViewerIndex(0, 1), 0);
for (let index = 0; index < 4; index += 1) {
  assert.equal(clampPhotoViewerIndex(index, 4), index);
}
for (const behavior of [
  'horizontal',
  'pagingEnabled',
  'Gesture.Pinch()',
  '.numberOfTaps(2)',
  "t('posts.photos.saveAccessibility')",
  "t('posts.photos.viewerPosition'",
]) {
  assert.ok(viewer.includes(behavior), behavior);
}
assert.ok(viewer.includes('{controlsVisible && media.length > 1 ? ('));

assert.ok(detail.includes('<Avatar'));
assert.ok(detail.includes('authorMember?.avatarUrl'));
assert.ok(detail.includes('usePetMembers(post?.pet_id ?? null)'));
assert.ok(detail.includes('size={36}'));
assert.ok(detail.includes('numberOfLines={1}'));
assert.ok(detail.includes('accessibilityRole="image"'));
assert.ok(detail.includes('accessible'));
assert.equal(detail.includes('email'), false);
assert.ok(avatar.includes('source && sourceKey !== failedSourceKey'));
assert.ok(avatar.includes('setFailedSourceKey(sourceKey)'));
assert.ok(avatar.includes('getUserAvatarInitial(name)'));
assert.equal(getUserAvatarInitial('Long Display Name For Truncation'), 'L');
assert.equal(getUserAvatarInitial(''), '?');

assert.ok(detail.includes('canEdit={isAuthor}'));
assert.ok(detail.includes('canDelete={canDelete}'));
assert.ok(detail.includes('Boolean(isAuthor || isOwner)'));
assert.ok(actions.includes('accessibilityViewIsModal'));
assert.ok(actions.includes("useContentLayout('modal')"));
assert.ok(actions.includes('...contentStyles.modal'));
assert.ok(actions.includes("justifyContent: 'flex-end'"));
assert.ok(actions.includes("justifyContent: 'center'"));
assert.ok(actions.includes('minHeight: 56'));
assert.ok(actions.includes('destructive'));
assert.ok(actions.includes('lightColors.error'));
assert.ok(actions.includes("t('common.cancel')"));

assert.ok(detail.includes('style={styles.body}'));
assert.match(detail, /body: \{\s*width: '100%'/);
assert.match(
  detail,
  /maxWidth: Platform.OS === 'ios' && !Platform.isPad \? '100%' : 640/,
);
assert.ok(!detail.includes('posts.detailTitle'));
assert.ok(!detail.includes('styles.entry'));
assert.equal(detail.includes('<Card'), false);

// The author timestamp remains informational. Only the bottom reader control opens the list.
assert.equal(detail.includes('readersFooter'), false);
assert.equal(detail.includes('readersRow'), false);
assert.ok(detail.includes('borderTopWidth: StyleSheet.hairlineWidth'));
assert.equal(detail.includes('name="chevron-forward"'), false);
assert.equal(detail.includes('posts.readers.empty'), false);
assert.match(detail, /authorMetadata: \{[^}]*flexWrap: 'wrap'/);
assert.match(
  detail,
  /authorDate: \{\s*minWidth: 0,\s*flexShrink: 1,\s*color: homeColors.secondaryText/,
);
assert.match(detail, /readersAction: \{[^}]*minHeight: 44/);
assert.ok(detail.includes('hitSlop={spacing.sm}'));
assert.ok(detail.includes("accessibilityHint={t('posts.readers.openHint')}"));
assert.ok(detail.includes('onActions={canDelete ? showActions : undefined}'));
assert.ok(detail.includes('fallbackColors={journalAvatarColors}'));
assert.ok(detail.includes('name={tagIcons[post.tag]}'));
assert.ok(detail.includes('onPress={openVideo}'));
assert.ok(detail.includes('onBack={leaveDetail}'));
// Exercise the real JSX and callbacks with local hook state and no network.
const jsx = (type, props, key) => ({ type, props, key });
let state, cursor;
function render(component, props = {}, values = []) {
  state = values;
  cursor = 0;
  return component(props);
}
function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  if (!tree?.props) return [];
  return [tree, ...nodes(tree.props.children)];
}
function find(tree, name) {
  return nodes(tree).find((n) => (n.type?.name ?? n.type) === name);
}
const t = (key, options) =>
  key === 'posts.readers.count' ? options.count + ' 人已查看' : key;
let reduceMotion = false;
const common = {
  'react-native-safe-area-context': {
    useSafeAreaInsets: () => ({ top: 60, bottom: 40 }),
  },
  'react-native-reanimated': {
    __esModule: true,
    default: { View: 'AnimatedView' },
    useReducedMotion: () => reduceMotion,
  },
  '@/components/avatar': { Avatar: 'Avatar' },
  '@/components/icon-button': { IconButton: 'IconButton' },
  'react/jsx-runtime': { jsx, jsxs: jsx },
  react: {
    useState(initial) {
      const slot = cursor++,
        values = state;
      if (!(slot in values)) values[slot] = initial;
      return [
        values[slot],
        (value) => {
          values[slot] = value;
        },
      ];
    },
    useCallback: (fn) => fn,
    useRef: (current) => ({ current }),
  },
  'react-native': {
    Platform: { OS: 'ios', isPad: false },
    useWindowDimensions: () => ({ height: 900 }),
    StyleSheet: { create: (styles) => styles, hairlineWidth: 0.5 },
    View: 'View',
    Pressable: 'Pressable',
    ScrollView: 'ScrollView',
    FlatList: 'FlatList',
    ActivityIndicator: 'ActivityIndicator',
  },
  'react-i18next': {
    useTranslation: () => ({ t, i18n: { language: 'zh-HK' } }),
  },
  '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Ionicons' },
  'expo-image': { Image: 'Image' },
  '@/components/app-text': { AppText: 'AppText' },
  '@/features/media/storage-signed-url': {
    createStorageImageSource: (bucket, path, uri) => ({
      uri,
      cacheKey: bucket + ':' + path,
    }),
  },
  '@/theme': { spacing: { sm: 8 } },
};
function load(source, modules = {}) {
  const output = ts.transpileModule(source, {
    fileName: 'test.tsx',
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', output)(
    exports,
    (key) => modules[key] ?? common[key] ?? {},
  );
  return exports;
}
common['@/theme/home-and-tabs'] = load(
  await read('src/theme/home-and-tabs.ts'),
);
const { DetailPhotoCarousel } = load(carousel, {
  '../photo-viewer-state': paging,
  '../post-media': { postMediaBucket: 'photos' },
});
const post = {
  id: 'entry',
  pet_id: 'pet',
  author_id: 'me',
  created_at: '2026-09-29T15:43:00Z',
  event_date: '2026-09-29',
  content: 'Long text '.repeat(500),
  location_name: 'Park',
  post_media: [],
};
let denied = false,
  marked = 0,
  refreshed = 0,
  readers = { isSuccess: true, data: [] };
const paths = [],
  routes = [];
let deniedCode = '42501';
let likeSession;
const screen = load(detail, {
  './post-read-state': load(
    await read('src/features/posts/post-read-state.ts'),
  ),
  'expo-router': {
    useLocalSearchParams: () => ({ id: post.id }),
    useRouter: () => ({ push: (route) => routes.push(route) }),
  },
  '@/components/screen': { Screen: 'Screen' },
  '@/features/auth/auth-context': { useAuth: () => ({ user: { id: 'me' } }) },
  '@/features/family/family-queries': {
    usePetMembers: () => ({
      isError: denied,
      error: denied ? { code: deniedCode } : null,
    }),
    usePetPostAuthors: () => ({ isError: false }),
  },
  '@/features/family/historical-actor': {
    resolveHistoricalActorDisplayName: () => 'Author',
  },
  '@/features/pets/pet-dates': { formatDateOnly: (date) => date },
  './components/detail-photo-carousel': { DetailPhotoCarousel },
  './components/post-readers-modal': { PostReadersModal: 'Readers' },
  './interactions/post-comments-sheet': {
    usePostComments: (session) =>
      session
        ? { thread: jsx('Thread', {}), composer: jsx('Composer', {}) }
        : {},
  },
  './interactions/post-like-action': { PostLikeAction: 'PostLikeAction' },
  './interactions/use-journal-likes': {
    useJournalLikes: () => ({ session: likeSession }),
  },
  './components/post-video-thumbnail': { PostVideoThumbnail: 'Video' },
  './components/post-photo-viewer': { PostPhotoViewer: 'Viewer' },
  './post-queries': {
    usePost: () => ({ data: post, isSuccess: true }),
    useDeletePost: () => ({}),
    usePostVideoThumbnailUrls: () => ({ data: { thumb: 'signed-thumb' } }),
    usePostMediaUrls: (keys) => ({
      data: Object.fromEntries(keys.map((k) => [k, 'signed-' + k])),
      refetchPath: async (path) => paths.push(path),
    }),
  },
  './post-read-queries': {
    usePostReadReceipt: (_, enabled) => enabled,
    useMarkPostRead: () => () => {
      marked++;
    },
    usePostReaders: (_, enabled) => {
      assert.equal(enabled, !denied);
      return {
        ...readers,
        refetch: () => {
          refreshed++;
        },
      };
    },
  },
}).default;
for (const count of [0, 1, 3]) {
  refreshed = 0;
  readers = { isSuccess: true, data: Array(count) };
  const values = [];
  const tree = render(screen, {}, values);
  assert(!find(tree, 'DetailPhotoCarousel') && !find(tree, 'Video'));
  const body = nodes(tree).find((n) => n.props.children === post.content);
  assert.equal(body.props.numberOfLines, undefined);
  const date = nodes(tree).find(
    (n) => n.props.children?.[0] === post.event_date,
  );
  assert.deepEqual(date.props.children, [
    post.event_date,
    ' · ',
    new Intl.DateTimeFormat('zh-HK', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(post.created_at)),
  ]);
  assert.equal(date.props.onPress, undefined);
  assert.equal(tree.props.modal, true);
  assert.equal(tree.props.style.backgroundColor, '#FFFFFF');
  assert.equal(tree.props.contentContainerStyle.paddingHorizontal, 0);
  assert.equal(tree.props.contentContainerStyle.maxWidth, '100%');
  const nav = find(tree, 'DetailHeader');
  const header = render(nav.type, nav.props);
  assert.equal(header.props.style.minHeight, 56);
  assert.equal(find(header, 'Avatar').props.size, 36);
  assert.equal(find(header, 'AppText').props.children, 'Author');
  assert.deepEqual(
    nodes(header)
      .filter((n) => n.type === 'IconButton')
      .map((n) => n.props.icon),
    ['chevron-back', 'ellipsis-horizontal'],
  );
  const scroll = find(tree, 'ScrollView');
  assert(!find(scroll, 'DetailHeader'));
  assert(!find(scroll, 'DetailInteractions'));
  assert.equal(scroll.props.style.flex, 1);
  assert.equal(body.props.style.fontSize, 16);
  assert(nodes(scroll).indexOf(body) < nodes(scroll).indexOf(date));
  const metadata = nodes(tree).find(
    (n) => Array.isArray(n.props.children) && n.props.children.includes(date),
  );
  assert.equal(metadata.props.onPress, undefined);
  assert(!find(metadata, 'Pressable'));
  const footer = find(tree, 'DetailInteractions');
  assert.equal(Boolean(footer), count > 0);
  assert(!find(tree, 'Readers'));
  if (!count) continue;
  const location = nodes(tree).find(
    (n) => n.props.children === post.location_name,
  );
  assert(nodes(tree).indexOf(footer) > nodes(tree).indexOf(location));
  const controls = render(footer.type, footer.props);
  assert.equal(controls.props.style.justifyContent, 'flex-end');
  const buttons = nodes(controls).filter((n) => n.type === 'Pressable');
  assert.equal(buttons.length, 1);
  const button = buttons[0].props;
  assert.equal(button.accessibilityRole, 'button');
  assert.equal(button.accessibilityLabel, count + ' 人已查看');
  assert.equal(button.hitSlop, 8);
  assert.equal(button.style.minHeight, 44);
  assert.equal(find(controls, 'Ionicons').props.name, 'eye-outline');
  button.onPress();
  assert.equal(refreshed, 1);
  assert.equal(
    find(render(screen, {}, values), 'Readers').props.readers.length,
    count,
  );
  readers = { isSuccess: false, isError: true, data: Array(count) };
  const error = render(screen, {}, values);
  assert(!find(error, 'DetailInteractions'));
  const modal = find(error, 'Readers').props;
  assert.equal(modal.error, true);
  assert.deepEqual(modal.readers, []);
  modal.onRetry();
  assert.equal(refreshed, 2);
}
readers = { isSuccess: false, isFetching: true };
assert(!find(render(screen), 'DetailInteractions'));
likeSession = { marker: ['test'] };
for (const result of [
  { isSuccess: true, data: [] },
  { isError: true },
  { isFetching: true },
]) {
  readers = result;
  const tree = render(screen);
  const footer = find(tree, 'DetailInteractions');
  const controls = render(footer.type, footer.props);
  assert.equal(find(controls, 'PostLikeAction').props.post.id, post.id);
  assert.equal(find(controls, 'PostLikeAction').props.inline, true);
  assert(find(controls, 'Composer'));
  assert(find(find(tree, 'ScrollView'), 'Thread'));
  assert(!find(controls, 'Pressable'));
  assert(!find(controls, 'Ionicons'));
}
readers = { isSuccess: true, data: [{}] };
const sharedFooter = find(render(screen), 'DetailInteractions');
const sharedControls = render(sharedFooter.type, sharedFooter.props);
assert(find(sharedControls, 'PostLikeAction'));
assert.equal(
  find(sharedControls, 'Pressable').props.accessibilityLabel,
  '1 人已查看',
);
assert.equal(marked, 0);
likeSession = undefined;
readers = { isSuccess: false, isFetching: true };
post.post_videos = { thumbnail_path: 'thumb' };
const videoTree = render(screen);
assert(!find(videoTree, 'DetailPhotoCarousel'));
const video = find(videoTree, 'Video').props;
assert.equal(video.thumbnailUrl, 'signed-thumb');
assert.equal(video.detailMaxHeight, 520);
assert.equal(typeof video.onRetry, 'function');
video.onPress();
assert.deepEqual(routes, ['/posts/entry/video']);
assert.equal(marked, 1);
delete post.post_videos;
const layout = (width) => ({ nativeEvent: { layout: { width } } });
for (let total = 1; total <= 9; total++) {
  post.post_media = Array.from({ length: total }, (_, i) => ({
    id: 'media-' + i,
    storage_path: 'path-' + i,
    width: [80, 160, 20, 100, 500, 0][i % 6],
    height: 100,
  }));
  const detailState = [],
    pageState = [];
  const tree = render(screen, {}, detailState);
  const props = find(tree, 'DetailPhotoCarousel').props;
  const draw = () => render(DetailPhotoCarousel, props, pageState);
  const frame = nodes(draw()).find((n) => n.props.onLayout).props;
  assert.equal(frame.style[0].width, '100%');
  assert.equal(frame.style[0].borderRadius, undefined);
  assert.equal(frame.style[1].aspectRatio, 0.8);
  const dimensions = () => find(draw(), 'AnimatedView').props.style[1];
  frame.onLayout(layout(320));
  assert.equal(dimensions().height, 400);
  assert.equal(dimensions().transitionProperty, 'height');
  assert.equal(dimensions().transitionDuration, 220);
  const list = find(draw(), 'FlatList').props;
  assert(list.horizontal && list.pagingEnabled);
  assert.equal(list.scrollEnabled, total > 1);
  assert.equal(list.data, post.post_media);
  for (const [index, item] of list.data.entries()) {
    const before = marked;
    const offset = list.getItemLayout(null, index).offset;
    assert.equal(offset, 320 * index);
    const prior = dimensions().height;
    const event = (x) => ({ nativeEvent: { contentOffset: { x } } });
    if (index > 0) {
      for (const delta of [190, 140, 170, 80]) {
        list.onScroll(event(offset - delta));
        assert.equal(
          dimensions().height,
          prior,
          'dragging across midpoint must not resize',
        );
      }
    }
    list.onScroll(event(offset));
    assert.equal(dimensions().height, prior);
    list.onScrollEndDrag(event(offset - 40));
    assert.equal(dimensions().height, prior);
    if (index % 2) list.onMomentumScrollEnd(event(offset));
    else list.onScrollEndDrag(event(offset));
    assert.equal(
      dimensions().height,
      [400, 200, 520, 320, 112, 320][index % 6],
    );
    const current = draw();
    const dots = nodes(current).filter(
      (n) => n.props.style?.[0]?.backgroundColor === '#D8D8D8',
    );
    assert.equal(dots.length, total > 1 ? total : 0);
    const counter = find(current, 'AppText');
    if (total > 1) {
      assert.equal(counter.props.children.join(''), index + 1 + '/' + total);
      assert.deepEqual(
        dots.map((dot) => dot.props.style[1]?.backgroundColor),
        list.data.map((_, i) => (i === index ? '#222222' : undefined)),
      );
    } else assert.equal(counter, undefined);
    const page = list.renderItem({ item, index });
    const photoState = [];
    const photo = () => render(page.type, page.props, photoState);
    const image = find(photo(), 'Image').props;
    assert.equal(image.source.uri, 'signed-' + item.storage_path);
    assert.equal(
      image.contentFit,
      [0, 1, 3].includes(index % 6) ? 'cover' : 'contain',
    );
    assert(find(photo(), 'ActivityIndicator'));
    image.onLoad();
    assert(!find(photo(), 'ActivityIndicator'));
    if (total === 1) {
      image.onError();
      assert.deepEqual(paths, [item.storage_path]);
      const retry = nodes(photo()).find(
        (n) => n.props.accessibilityLabel === 'common.retry',
      );
      await retry.props.onPress();
      assert.deepEqual(paths, [item.storage_path, item.storage_path]);
      assert(find(photo(), 'Image'));
      const missing = render(page.type, {
        ...page.props,
        uri: undefined,
        loading: false,
      });
      assert(!find(missing, 'Image'));
      assert(
        nodes(missing).some(
          (n) => n.props.accessibilityLabel === 'common.retry',
        ),
      );
    }
    assert.equal(marked, before);
    find(photo(), 'Pressable').props.onPress();
    assert.equal(marked, before + 1);
    const full = find(render(screen, {}, detailState), 'Viewer').props;
    assert.equal(full.initialIndex, index);
    assert.equal(full.media, post.post_media);
    full.onClose();
  }
  reduceMotion = true;
  frame.onLayout(layout(640));
  assert.equal(dimensions().transitionDuration, 0);
  assert.equal(
    dimensions().height,
    [800, 400, 520, 640, 128, 520][(total - 1) % 6],
  );
  reduceMotion = false;
  assert.equal(find(draw(), 'FlatList').props.initialScrollIndex, total - 1);
}
// Exercise the measured page and the image itself. A full-width parent alone
// cannot guarantee that contain fills the width of a height-limited viewport.
for (const width of [320, 375, 402, 440]) {
  for (const [w, h] of [
    [16, 9],
    [4, 3],
    [1, 1],
    [4, 5],
    [3, 4],
    [2, 3],
    [9, 16],
    [1, 4],
    [5, 1],
  ]) {
    const item = { id: 'photo', storage_path: 'photo', width: w, height: h };
    const props = {
      media: [item],
      urls: { photo: 'signed' },
      maxHeight: 505.7,
    };
    const values = [];
    const draw = () => render(DetailPhotoCarousel, props, values);
    find(draw(), 'AnimatedView').props.onLayout(layout(width));
    const frameHeight = find(draw(), 'AnimatedView').props.style[1].height;
    const page = find(draw(), 'FlatList').props.renderItem({ item, index: 0 });
    const tree = render(page.type, page.props);
    assert.equal(tree.props.style.width, width);
    const image = find(tree, 'Image').props;
    if ((w === 1 && h === 4) || w === 5) {
      assert.equal(image.contentFit, 'contain');
      assert.equal(frameHeight, w === 5 ? 112 : props.maxHeight);
      continue;
    }
    assert.equal(image.contentFit, 'cover');
    assert.equal(image.style.width, width);
    assert.equal(image.style.height, frameHeight);
    const natural = (width * h) / w;
    assert(frameHeight >= natural * 0.9 - 1e-6);
    assert(frameHeight <= natural + 1e-6);
    if (w / h >= 2 / 3) assert(Math.abs(frameHeight - natural) < 1e-6);
  }
}
common['react-native'].Platform.isPad = true;
const tabletState = [];
const tablet = () =>
  render(
    DetailPhotoCarousel,
    {
      media: [{ id: 'tablet', width: 3, height: 4 }],
      urls: {},
      maxHeight: 520,
    },
    tabletState,
  );
find(tablet(), 'AnimatedView').props.onLayout(layout(640));
assert.equal(find(tablet(), 'AnimatedView').props.style[1].height, 520);
common['react-native'].Platform.isPad = false;
assert.ok(viewer.includes('contentFit="contain"'));
denied = true;
const restricted = render(screen);
assert(
  !find(restricted, 'DetailPhotoCarousel') &&
    !find(restricted, 'DetailInteractions') &&
    !find(restricted, 'Viewer'),
);
assert(
  nodes(restricted).some((n) => n.props.children === 'posts.errors.notFound'),
);
deniedCode = 'NETWORK';
assert(
  nodes(render(screen)).some((n) => n.props.children === 'posts.errors.load'),
);
const en = JSON.parse(enText);
const zh = JSON.parse(zhText);
assert.equal(en.posts.detailTitle, 'Journal entry');
assert.equal(zh.posts.detailTitle, '日記詳情');
assert.equal(en.posts.actions.title, 'Journal actions');
assert.equal(en.posts.actions.edit, 'Edit Journal');
assert.equal(en.posts.delete.action, 'Delete Journal');
assert.equal(zh.posts.actions.title, '日記操作');
assert.equal(zh.posts.actions.edit, '編輯日記');
assert.equal(zh.posts.delete.action, '刪除日記');
assert.ok(en.posts.photos.openFullscreenPosition.includes('{{total}}'));
assert.ok(zh.posts.photos.openFullscreenPosition.includes('{{total}}'));

console.log(
  'PASS: S22 photo paging, viewer handoff, recovery, permissions, video, text and reader actions.',
);

// Exercise the actual JSX event handlers without a native runtime.
let summary = { comment_count: 0, liked_by_me: false, like_count: 0 };
const targets = [];
const likeProps = {
  session: {
    role: 'member',
    isActive: () => true,
    summaryKey: (id) => [id],
    peopleKey: (id) => ['people', id],
    setLike: (_post, target) => {
      targets.push(target);
      summary = {
        comment_count: 4,
        liked_by_me: target,
        like_count: Number(target),
      };
    },
  },
  post,
};
const hooks = {
  ...common.react,
  useSyncExternalStore: (_, read) => read(),
  useEffect: () => {},
};
const queries = {
  useQuery: () => {},
  useQueryClient: () => ({
    getQueryCache: () => ({}),
    getQueryData: () => summary,
  }),
};
const { PostLikeAction } = load(
  await read('src/features/posts/interactions/post-like-action.tsx'),
  {
    react: hooks,
    '@tanstack/react-query': queries,
    '@/theme': { lightColors: { primary: '#C9604F' } },
    './post-comments-sheet': { PostCommentsSheet: 'Comments' },
    './post-likers-sheet': { PostLikersSheet: 'Likers' },
    './interaction-rpc': { classifyInteractionError: () => 'network' },
  },
);
const controlsFor = (values = []) => render(PostLikeAction, likeProps, values);
const likeButtons = (tree) => nodes(tree).filter((n) => n.type === 'Pressable');
let stopped = 0;
const tap = { stopPropagation: () => stopped++ };
const likeButton = likeButtons(controlsFor())[0].props;
assert.equal(likeButton.accessibilityLabel, 'posts.likes.add');
assert.equal(likeButton.style({ pressed: false })[0].minHeight, 44);
likeButton.onPress(tap);
likeButton.onPress(tap);
likeButton.onPress(tap);
assert.deepEqual(targets, [true, false, true]);
assert.equal(find(controlsFor(), 'Ionicons').props.name, 'heart');
const sheetState = [];
const activeButtons = likeButtons(controlsFor(sheetState));
assert.equal(activeButtons[0].props.accessibilityLabel, 'posts.likes.undo');
assert.equal(activeButtons.length, 3);
assert.equal(activeButtons[2].props.accessibilityLabel, 'posts.comments.count');
assert(nodes(activeButtons[2]).some((n) => n.props.children === 4));
assert(!find(controlsFor(sheetState), 'Likers'));
activeButtons[1].props.onPress(tap);
assert.equal(stopped, 4);
assert(find(controlsFor(sheetState), 'Likers'));
assert.equal(targets.length, 3);
likeProps.session.role = 'viewer';
likeButtons(controlsFor())[0].props.onPress(tap);
assert.equal(targets.at(-1), false);
const viewerState = [];
const viewerActions = likeButtons(controlsFor(viewerState));
assert.deepEqual(
  viewerActions.map((b) => b.props.accessibilityLabel),
  ['posts.comments.count'],
);
viewerActions[0].props.onPress(tap);
assert(find(controlsFor(viewerState), 'Comments'));
summary = { comment_count: 4, liked_by_me: false, like_count: 2 };
assert.equal(likeButtons(controlsFor()).length, 2);
assert.equal(
  likeButtons(controlsFor())[0].props.accessibilityHint,
  'posts.likes.openHint',
);
likeProps.session.role = 'owner';
let failures = [];
likeProps.session.setLike = async () => {
  throw Error('offline');
};
likeButtons(controlsFor(failures))[0].props.onPress(tap);
await Promise.resolve();
assert(
  nodes(controlsFor(failures)).some(
    (n) => n.props.children === 'posts.likes.network',
  ),
);
const feedState = [];
const feedControls = () =>
  render(
    PostLikeAction,
    { ...likeProps, feed: true, readerCount: 0 },
    feedState,
  );
const eye = likeButtons(feedControls()).find(
  (b) => b.props.accessibilityLabel === '0 人已查看',
);
assert.equal(find(eye, 'Ionicons').props.name, 'eye-outline');
assert(!find(feedControls(), 'FeedReaders'));
eye.props.onPress(tap);
assert(find(feedControls(), 'FeedReaders'));
assert(
  !likeButtons(render(PostLikeAction, { ...likeProps, inline: true })).some(
    (b) => b.props.accessibilityLabel === 'posts.comments.count',
  ),
);
summary = undefined;
assert.equal(controlsFor(), null);

let next = 0,
  retries = 0;
let roster = { isFetching: true };
const { PostLikersSheet } = load(
  await read('src/features/posts/interactions/post-likers-sheet.tsx'),
  {
    react: hooks,
    '@tanstack/react-query': { ...queries, useInfiniteQuery: () => roster },
    '@/components/content-container': {
      contentStyles: { modal: {} },
      useContentLayout: () => ({ height: 900, isWide: false }),
    },
    '@/theme': { lightColors: {}, spacing: {}, radius: {} },
    '@/features/profile/profile-avatar': {
      profileAvatarBucket: 'profile-avatars',
    },
  },
);
const sheet = () =>
  render(PostLikersSheet, { ...likeProps, onClose: () => {} });
assert(find(sheet(), 'ActivityIndicator'));
roster = { isError: true, refetch: () => retries++ };
likeButtons(sheet()).at(-1).props.onPress();
assert.equal(retries, 1);
roster = { data: { pages: [{ members: [] }] } };
assert(nodes(sheet()).some((n) => n.props.children === 'posts.likes.empty'));
const nameRow = {
  user_id: 'one',
  display_name: 'Family',
  avatar_path: 'one/image',
  avatarUrl: 'signed',
};
roster = {
  data: {
    pages: [{ members: [nameRow] }, { members: [nameRow, { user_id: 'two' }] }],
  },
  hasNextPage: true,
  fetchNextPage: () => next++,
};
assert.equal(nodes(sheet()).filter((n) => n.type === 'Avatar').length, 2);
assert.equal(find(sheet(), 'Avatar').props.source.uri, 'signed');
likeButtons(sheet()).at(-1).props.onPress();
assert.equal(next, 1);
roster.isFetchNextPageError = true;
roster.isError = true;
likeButtons(sheet()).at(-1).props.onPress();
assert.equal(next, 2);
assert.equal(retries, 1);
assert.deepEqual(Object.keys(en.posts.likes), Object.keys(zh.posts.likes));
console.log(
  'PASS: shared like action, rapid targets, viewer withdrawal, list controls, failure and paging.',
);

// Exercise comment sheet events against the same JSX harness with persistent refs.
let commentQuery = { isPending: true, isFetching: true };
let confirmation;
const { PostCommentsSheet, usePostComments } = load(
  await read('src/features/posts/interactions/post-comments-sheet.tsx'),
  {
    react: {
      ...hooks,
      useRef: (initial) => hooks.useState({ current: initial })[0],
    },
    'react-native': {
      ...common['react-native'],
      TextInput: 'TextInput',
      Alert: {
        alert: (_title, _message, options) => {
          confirmation = options;
        },
      },
    },
    '@tanstack/react-query': {
      ...queries,
      useInfiniteQuery: () => commentQuery,
    },
    '@/components/content-container': {
      contentStyles: { modal: {} },
      useContentLayout: () => ({ height: 800, fontScale: 1, isWide: false }),
    },
    '@/theme': { lightColors: {}, radius: {} },
    './interaction-state': { normalizeComment: (text) => text.trim() },
  },
);
const myComment = {
  id: 'abc',
  author_state: 'current',
  author_id: 'me',
  display_name: 'Me',
  body: 'Hi',
  created_at: post.created_at,
};
const actionsSent = [];
let attempts = 0;
const commentSession = {
  userId: 'me',
  role: 'member',
  isActive: () => true,
  summaryKey: () => ['summary'],
  commentsKey: () => ['comments'],
  comment: (_, action) => {
    actionsSent.push(action);
    return async () => {
      if (++attempts === 1) throw Error('network');
    };
  },
};
const commentValues = [];
const commentsTree = () =>
  render(
    PostCommentsSheet,
    { post, session: commentSession, onClose: () => {} },
    commentValues,
  );
const listProps = () => find(commentsTree(), 'FlatList').props;
const composer = () => find(commentsTree(), 'TextInput')?.props;
const sendButton = () =>
  likeButtons(commentsTree()).find(
    (n) => n.props.accessibilityLabel === 'posts.comments.send',
  ).props;
assert(find(listProps().ListFooterComponent, 'ActivityIndicator'));
assert.equal(listProps().ListEmptyComponent, null);
commentQuery = { isError: true };
assert.equal(listProps().ListEmptyComponent, null);
assert(find(listProps().ListFooterComponent, 'Pressable'));
commentQuery = { data: { pages: [] } };
assert.equal(
  listProps().ListEmptyComponent.props.children,
  'posts.comments.empty',
);
composer().onChangeText('  ');
assert(sendButton().disabled);
composer().onChangeText('🐾'.repeat(501));
assert(sendButton().disabled);
composer().onChangeText('  Hello  ');
const sender = sendButton();
sender.onPress();
sender.onPress();
assert.equal(attempts, 1);
await Promise.resolve();
assert.equal(composer().value, '  Hello  ');
sendButton().onPress();
await Promise.resolve();
assert.equal(composer().value, '');
assert.deepEqual(actionsSent, [{ body: 'Hello' }]);
assert.equal(attempts, 2);
commentQuery = {
  data: { pages: [{ rows: [myComment] }, { rows: [myComment] }] },
  hasNextPage: true,
  fetchNextPage: () => next++,
};
assert.equal(listProps().data.length, 1);
const prior = next;
listProps().ListFooterComponent.props.onPress();
assert.equal(next, prior + 1);
const rowTree = (overrides) =>
  listProps().renderItem({ item: { ...myComment, ...overrides } });
assert(!find(rowTree({ author_id: 'other' }), 'Pressable'));
commentSession.role = 'viewer';
assert(!composer());
find(rowTree({}), 'Pressable').props.onPress();
assert.equal(confirmation[0].style, 'cancel');
assert.equal(confirmation[1].style, 'destructive');
assert.equal(actionsSent.length, 1);
confirmation[1].onPress();
await Promise.resolve();
assert.deepEqual(actionsSent.at(-1), { deleteId: 'abc' });
for (const [author_state, name] of [
  ['former', 'family.members.formerMember'],
  ['deleted', 'common.deletedUser'],
]) {
  const row = rowTree({ author_state, author_id: null });
  assert.equal(find(row, 'Avatar').props.name, name);
  assert(!find(row, 'Pressable'));
}
summary = { comment_count: 1 };
const inlineValues = [];
const inline = () =>
  render(() => usePostComments(commentSession, post, {}), {}, inlineValues);
assert(!inline().composer);
assert.equal(
  nodes(inline().thread).filter((n) => n.type === 'Avatar').length,
  1,
);
assert.equal(
  find(inline().thread, 'Ionicons').props.name,
  'ellipsis-horizontal',
);
assert(!find(inline().thread, 'FlatList'));
assert(!find(inline().thread, 'Modal'));
const older = next;
find(inline().footer, 'Pressable').props.onPress();
assert.equal(next, older + 1);
commentSession.role = 'owner';
assert(find(rowTree({ author_id: 'other' }), 'Pressable'));
commentQuery = { data: { pages: [] } };
summary = { comment_count: 0 };
assert(!find(inline().thread, 'Avatar'));
find(inline().composer, 'TextInput').props.onChangeText('Inline');
find(inline().composer, 'Pressable').props.onPress();
await Promise.resolve();
assert.deepEqual(actionsSent.at(-1), { body: 'Inline' });
assert.equal(find(inline().composer, 'TextInput').props.value, '');
commentQuery = {
  data: {
    pages: [
      { rows: [{ ...myComment, author_id: 'other', reply_to_id: null }] },
    ],
  },
};
summary = { comment_count: 1 };
const replyButton = () =>
  likeButtons(inline().thread).find(
    (n) => n.props.accessibilityLabel === 'posts.comments.replying',
  );
commentSession.role = 'viewer';
assert(!replyButton());
commentSession.role = 'member';
replyButton().props.onPress();
find(inline().composer, 'TextInput').props.onChangeText('Reply');
likeButtons(inline().composer)
  .find((n) => n.props.accessibilityLabel === 'posts.comments.send')
  .props.onPress();
await Promise.resolve();
assert.deepEqual(actionsSent.at(-1), { body: 'Reply', replyTo: myComment.id });
assert.equal(find(inline().composer, 'TextInput').props.value, '');
{
  const action = (name) =>
    likeButtons(inline().composer).find(
      (n) => n.props.accessibilityLabel === name,
    ).props;
  const send = () => action('posts.comments.send');
  const text = () => find(inline().composer, 'TextInput').props;
  const removed = () =>
    nodes(inline().composer).some(
      (n) => n.props.children === 'posts.comments.replyUnavailable',
    );
  const original = commentQuery;
  replyButton().props.onPress();
  text().onChangeText('keep this');
  commentQuery = {
    isSuccess: true,
    data: { pages: [{ rows: [] }] },
    hasNextPage: true,
  };
  assert.equal(removed(), false);
  assert(!send().disabled);
  commentQuery.hasNextPage = false;
  assert(removed());
  assert(send().disabled);
  const before = actionsSent.length;
  send().onPress();
  assert.equal(actionsSent.length, before);
  action('common.cancel').onPress();
  assert.equal(text().value, 'keep this');
  assert.equal(actionsSent.length, before);
  send().onPress();
  await Promise.resolve();
  assert.deepEqual(actionsSent.at(-1), { body: 'keep this' });
  commentQuery = original;
  replyButton().props.onPress();
  text().onChangeText('draft');
  const normal = commentSession.comment;
  let message = 'comment request conflict';
  commentSession.comment = () => async () => {
    throw { code: '22023', message };
  };
  send().onPress();
  await Promise.resolve();
  assert(!removed());
  assert(!send().disabled);
  message = 'invalid reply target';
  send().onPress();
  await Promise.resolve();
  assert(removed());
  assert(send().disabled);
  text().onChangeText('updated draft');
  assert(send().disabled);
  action('common.cancel').onPress();
  assert.equal(text().value, 'updated draft');
  assert(!send().disabled);
  commentSession.comment = normal;
  console.log(
    'PASS: deleted parent, paged refresh, conflict handling and explicit conversion with draft intact.',
  );
}
assert.deepEqual(
  Object.keys(en.posts.comments),
  Object.keys(zh.posts.comments),
);
console.log(
  'PASS: comment sheet, role actions, history, pagination, errors, duplicate sends, retry and deletion confirmation.',
);

let batches;
const { useFeedReaderCounts: feedReaderCounts } = load(
  await read('src/features/posts/post-read-queries.ts'),
  {
    '@tanstack/react-query': {
      ...queries,
      useQueries: ({ queries }) => {
        batches = queries;
        return [
          { isSuccess: true, data: [{ post_id: '0', reader_count: 0 }] },
          { isSuccess: false },
        ];
      },
    },
    'expo-router': { useFocusEffect: () => {} },
    '@/lib/supabase/client': {
      requireSupabase: () => ({
        rpc: (name, args) => {
          assert.equal(name, 'get_post_reader_counts');
          return { abortSignal: () => ({ data: args.target_post_ids }) };
        },
      }),
    },
  },
);
const posts = Array.from({ length: 51 }, (_, i) => ({
  id: String(i),
  pet_id: 'pet',
}));
const feed = feedReaderCounts(
  { userId: 'me', marker: ['root', 'me', 'family', 'membership', 'pet'] },
  [{ posts: [...posts, posts[0], { id: 'other', pet_id: 'another' }] }],
);
assert.equal(batches.length, 2);
assert.deepEqual(
  await batches[0].queryFn({}),
  posts.slice(0, 50).map((p) => p.id),
);
assert.deepEqual(await batches[1].queryFn({}), ['50']);
assert.equal(feed.counts.get('0'), 0);
assert.equal(feed.counts.has('50'), false);
feedReaderCounts(undefined, [{ posts }]);
assert.equal(batches.length, 0);
console.log(
  'PASS: feed reader batches, scoped deduplication, zero vs failure and inline comments.',
);

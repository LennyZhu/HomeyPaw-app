import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const today = '2026-12-12';
const now = '2026-12-12T09:00:00.000Z';
const routes = [];
const router = {
  push: (route) => routes.push(route),
  navigate: (route) => routes.push(route),
};
const jsx = (type, props) => ({ type, props });
let state;
let effects;
let cursor;
let language = 'en';
let fontScale = 1;
let windowWidth = 390;
const absoluteFill = {
  position: 'absolute',
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
};
const careScrim = 106;

const mocks = {
  'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
  react: {
    useState(initial) {
      const index = cursor++;
      const values = state;
      if (!(index in values))
        values[index] = typeof initial === 'function' ? initial() : initial;
      return [
        values[index],
        (next) => {
          values[index] =
            typeof next === 'function' ? next(values[index]) : next;
        },
      ];
    },
    useRef(value) {
      const index = cursor++;
      return (state[index] ??= { current: value });
    },
    useMemo: (factory) => factory(),
    useCallback: (callback) => callback,
    useEffect: (effect) => effects.push(effect),
  },
  'react-i18next': {
    useTranslation: () => ({
      i18n: { language },
      t: (key, options) =>
        options ? `${key} ${Object.values(options).join(' ')}` : key,
    }),
  },
  'react-native': {
    StyleSheet: {
      create: (styles) => styles,
      absoluteFill,
      hairlineWidth: 0.5,
    },
    View: 'View',
    Pressable: 'Pressable',
    Text: 'Text',
    RefreshControl: 'RefreshControl',
    useWindowDimensions: () => ({ fontScale, width: windowWidth }),
  },
  'expo-router': {
    Tabs: { Screen: 'Tabs.Screen' },
    useRouter: () => router,
    useFocusEffect: () => {},
  },
  'expo-router/js-tabs': { useBottomTabBarHeight: () => 92 },
  'expo-router/react-navigation': { PlatformPressable: 'PlatformPressable' },
  'expo-image': { Image: 'Image' },
  '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Ionicons' },
  '@tanstack/react-query': { useQueryClient: () => ({}) },
};

function load(path, overrides = {}, context) {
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
    Intl,
    __DEV__: false,
    require: Object.assign(
      (id) => {
        const dependency = overrides[id] ?? mocks[id];
        assert.ok(dependency, `Missing stub for ${id} in ${path}`);
        return dependency;
      },
      { context },
    ),
  });
  return exports;
}

function render(component, props = {}, previous = []) {
  cursor = 0;
  effects = [];
  state = previous;
  const tree = component(props);
  return { tree, effects: effects.slice() };
}

function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (node == null || typeof node !== 'object') return [];
  return [node, ...elements(node.props.children)];
}

function named(tree, type) {
  return elements(tree).filter(
    (node) => (node.type.name ?? node.type) === type,
  );
}

function only(tree, type) {
  const matches = named(tree, type);
  assert.equal(matches.length, 1, `Expected one ${type}`);
  return matches[0];
}

function contains(tree, text) {
  if (Array.isArray(tree)) return tree.some((node) => contains(node, text));
  if (tree != null && typeof tree === 'object')
    return contains(tree.props.children, text);
  return typeof tree === 'string' && tree.includes(text);
}

const tokens = load('src/theme/home-and-tabs.ts');
const dates = load('src/features/pets/pet-dates.ts');
const chat = load('src/features/chat/chat-presentation.ts');
const calendar = load('src/features/schedule/calendar-date.ts');
const direct = (name) => ({ [name]: name });
const source = (bucket, path, uri) =>
  uri ? { cacheKey: `${bucket}:${path}`, uri } : null;
const appText = { '@/components/app-text': direct('AppText') };
const noOp = () => {};
const useAuth = () => ({ user: { id: 'user' } });
const formatCareTime = (time, zone) => `${time} ${zone}`;
let refetches = [];
const query = (kind, data) => ({
  data,
  refetch: () => refetches.push(kind),
});

function loadCoverAssets(files) {
  return load(
    'src/features/home/care-cover-assets.ts',
    {},
    (directory, recursive, filter) => {
      assert.equal(directory, '../../../assets/home/care-covers');
      assert.equal(recursive, false);
      const keys = Object.keys(files).filter((file) => filter.test(file));
      return Object.assign(
        (file) => {
          assert(keys.includes(file));
          return files[file];
        },
        { keys: () => keys },
      );
    },
  );
}

const dogCover = 101;
const catCover = 102;
const genericCover = 103;
const coverAssets = loadCoverAssets({
  './dog.jpg': dogCover,
  './cat.jpg': catCover,
  './generic.jpg': genericCover,
  './rabbit.jpg': 104,
  './README.md': 105,
});
const coverIds = (species) =>
  Array.from(coverAssets.getCareCoverAssets(species));
assert.deepEqual(coverIds('dog'), [dogCover, genericCover]);
assert.deepEqual(coverIds('cat'), [catCover, genericCover]);
for (const species of ['other', 'rabbit', 'unknown', null, undefined])
  assert.deepEqual(coverIds(species), [genericCover]);
const genericOnly = loadCoverAssets({ './generic.jpg': genericCover });
assert.deepEqual(Array.from(genericOnly.getCareCoverAssets('dog')), [
  genericCover,
]);
assert.deepEqual(Array.from(loadCoverAssets({}).getCareCoverAssets('cat')), []);

const petA = {
  id: 'pet-a',
  name: 'Pepper',
  species: 'dog',
  avatar_path: 'avatar-a',
  breed: 'Tai',
  birthday: '2024-04-07',
  adoption_date: '2024-07-07',
};
const petB = {
  id: 'pet-b',
  name: 'Biscuit',
  species: 'cat',
  avatar_path: null,
};
let currentPet = petA;
let pets = [petA];
let familyId = 'family';
let role = 'owner';
let petsPending = false;
let petsError = false;
let postResult;
let memberResult;
let careResult;
let avatarQueryState = 'available';
const overdueReminder = {
  completion_id: null,
  scheduled_for: '2000-01-01T00:00:00Z',
};
let inboxCount = 1;
let reminderOccurrences = [
  overdueReminder,
  { ...overdueReminder, completion_id: 'done' },
];
const petChanges = [];
const imageQueries = [];

const Home = load('src/features/home/home-screen.tsx', {
  ...appText,
  '@/assets/home/care-hero-scrim.png': careScrim,
  '@/components/empty-state': direct('EmptyState'),
  '@/components/screen': direct('Screen'),
  '@/features/auth/auth-context': { useAuth },
  '@/features/care/care-date': {
    getLocalDateOnly: () => today,
    formatCareTime,
  },
  '@/features/care/care-queries': {
    useCarePerformers: () =>
      query('performers', [{ userId: 'user', displayName: 'Caregiver' }]),
    useTodayCare: () => careResult,
  },
  '@/features/care/care-types': {
    careTypeIcons: { walk: 'walk-outline' },
    careLogLabel: (log) => log.care_type,
  },
  '@/features/family/family-queries': {
    usePetMembers: () => memberResult,
    usePetPostAuthors: () =>
      query('authors', [{ userId: 'user', displayName: 'Author' }]),
  },
  '@/features/family/historical-actor': {
    resolveHistoricalActorDisplayName: ({ displayName }) =>
      displayName ?? 'Former member',
  },
  '@/features/family/use-current-family': {
    useCurrentFamily: () => ({ currentMembership: role ? { role } : null }),
  },
  '@/features/notifications/notification-queries': {
    useUnreadNotifications: () => query('inbox', inboxCount),
  },
  '@/features/home/next-reminder': {
    useLaterReminder: () => query('later', null),
  },
  '@/features/home/components/today-todos': direct('TodayTodos'),
  '@/features/home/care-cover-assets': coverAssets,
  '@/features/home/components/home-avatar': direct('HomeAvatar'),
  '@/features/home/components/home-section-header': direct('HomeSectionHeader'),
  '@/features/media/storage-signed-url': { createStorageImageSource: source },
  '@/features/pets/components/pet-switcher-modal': direct('PetSwitcherModal'),
  '@/features/pets/pet-avatar': { petAvatarBucket: 'pet-avatars' },
  '@/features/pets/pet-dates': dates,
  '@/features/pets/pet-display': load('src/features/pets/pet-display.ts', {
    './pet-dates': dates,
  }),
  '@/features/pets/pet-queries': {
    usePet: () => query('pet', currentPet),
    usePetAvatarUrl(path) {
      imageQueries.push(path);
      return {
        ...query(
          'avatar',
          path && avatarQueryState === 'available'
            ? `signed:${path}`
            : undefined,
        ),
        fetchStatus: avatarQueryState === 'offline' ? 'paused' : 'idle',
        isError: avatarQueryState === 'error',
      };
    },
  },
  '@/features/pets/use-current-pet': {
    useCurrentPet: () => ({
      currentFamilyId: familyId,
      currentPet,
      currentPetId: currentPet?.id ?? null,
      isError: petsError,
      isPending: petsPending,
      isSuccess: !petsError && !petsPending,
      pets,
      refetch: query('pets').refetch,
      setCurrentPetId: (id) => {
        petChanges.push(id);
        currentPet = pets.find((pet) => pet.id === id);
      },
    }),
  },
  '@/features/posts/post-media': { postMediaBucket: 'post-media' },
  '@/features/posts/post-queries': {
    usePosts: () => postResult,
    usePostMediaUrls: () => ({
      data: { 'photo-path': 'signed:photo' },
      refetchPath: noOp,
    }),
    usePostVideoThumbnailUrls: () =>
      query('videos', { 'video-thumb': 'signed:video' }),
  },
  '@/features/profile/profile-avatar': {
    profileAvatarBucket: 'profile-avatars',
  },
  '@/features/reminders/care-task-queries': {
    useCareTaskOccurrences: () => query('reminders', reminderOccurrences),
  },
  '@/features/schedule/care-schedule-queries': { invalidateCareSchedule: noOp },
  '@/features/schedule/components/home-schedule-card':
    direct('HomeScheduleCard'),
  '@/lib/manual-refresh': { runManualRefresh: noOp },
  '@/theme/home-and-tabs': tokens,
}).default;

const post = {
  author_id: 'user',
  event_date: today,
  post_media: [],
  post_videos: null,
  tag: null,
};
const posts = [
  {
    ...post,
    id: 'photo',
    content: 'Photo caption',
    post_media: [{ id: 'image', storage_path: 'photo-path' }],
  },
  {
    ...post,
    id: 'video',
    content: null,
    post_videos: { id: 'reel', thumbnail_path: 'video-thumb' },
  },
  { ...post, id: 'text', content: 'A text-only diary' },
  { ...post, id: 'older', content: 'Older' },
];
postResult = query('posts', { pages: [{ posts }] });
careResult = query('care', []);
memberResult = query('members', [
  {
    userId: 'user',
    displayName: 'Avery',
    avatarPath: 'profile',
    avatarUrl: 'signed:profile',
  },
  {
    userId: 'viewer',
    displayName: 'Morgan',
    avatarPath: null,
    avatarUrl: null,
  },
]);

const homeState = [];
const renderHome = () => render(Home, {}, homeState).tree;
let home = renderHome();
assert.equal(home.props.contentContainerStyle[1].paddingBottom, 104);
assert(!contains(home, 'home.brand'));
assert(contains(home, 'Pepper'));
assert.equal(only(home, 'PetSwitcherModal').props.pets.length, 1);
const [topRow, nextSection] = home.props.children.filter(Boolean);
assert.equal(topRow.props.style.flexDirection, 'row');
assert.equal(topRow.props.style.alignItems, 'center');
assert.equal(home.props.contentContainerStyle[0].paddingTop, 8);
assert.equal(home.props.contentContainerStyle[0].gap, 12);
assert(only(nextSection, 'CareHero'));
assert.equal(topRow.props.children.length, 2);
const [petButton, topReminder] = topRow.props.children;
assert.equal(petButton.type, 'Pressable');
assert.match(petButton.props.accessibilityLabel, /^home\.switchCurrentPet/u);
assert.equal(only(petButton, 'HomeAvatar').props.size, 64);
assert.equal(only(petButton, 'Ionicons').props.name, 'chevron-down');
assert.equal(named(petButton, 'Pressable').length, 1);
const [petName, petSummary] = named(petButton, 'AppText');
assert.equal(petName.props.children, petA.name);
assert.equal(named(petButton, 'AppText').length, 2);
const age = dates.getPetAge(petA.birthday);
const days = dates.getCompanionDays(petA.adoption_date);
assert(age && days);
const expectedPetSummary = `Tai · pets.age.${age.unit} ${age.value} · home.companionDays ${new Intl.NumberFormat('en').format(days)}`;
assert.equal(petSummary.props.children, expectedPetSummary);
assert(petButton.props.accessibilityLabel.endsWith(expectedPetSummary));
assert.equal(petSummary.props.numberOfLines, 1);
assert.equal(petSummary.props.ellipsizeMode, 'tail');
assert.equal(petSummary.props.variant, 'subheadline');
assert.equal(petSummary.props.style.color, tokens.homeColors.secondaryText);
const reminder = named(home, 'Pressable').find(
  (node) => node.props.accessibilityValue?.text === '1',
);
assert(reminder);
assert.equal(reminder, topReminder);
assert.equal(reminder.props.accessibilityRole, 'button');
assert.equal(reminder.props.accessibilityLabel, 'inbox.badge 1');
assert.equal(reminder.props.style({ pressed: false })[0].width, 44);
assert.equal(reminder.props.style({ pressed: false })[0].height, 44);
reminder.props.onPress();
assert.equal(routes.pop(), '/notifications');
assert.equal(only(renderHome(), 'PetSwitcherModal').props.visible, false);
const initialOccurrences = reminderOccurrences;
const nextDay = {
  task_id: 'future',
  scheduled_for: new Date(2026, 11, 13).toISOString(),
  completion_id: null,
};
reminderOccurrences = [...initialOccurrences, nextDay];
const summary = only(renderHome(), 'CareHero');
assert.equal(summary.props.pendingCount, 1);
assert.equal(summary.props.todos.props.next, nextDay);
reminderOccurrences = [initialOccurrences[1], nextDay];
assert.equal(only(renderHome(), 'CareHero').props.pendingCount, 0);
reminderOccurrences = Array(10).fill(overdueReminder);
assert.equal(only(renderHome(), 'CareHero').props.pendingCount, 10);
assert.equal(
  renderHome().props.children[0].props.children[1].props.accessibilityValue
    .text,
  '1',
);
inboxCount = 10;
const crowdedReminder = renderHome().props.children[0].props.children[1];
assert.equal(crowdedReminder.props.accessibilityValue.text, '10');
assert.equal(crowdedReminder.props.accessibilityLabel, 'inbox.badge 10');
assert.equal(only(crowdedReminder, 'AppText').props.children.join(''), '9+');
inboxCount = 0;
reminderOccurrences = initialOccurrences;
assert.equal(only(home, 'HomeScheduleCard').props.petId, 'pet-a');
assert(contains(home, 'home.familyCount 2'));
const memberButton = named(home, 'Pressable').find(
  (node) => node.props.accessibilityLabel === 'home.openFamilyMembers 2',
);
assert(memberButton);
assert.equal(
  memberButton.props.style({ pressed: false })[0].backgroundColor,
  '#F0F0EE',
);
assert.equal(only(memberButton, 'Ionicons').props.color, '#555555');
memberButton.props.onPress();
assert.equal(routes.pop(), '/pets/pet-a/members');
assert.equal(
  named(memberButton, 'HomeAvatar')[0].props.source.uri,
  'signed:profile',
);

function renderHero(tree, previous) {
  const hero = only(tree, 'CareHero');
  return render(hero.type, hero.props, previous).tree;
}

function heroPhotos(tree) {
  return named(tree, 'Image').filter(
    (image) => image.props.source !== careScrim,
  );
}

const heroState = [];
let hero = renderHero(home, heroState);
const dogHeroPhoto = only(heroPhotos(hero), 'Image');
assert.equal(dogHeroPhoto.props.source, dogCover);
assert.equal(dogHeroPhoto.props.style, absoluteFill);
assert.equal(dogHeroPhoto.props.contentFit, 'cover');
assert.equal(dogHeroPhoto.props.contentPosition, 'right center');
const [imageLayer, careContent] = hero.props.children[0].props.children;
assert.equal(imageLayer.props.style, absoluteFill);
assert.equal(imageLayer.props.pointerEvents, 'none');
assert.equal(careContent.props.style.padding, tokens.homeLayout.cardPadding);
const scrim = named(imageLayer, 'Image').find(
  (image) => image.props.source === careScrim,
);
assert(scrim);
assert.equal(scrim.props.style, absoluteFill);
assert.equal(scrim.props.contentFit, 'fill');
assert(contains(hero, 'home.noCare'));
const checkIn = only(hero, 'HomeAction');
assert.equal(checkIn.props.label, 'care.home.add');
checkIn.props.onPress();
const careRoute = routes.pop();
assert.equal(careRoute.pathname, '/create');
assert.equal(careRoute.params.mode, 'care');
only(hero, 'Pressable').props.onPress();
assert.equal(routes.pop(), '/care');
const heroLayout = hero.props.children[0].props.style;
assert.equal(heroLayout.minHeight, 156);
assert.equal(heroLayout.position, 'relative');
assert.equal(heroLayout.overflow, 'hidden');
assert.equal(heroLayout.padding, undefined);
const avatar = load('src/features/home/components/home-avatar.tsx', {
  ...appText,
  '@/components/avatar-initial': load('src/components/avatar-initial.ts'),
  '@/theme/home-and-tabs': tokens,
}).HomeAvatar;
const avatarState = [];
const avatarProps = only(petButton, 'HomeAvatar').props;
const topPhoto = only(render(avatar, avatarProps, avatarState).tree, 'Image');
assert.equal(topPhoto.props.source.uri, 'signed:avatar-a');
assert.equal(topPhoto.props.cachePolicy, 'memory-disk');
topPhoto.props.onError();
assert(refetches.includes('avatar'));
const failedAvatar = render(avatar, avatarProps, avatarState).tree;
assert(contains(failedAvatar, 'P'));
assert.equal(named(failedAvatar, 'Image').length, 0);
for (const path of [null, 'avatar-upload', 'avatar-replacement', null]) {
  currentPet = { ...petA, avatar_path: path };
  const updatedHome = renderHome();
  const top = updatedHome.props.children[0].props.children[0];
  const updatedProps = only(top, 'HomeAvatar').props;
  const updatedAvatar = render(avatar, updatedProps, avatarState).tree;
  assert.equal(
    named(updatedAvatar, 'Image')[0]?.props.source.uri,
    path ? `signed:${path}` : undefined,
  );
  assert.equal(
    only(heroPhotos(renderHero(updatedHome, heroState)), 'Image').props.source,
    dogCover,
  );
}
currentPet = petA;
const fallbackCheckIn = only(hero, 'HomeAction');
assert.equal(fallbackCheckIn.props.label, 'care.home.add');
const checkInButton = render(fallbackCheckIn.type, fallbackCheckIn.props).tree;
const checkInStyle = Object.assign(
  {},
  ...checkInButton.props.style({ pressed: false }),
);
assert.equal(checkInStyle.minHeight, 44);
assert.equal(checkInStyle.backgroundColor, '#FFFFFF');
assert.equal(
  Object.assign({}, ...only(checkInButton, 'AppText').props.style).color,
  '#222222',
);
fallbackCheckIn.props.onPress();
assert.equal(routes.at(-1).pathname, '/create');
assert.equal(routes.pop().params.mode, 'care');
const fallbackHistory = only(hero, 'Pressable');
assert.equal(fallbackHistory.props.accessibilityLabel, 'home.careHistory');
assert.equal(fallbackHistory.props.style({ pressed: false })[0].minHeight, 44);
assert.equal(
  fallbackHistory.props.style({ pressed: false })[0].backgroundColor,
  undefined,
);
assert.equal(only(fallbackHistory, 'Ionicons').props.name, 'chevron-forward');
fallbackHistory.props.onPress();
assert.equal(routes.pop(), '/care');
assert.equal(hero.props.children[0].props.style, heroLayout);

const avatarRefetches = refetches.filter((key) => key === 'avatar').length;
only(heroPhotos(hero), 'Image').props.onError();
hero = renderHero(home, heroState);
assert.equal(only(heroPhotos(hero), 'Image').props.source, genericCover);
only(heroPhotos(hero), 'Image').props.onError();
hero = renderHero(home, heroState);
assert.equal(named(hero, 'Image').length, 0);
assert.equal(hero.props.children[0].props.style, heroLayout);
assert.equal(
  refetches.filter((key) => key === 'avatar').length,
  avatarRefetches,
);

for (const state of ['offline', 'error']) {
  avatarQueryState = state;
  const fallback = renderHero(renderHome());
  assert.equal(only(heroPhotos(fallback), 'Image').props.source, dogCover);
  assert.equal(fallback.props.children[0].props.style, heroLayout);
}
avatarQueryState = 'available';

careResult = query('care', [
  {
    id: 'one',
    performed_by: 'user',
    care_type: 'walk',
    duration_minutes: 15,
    occurred_at: now,
    time_zone: 'Asia/Hong_Kong',
  },
  {
    id: 'two',
    performed_by: null,
    care_type: 'walk',
    occurred_at: now,
    time_zone: 'Asia/Hong_Kong',
  },
]);
home = renderHome();
hero = renderHero(home);
assert(contains(hero, 'home.careCount 2'));
const detailsState = [];
hero = renderHero(home, detailsState);
assert.equal(named(hero, 'TodayCareRow').length, 0);
named(hero, 'Pressable')
  .find((button) => button.props.accessibilityState?.expanded === false)
  .props.onPress();
hero = renderHero(home, detailsState);
const careRows = named(hero, 'TodayCareRow');
assert.equal(careRows.length, 2);
assert(
  contains(
    render(careRows[0].type, careRows[0].props).tree,
    `Caregiver ${now} Asia/Hong_Kong`,
  ),
);
assert.equal(careRows[1].props.performerName, 'Former member');

const recent = named(home, 'RecentActivity');
assert.equal(
  recent.map((node) => node.props.post.id).join(','),
  'photo,video,text',
);
for (const [index, uri] of [
  'signed:photo',
  'signed:video',
  undefined,
].entries()) {
  const entry = render(recent[index].type, {
    ...recent[index].props,
    currentYear: 2026,
  }).tree;
  assert.equal(named(entry, 'Image')[0]?.props.source.uri, uri);
  const [title, author, date] = named(entry, 'AppText');
  assert.equal(title.props.numberOfLines, 1);
  assert.equal(title.props.ellipsizeMode, 'tail');
  assert.equal(author.props.children, 'Author');
  assert.equal(author.props.numberOfLines, 1);
  assert.equal(author.props.ellipsizeMode, 'tail');
  assert.equal(author.props.style[1].flexShrink, 1);
  assert.equal(date.props.numberOfLines, 1);
  assert.equal(date.props.style[1].flexShrink, 0);
  assert.equal(date.props.children, '\u00a0·\u00a0Dec 12');
  const meta = entry.props.children[2];
  assert.equal(meta.props.style[0].flexDirection, 'row');
  assert.equal(meta.props.style[1], false);
  assert.match(entry.props.accessibilityLabel, /Author.*December 12, 2026/u);
  entry.props.onPress();
  assert.equal(routes.pop(), `/posts/${posts[index].id}`);
}
assert(
  contains(render(recent[2].type, recent[2].props).tree, 'A text-only diary'),
);

const longAuthor = 'A long family member display name';
const historicEntry = render(recent[0].type, {
  ...recent[0].props,
  authorName: longAuthor,
  currentYear: 2027,
}).tree;
assert.equal(
  named(historicEntry, 'AppText')[2].props.children,
  '\u00a0·\u00a0Dec 12, 2026',
);
assert(historicEntry.props.accessibilityLabel.includes(longAuthor));

language = 'zh-HK';
fontScale = 1.6;
const largeTextEntry = named(renderHome(), 'RecentActivity')[0];
assert.equal(largeTextEntry.props.largeText, true);
const largeTextProps = { ...largeTextEntry.props, currentYear: 2026 };
const largeTextPreview = render(largeTextEntry.type, largeTextProps).tree;
const [largeTitle, largeAuthor, largeDate] = named(largeTextPreview, 'AppText');
assert.equal(largeTitle.props.numberOfLines, 2);
assert.equal(largeAuthor.props.numberOfLines, 2);
assert.equal(largeDate.props.children, '\u00a0·\u00a012月12日');
assert.equal(largeDate.props.numberOfLines, 0);
assert.equal(
  largeTextPreview.props.children[2].props.style[1].flexWrap,
  'wrap',
);
const historicalZh = render(largeTextEntry.type, {
  ...largeTextProps,
  currentYear: 2027,
}).tree;
assert.equal(
  named(historicalZh, 'AppText')[2].props.children,
  '\u00a0·\u00a02026年12月12日',
);
language = 'en';
fontScale = 1;

pets = [petA, petB];
named(home, 'Pressable')
  .find((node) =>
    node.props.accessibilityLabel?.startsWith('home.switchCurrentPet'),
  )
  .props.onPress();
home = renderHome();
const switcher = only(home, 'PetSwitcherModal');
assert.equal(switcher.props.visible, true);
assert.equal(switcher.props.pets.length, 2);
switcher.props.onSelectPet('pet-b');
home = renderHome();
assert.equal(petChanges.at(-1), 'pet-b');
assert.equal(only(home, 'PetSwitcherModal').props.visible, false);
assert.equal(only(home, 'HomeScheduleCard').props.petId, 'pet-b');
assert.equal(imageQueries.at(-1), null);
const [, summaryWithoutAdoption] = named(
  home.props.children[0].props.children[0],
  'AppText',
);
assert.equal(summaryWithoutAdoption.props.children, 'pets.codes.cat');
assert.equal(
  only(heroPhotos(renderHero(home)), 'Image').props.source,
  catCover,
);
for (const species of ['other', 'unknown']) {
  const catHero = only(home, 'CareHero');
  const genericHero = render(catHero.type, { ...catHero.props, species }).tree;
  assert.equal(
    only(heroPhotos(genericHero), 'Image').props.source,
    genericCover,
  );
}
const fallback = render(avatar, {
  name: petB.name,
  size: 64,
  source: null,
}).tree;
assert(contains(fallback, 'B'));
assert.equal(named(fallback, 'Image').length, 0);
assert.equal(fallback.props.style[0].backgroundColor, '#FFFFFF');
assert.equal(only(fallback, 'AppText').props.style.color, '#333333');

careResult = { ...query('care'), isError: true };
postResult = { ...query('posts'), isError: true };
memberResult = { ...query('members'), isError: true };
home = renderHome();
assert(contains(renderHero(home), 'home.errors.care'));
assert(!contains(renderHero(home), 'home.noCare'));
for (const kind of ['activity', 'members']) {
  only(
    named(home, 'HomeError').filter(
      (node) => node.props.text === `home.errors.${kind}`,
    ),
    'HomeError',
  ).props.onRetry();
}
assert(refetches.includes('posts'));
assert(refetches.includes('members'));
assert.equal(named(home, 'RecentActivity').length, 0);
assert(!contains(home, 'home.noActivity'));

currentPet = null;
pets = [];
familyId = null;
role = null;
reminderOccurrences = [];
home = renderHome();
const emptyTopRow = home.props.children[0];
const emptyReminder = only(emptyTopRow, 'Pressable');
assert.equal(emptyTopRow.props.children.filter(Boolean).length, 1);
assert.equal(emptyReminder.props.accessibilityLabel, 'home.notifications');
assert.equal(emptyReminder.props.accessibilityValue.text, '0');
assert.equal(named(emptyReminder, 'AppText').length, 0);
emptyReminder.props.onPress();
assert.equal(routes.pop(), '/notifications');
assert.equal(
  only(home, 'EmptyState').props.body,
  'pets.empty.noFamilyHomeBody',
);
for (const action of named(home, 'HomeAction')) action.props.onPress();
assert.equal(routes.splice(0).join(','), '/families/new,/join-family');
familyId = 'family';
role = 'owner';
home = renderHome();
assert.equal(only(home, 'EmptyState').props.body, 'pets.empty.homeBody');
only(home, 'HomeAction').props.onPress();
assert.equal(routes.pop(), '/pets/new');
role = 'viewer';
assert.equal(named(renderHome(), 'HomeAction').length, 0);
petsPending = true;
assert.equal(only(renderHome(), 'SectionSkeleton').props.label, 'home.loading');
petsPending = false;
petsError = true;
only(renderHome(), 'HomeError').props.onRetry();
assert(refetches.includes('pets'));
console.log(
  'PASS: Home navigation, family and empty states, pet switching, signed photos, care, diary previews, members and query errors.',
);

const scheduleModel = load('src/features/schedule/care-schedule-model.ts', {
  './calendar-date': calendar,
});
let scheduleResult = query('schedule', []);
const purged = [];
const carePalette = load('src/features/care/check-in-appearance.ts');
const Schedule = load(
  'src/features/schedule/components/home-schedule-card.tsx',
  {
    ...appText,
    '@/features/auth/auth-context': { useAuth },
    '@/features/care/check-in-appearance': carePalette,
    '@/features/home/components/home-avatar': { HomeAvatar: avatar },
    '@/features/home/components/home-section-header':
      direct('HomeSectionHeader'),
    '@/features/family/historical-actor': {
      resolveHistoricalActorDisplayName: ({ displayName }) =>
        displayName ?? 'Former member',
    },
    '@/features/media/storage-signed-url': { createStorageImageSource: source },
    '@/features/pets/pet-dates': dates,
    '@/features/profile/profile-avatar': {
      profileAvatarBucket: 'profile-avatars',
    },
    '@/theme/home-and-tabs': tokens,
    '../calendar-date': calendar,
    '../care-schedule-model': scheduleModel,
    '../care-schedule-api': { isScheduleBackendUnavailable: () => false },
    '../care-schedule-queries': {
      clearCareSchedulePetCache: (_client, _user, petId) => purged.push(petId),
      useCareScheduleRange: () => scheduleResult,
    },
    './schedule-month-calendar': direct('ScheduleMonthCalendar'),
  },
).HomeScheduleCard;

let accessLoss = 0;
const dateChanges = [];
const scheduleProps = {
  canAddSchedule: true,
  onAccessLoss: () => accessLoss++,
  petId: 'pet-a',
  selectedDate: today,
  setSelectedDate: (date) => dateChanges.push(date),
  today,
};
const scheduleState = [];
let schedule = render(Schedule, scheduleProps, scheduleState).tree;
assert(contains(schedule, 'home.scheduleTodayEmpty'));
assert.equal(schedule.props.children[1].props.style[0].alignItems, 'center');
assert.equal(schedule.props.children[1].props.style[1], false);
assert.equal(named(schedule, 'ScheduleMonthCalendar').length, 0);
only(schedule, 'HomeSectionHeader').props.onAction();
assert.equal(routes.pop(), `/schedule?date=${today}`);
const dateButton = only(schedule, 'Pressable');
assert.equal(
  dateButton.props.style({ pressed: false })[0].backgroundColor,
  '#F0F0EE',
);
const [dateText, weekdayText] = named(dateButton, 'AppText');
assert.equal(dateText.props.style.color, '#222222');
assert.equal(weekdayText.props.style.color, '#555555');
assert.equal(only(dateButton, 'Ionicons').props.color, '#555555');
dateButton.props.onPress();
schedule = render(Schedule, scheduleProps, scheduleState).tree;
only(schedule, 'ScheduleMonthCalendar').props.onSelectDate('2026-12-13');
assert.equal(dateChanges.at(-1), '2026-12-13');
named(schedule, 'Pressable')
  .find((node) => contains(node, 'schedule.add'))
  .props.onPress();
assert.equal(routes.pop(), `/schedule/new?date=${today}`);

const assigned = {
  assignee_user_id: 'user',
  assignee_display_name: 'Avery',
  assignee_avatar_path: null,
  assignee_avatar_url: null,
  completion_id: 'done',
  completed_by: 'user',
  completer_display_name: 'Avery',
  local_date: today,
  shift_id: 'shift-a',
  shift_task_id: 'task-a',
  shift_status: 'scheduled',
  shift_task_status: 'scheduled',
  source_scheduled_for: now,
  task_time_zone: 'Asia/Hong_Kong',
  task_title: 'Afternoon walk',
};
const scheduleTasks = (tree) =>
  named(tree, 'View').filter((node) => node.props.accessible === true);
const longTask = 'An unusually long schedule title for a small screen';
scheduleResult = query('schedule', [
  { ...assigned, task_title: longTask, assignee_display_name: longAuthor },
]);
schedule = render(Schedule, scheduleProps, scheduleState).tree;
assert.equal(schedule.props.children[1].props.style[1], false);
assert.equal(scheduleTasks(schedule).length, 1);
const [task] = scheduleTasks(schedule);
const [primaryLine, secondaryLine] = task.props.children;
const [titleText, timeText] = named(primaryLine, 'AppText');
const [memberText, statusText] = named(secondaryLine, 'AppText');
assert.equal(primaryLine.props.style[0].flexDirection, 'row');
assert.equal(secondaryLine.props.style[0].flexDirection, 'row');
assert.equal(titleText.props.children, longTask);
assert.equal(titleText.props.numberOfLines, 1);
assert.equal(
  timeText.props.children,
  calendar.formatScheduleTime(now, 'Asia/Hong_Kong', 'en'),
);
assert.equal(timeText.props.style[0].marginStart, 'auto');
assert.equal(memberText.props.numberOfLines, 1);
assert.equal(memberText.props.style.flexShrink, 1);
assert.equal(statusText.props.children, 'schedule.status.completed');
assert(task.props.accessibilityLabel.includes(longTask));
assert(task.props.accessibilityLabel.includes(longAuthor));
assert(task.props.accessibilityLabel.includes('schedule.completedBy Avery'));
const compactAvatar = only(secondaryLine, 'HomeAvatar');
assert.equal(compactAvatar.props.size, 22);
const compactPlaceholder = render(avatar, compactAvatar.props).tree;
assert.equal(compactPlaceholder.props.style[1].backgroundColor, '#F0F0EE');
assert.equal(
  only(compactPlaceholder, 'AppText').props.style[0].color,
  '#333333',
);
assert.equal(named(compactPlaceholder, 'Image').length, 0);
for (const [width, scale] of [
  [320, 1],
  [390, 1.6],
]) {
  windowWidth = width;
  fontScale = scale;
  const expanded = render(Schedule, scheduleProps, scheduleState).tree;
  assert.equal(scheduleTasks(expanded).length, 1);
  const [expandedTask] = scheduleTasks(expanded);
  assert.equal(expandedTask.props.children[0].props.style[1].flexWrap, 'wrap');
  assert.equal(
    named(expandedTask, 'AppText')[0].props.numberOfLines,
    undefined,
  );
}
windowWidth = 390;
fontScale = 1;
scheduleResult = query('schedule', [
  {
    ...assigned,
    assignee_avatar_path: 'avery.jpg',
    assignee_avatar_url: 'signed:avery',
  },
  {
    ...assigned,
    shift_task_id: 'task-extra',
    completion_id: null,
    task_title: 'Water',
  },
  {
    ...assigned,
    shift_id: 'shift-b',
    shift_task_id: 'task-b',
    assignee_user_id: null,
    completion_id: null,
    task_title: 'Dinner',
  },
  {
    ...assigned,
    shift_id: 'shift-c',
    shift_task_id: 'task-c',
    shift_status: 'canceled',
    task_title: 'Canceled item',
  },
]);
schedule = render(Schedule, scheduleProps, scheduleState).tree;
assert.equal(
  schedule.props.children[1].props.style[1].alignItems,
  'flex-start',
);
const visibleTasks = scheduleTasks(schedule);
assert.equal(visibleTasks.length, 3);
assert.equal(
  only(visibleTasks[0], 'HomeAvatar').props.source.uri,
  'signed:avery',
);
assert.deepEqual(
  visibleTasks.map((row) => named(row, 'AppText')[0].props.children),
  ['Afternoon walk', 'Water', 'Dinner'],
);
assert.equal(visibleTasks[0].props.style[1], false);
for (const row of visibleTasks.slice(1)) {
  assert.equal(row.props.style[1].borderTopColor, tokens.homeColors.border);
}
const unassignedTask = visibleTasks[2];
assert.equal(named(unassignedTask, 'HomeAvatar').length, 0);
assert(
  named(unassignedTask, 'Ionicons').some(
    (node) => node.props.name === 'hand-left-outline',
  ),
);
assert.equal(
  named(unassignedTask, 'AppText').at(-1).props.style.color,
  tokens.homeColors.secondaryText,
);
for (const expected of [
  'Avery',
  'Afternoon walk',
  'schedule.status.completed',
  'schedule.unassigned',
  'schedule.status.pending',
])
  assert(contains(schedule, expected), expected);
assert(!contains(schedule, 'Canceled item'));
const completedText = named(schedule, 'AppText').find((node) =>
  contains(node, 'schedule.status.completed'),
);
assert.equal(
  completedText?.props.style.color,
  carePalette.checkInAppearance.walk.ink,
);
assert.equal(
  named(visibleTasks[0], 'Ionicons').find(
    (node) => node.props.name === 'checkmark-circle',
  )?.props.color,
  carePalette.checkInAppearance.walk.ink,
);
assert.equal(
  named(unassignedTask, 'Ionicons').find(
    (node) => node.props.name === 'hand-left-outline',
  )?.props.color,
  carePalette.checkInAppearance.feeding.ink,
);
scheduleResult = query(
  'schedule',
  Array.from({ length: 5 }, (_, index) => ({
    ...assigned,
    shift_task_id: `overflow-task-${index}`,
    task_title: `Visible order ${index}`,
  })),
);
const cappedSchedule = render(Schedule, scheduleProps, scheduleState).tree;
assert.equal(scheduleTasks(cappedSchedule).length, 4);
assert(contains(cappedSchedule, 'schedule.overflowCount 1'));
assert(!contains(cappedSchedule, 'Visible order 4'));
schedule = render(
  Schedule,
  { ...scheduleProps, canAddSchedule: false },
  scheduleState,
).tree;
assert.equal(only(schedule, 'HomeSectionHeader').props.onAction, undefined);
assert(!contains(schedule, 'schedule.add'));

scheduleResult = {
  ...query('schedule'),
  isError: true,
  error: { code: '42501' },
};
const denied = render(Schedule, scheduleProps, scheduleState);
for (const effect of denied.effects) effect();
assert.equal(accessLoss, 1);
assert.equal(purged.pop(), 'pet-a');
assert.equal(only(denied.tree, 'HomeSectionHeader').props.onAction, undefined);
assert(contains(denied.tree, 'schedule.errors.load'));
named(denied.tree, 'Pressable')
  .find((node) => contains(node, 'common.retry'))
  .props.onPress();
assert(refetches.includes('schedule'));
console.log(
  'PASS: Folded calendar, date and role gates, browse and add routing, real shift states, denied access and retry.',
);

let unread = 0;
let window = { isWide: false, width: 320, fontScale: 1 };
let tabInsets = { bottom: 34, left: 0, right: 0 };
let apiAvailable = true;
let glassAvailable = true;
let changeTransparency;
let removed = false;
const tabsLayout = load('src/app/(tabs)/_layout.tsx', {
  'expo-glass-effect': {
    GlassView: 'GlassView',
    isGlassEffectAPIAvailable: () => apiAvailable,
    isLiquidGlassAvailable: () => glassAvailable,
  },
  'react-native': {
    ...mocks['react-native'],
    Platform: { OS: 'ios' },
    AccessibilityInfo: {
      isReduceTransparencyEnabled: async () => false,
      addEventListener: (event, handler) => {
        assert.equal(event, 'reduceTransparencyChanged');
        changeTransparency = handler;
        return {
          remove: () => {
            removed = true;
          },
        };
      },
    },
  },
  '@expo/vector-icons/Feather': { __esModule: true, default: 'Feather' },
  '@/components/content-container': { useContentLayout: () => window },
  '@/config/features': { CHAT_ENABLED: true },
  '@/features/chat/chat-presentation': chat,
  '@/features/chat/chat-session-provider': {
    ChatSessionProvider: 'ChatSessionProvider',
    useChatSession: () => ({ unreadCount: unread }),
  },
  '@/theme': {
    layout: load('src/theme/layout.ts').layout,
    lightColors: tokens.homeColors,
  },
  '@/theme/home-and-tabs': tokens,
  'react-native-safe-area-context': {
    useSafeAreaInsets: () => tabInsets,
  },
}).default;
const navigator = tabsLayout().props.children.type;
let tabs = navigator();
const screens = named(tabs, 'Tabs.Screen');
assert.equal(
  screens.map((node) => node.props.name).join(','),
  'index,journal,compose,chat,profile',
);
assert.equal(
  screens[2].props.options.tabBarAccessibilityLabel,
  'posts.create.title',
);
let prevented = false;
screens[2].props.listeners.tabPress({
  preventDefault: () => {
    prevented = true;
  },
});
assert.equal(prevented, true);
assert.equal(routes.pop(), '/posts/new');
assert.equal(screens[3].props.options.tabBarBadge, undefined);
unread = 103;
tabs = navigator();
assert.equal(named(tabs, 'Tabs.Screen')[3].props.options.tabBarBadge, '99+');
const options = tabs.props.screenOptions;
assert.equal(options.tabBarHideOnKeyboard, true);
assert.equal(options.tabBarActiveBackgroundColor, 'transparent');
assert.equal(options.tabBarActiveTintColor, '#000000');
assert.equal(options.tabBarInactiveTintColor, '#000000');
const badgeStyle = screens[3].props.options.tabBarBadgeStyle;
assert.equal(badgeStyle.backgroundColor, '#222222');
assert.equal(badgeStyle.borderColor, '#FFFFFF');
assert.equal(badgeStyle.color, '#FFFFFF');
assert.equal(options.tabBarItemStyle.flex, 1);
assert.equal(options.tabBarItemStyle.minWidth, 44);
const [barStyle, phoneLayout] = options.tabBarStyle;
assert.equal(options.tabBarShowLabel, false);
assert.equal(options.tabBarInactiveBackgroundColor, 'transparent');
assert.equal(barStyle.backgroundColor, 'transparent');
assert.equal(barStyle.borderTopWidth, 0);
assert.equal(barStyle.elevation, 0);
assert.equal(barStyle.shadowOpacity, 0);
assert.equal(barStyle.paddingHorizontal, 0);
assert.equal(phoneLayout.marginHorizontal, 20);
assert.equal(options.tabBarStyle[2].position, 'absolute');
assert.equal(screens[3].props.options.tabBarStyle.length, 2);
const material = options.tabBarBackground();
state = [];
function renderMaterial() {
  cursor = 0;
  effects = [];
  return material.type(material.props);
}
const initial = renderMaterial();
assert.equal(initial.props.style.height, 58);
assert.equal(initial.props.style.borderRadius, 29);
assert.equal(initial.props.children[1].props.style.borderWidth, 1.5);
assert.equal(
  initial.props.children[0].props.style[1].backgroundColor,
  tokens.tabColors.solid,
);
const unsubscribe = effects[0]();
await Promise.resolve();
assert.equal(
  only(renderMaterial(), 'GlassView').props.glassEffectStyle,
  'regular',
);
for (const [api, available] of [
  [false, true],
  [true, false],
]) {
  apiAvailable = api;
  glassAvailable = available;
  assert.equal(
    renderMaterial().props.children[0].props.style[1].backgroundColor,
    tokens.tabColors.fallback,
  );
}
apiAvailable = glassAvailable = true;
changeTransparency(true);
assert.equal(
  renderMaterial().props.children[0].props.style[1].backgroundColor,
  tokens.tabColors.solid,
);
changeTransparency(false);
assert.equal(only(renderMaterial(), 'GlassView').props.colorScheme, 'light');
unsubscribe();
assert(removed);
const glyphs = ['home', 'book', 'plus', 'chatbubble-ellipses', 'person'];
const labels = [
  'tabs.home',
  'tabs.journal',
  'posts.create.title',
  'tabs.chat',
  'tabs.profile',
];
const hrefs = ['/', '/journal', '/compose', '/chat', '/profile'];
const onPress = () => {};
const onLongPress = () => {};
const iconContent = { type: 'Icon', props: {} };
for (const activeIndex of [0, 1, 3, 4]) {
  for (const [index, screen] of screens.entries()) {
    const button = (screen.props.options.tabBarButton ?? options.tabBarButton)({
      'aria-selected': index === activeIndex,
      href: hrefs[index],
      children: iconContent,
      onPress,
      onLongPress,
    });
    const pressable = button;
    assert.equal(pressable.props['aria-selected'], index === activeIndex);
    assert.equal(pressable.props.href, hrefs[index]);
    assert.equal(pressable.props.onPress, onPress);
    assert.equal(pressable.props.onLongPress, onLongPress);
    assert.equal(pressable.props.style[1].minHeight, 44);
    const [selection, content] = pressable.props.children;
    assert.equal(content, iconContent);
    if (index === activeIndex) {
      assert.equal(selection.props.pointerEvents, 'none');
      assert.equal(selection.props.style.position, 'absolute');
      assert.equal(
        selection.props.style.backgroundColor,
        'rgba(216,216,216,0.72)',
      );
    } else assert.equal(selection, null);
    assert.equal(pressable.props.style[1].justifyContent, 'center');
    assert.equal(pressable.props.style[1].alignItems, 'center');
    const item = screen.props.options;
    assert.equal(item.tabBarAccessibilityLabel, labels[index]);
    assert.equal(item.tabBarItemStyle, undefined);
    assert.equal(item.tabBarBackground, undefined);
    const focused = index === activeIndex;
    const color = focused
      ? options.tabBarActiveTintColor
      : options.tabBarInactiveTintColor;
    const rendered = item.tabBarIcon({ focused, color });
    const icon = index === 2 ? rendered : rendered.type(rendered.props);
    assert.equal(icon.type, index === 2 ? 'Feather' : 'Ionicons');
    assert.equal(
      icon.props.name,
      focused || index === 2 ? glyphs[index] : glyphs[index] + '-outline',
    );
    assert.equal(icon.props.color, color);
    assert.equal(icon.props.size, index === 2 ? 28 : 26);
    assert.equal(icon.props.accessible, false);
  }
}
function checkTabGeometry(expectedInset) {
  const bar = navigator().props.screenOptions;
  const [base, sizes] = bar.tabBarStyle;
  assert.equal(sizes.paddingBottom, Math.max(12, tabInsets.bottom));
  assert.equal(sizes.height - sizes.paddingBottom - base.borderTopWidth, 58);
  assert.equal(sizes.marginHorizontal, expectedInset);
  assert((window.width - 2 * sizes.marginHorizontal) / screens.length >= 44);
  assert.equal(bar.tabBarStyle[2].position, 'absolute');
  assert.equal(sizes.position, undefined);
  assert.equal(bar.tabBarItemStyle.marginTop, undefined);
  assert.equal(bar.tabBarIconStyle.height, 28);
  assert.equal(bar.tabBarIconStyle.width, 28);
}
checkTabGeometry(20);
window = { isWide: false, width: 252, fontScale: 1 };
tabInsets = { bottom: 0, left: 16, right: 0 };
checkTabGeometry(16);
window = { isWide: true, width: 1024, fontScale: 1.6 };
tabInsets = { bottom: 20, left: 0, right: 0 };
checkTabGeometry(152);
assert.equal(calendar.buildCalendarMonth('2023-02-01').length, 35);
assert.equal(calendar.buildCalendarMonth('2026-05-01').length, 42);
console.log(
  'PASS: Five Tab routes, direct S21 action, chat unread, accessibility, keyboard and compact / wide geometry.',
);

// Exercise the shared pet dialogs themselves, including duplicate display names.
{
  const native = {
    ...mocks['react-native'],
    Modal: 'Modal',
    ScrollView: 'ScrollView',
  };
  const dependencies = {
    ...appText,
    'react-native': native,
    '@/theme/home-and-tabs': tokens,
    '@/components/modal-screen': direct('ModalScreen'),
    '@/components/content-container': {
      contentStyles: { modal: { maxWidth: 560 } },
      useContentLayout: () => ({ isWide: windowWidth >= 768 }),
    },
    '@/config/orientation': { modalSupportedOrientations: ['portrait'] },
  };
  const folder = 'src/features/pets/components';
  const panel = load(folder + '/pet-choice-panel.tsx', dependencies);
  const { PetSwitcherModal } = load(folder + '/pet-switcher-modal.tsx', {
    ...dependencies,
    '@/components/app-button': direct('AppButton'),
    './pet-choice-panel': panel,
    './pet-avatar': direct('PetAvatar'),
    '../pet-display': load('src/features/pets/pet-display.ts', {
      './pet-dates': dates,
    }),
  });
  const { PetsCreateActionsModal } = load(
    folder + '/pets-create-actions-modal.tsx',
    { ...dependencies, './pet-choice-panel': panel },
  );
  const actions = [];
  const close = () => actions.push('cancel');
  const add = () => actions.push('add');
  const context = {
    backendCapability: 'FAMILY_MULTI_PET',
    currentFamilyId: 'family',
    familiesQuery: { isSuccess: true },
    petsQuery: { data: [petA, { ...petB, name: petA.name }] },
    capabilityQuery: {},
  };
  const { useCurrentPet } = load('src/features/pets/use-current-pet.ts', {
    '@/features/family/use-current-family': { useCurrentFamily: () => context },
  });
  for (const role of ['owner', 'member', 'viewer', undefined]) {
    context.currentMembership = role ? { role } : null;
    const { canAddPet, pets } = useCurrentPet();
    assert.equal(canAddPet, role === 'owner');
    const modal = PetSwitcherModal({
      canAddPet,
      pets,
      currentPetId: petB.id,
      visible: true,
      onClose: close,
      onAddPet: add,
      onSelectPet: (id) => actions.push(id),
    });
    const view = panel.PetChoicePanel(only(modal, 'PetChoicePanel').props);
    const rows = named(view, 'Pressable').filter(
      (n) => n.props.accessibilityRole === 'radio',
    );
    assert.deepEqual(
      rows.map((row) => row.props.accessibilityState.checked),
      [false, true],
    );
    assert.equal(only(view, 'Ionicons').props.name, 'checkmark');
    assert.equal(only(rows[0], 'PetAvatar').props.avatarPath, petA.avatar_path);
    assert.equal(
      only(rows[1], 'PetAvatar').props.fallbackColors,
      tokens.journalAvatarColors,
    );
    assert.equal(named(view, 'AppButton').length, role === 'owner' ? 1 : 0);
    rows[1].props.onPress();
    modal.props.onRequestClose();
    view.props.onAccessibilityEscape();
    assert.deepEqual(actions.splice(0), [petB.id, 'cancel', 'cancel']);
  }
  context.currentMembership = { role: 'owner' };
  context.familiesQuery.isSuccess = false;
  assert.equal(useCurrentPet().canAddPet, false);
  context.familiesQuery.isSuccess = true;
  context.backendCapability = 'LEGACY_PET';
  assert.equal(useCurrentPet().canAddPet, false);
  for (const canAddPet of [true, false]) {
    const modal = PetsCreateActionsModal({
      canAddPet,
      canCreateOrJoinFamily: !canAddPet,
      visible: true,
      onCancel: close,
      onAddPet: add,
      onCreateFamily: () => actions.push('create'),
      onJoinFamily: () => actions.push('join'),
    });
    for (const row of named(modal, 'ActionRow')) row.props.onPress();
    assert.deepEqual(
      actions.splice(0),
      canAddPet ? ['add'] : ['create', 'join'],
    );
  }
  console.log(
    'PASS: pet selection by ID, active row, cancel, avatars, owner gate and family actions.',
  );
}

{
  const recurrence = load('src/features/reminders/care-task-recurrence.ts');
  const utcDay = new Date().toISOString().slice(0, 10);
  const records = Array.from({ length: 103 }, (_, index) => ({
    id: index,
    time_zone: 'UTC',
    local_date: index === 102 ? '2000-01-01' : utcDay,
  }));
  const pages = [];
  const logsQuery = {
    select: () => logsQuery,
    eq: (column, value) => {
      assert.equal(column, 'pet_id');
      assert.equal(value, 'pet-a');
      return logsQuery;
    },
    gte: () => logsQuery,
    lte: () => logsQuery,
    order: () => logsQuery,
    range: (a, b) => {
      pages.push(a);
      return { data: records.slice(a, b + 1) };
    },
  };
  const { useTodayCare } = load('src/features/care/care-queries.ts', {
    '@tanstack/react-query': { useQuery: (options) => options },
    '@/features/auth/auth-context': { useAuth },
    '@/features/reminders/care-task-recurrence': recurrence,
    './care-date': {},
    '@/lib/supabase/client': {
      requireSupabase: () => ({
        rpc: () => ({ data: records.slice(0, 20) }),
        from: () => logsQuery,
      }),
    },
  });
  assert.equal((await useTodayCare('pet-a', utcDay).queryFn()).length, 102);
  assert.deepEqual(pages, [0, 100]);
  const calls = [];
  let allowCare = false;
  const { TodayTodos } = load('src/features/home/components/today-todos.tsx', {
    ...appText,
    '@expo/vector-icons/MaterialCommunityIcons': {
      __esModule: true,
      default: 'MaterialCommunityIcons',
    },
    '@/components/feedback-provider': {
      useFeedback: () => ({ showFeedback: assert.fail }),
    },
    '@/features/care/check-in-appearance': carePalette,
    '@/features/reminders/care-task-display': load(
      'src/features/reminders/care-task-display.ts',
      { './care-task-recurrence': recurrence },
    ),
    '@/features/care/recent-care': {
      useCareCheck: () => ({ confirm: async () => allowCare }),
    },
    '@/features/reminders/care-task-queries': {
      useCompleteCareTask: () => ({
        mutateAsync: async (input) => calls.push(input),
      }),
    },
    '@/features/reminders/components/task-completion-modal': direct(
      'TaskCompletionModal',
    ),
    '@/theme/home-and-tabs': tokens,
  });
  const items = ['feeding', 'walk', 'bath', 'other'].map((kind, i) => ({
    task_id: String(i),
    care_type: kind,
    title: kind,
    time_zone: 'UTC',
    scheduled_for: today + 'T0' + (6 + i) + ':00:00Z',
  }));
  const props = {
    pending: items,
    now: new Date(today + 'T07:30:00Z'),
    canWrite: true,
  };
  const previous = [];
  const show = (changes = {}) =>
    render(TodayTodos, { ...props, ...changes }, previous).tree;
  const buttons = (tree) =>
    named(tree, 'Pressable').filter((button) =>
      button.props.accessibilityLabel?.startsWith('reminders.complete.action'),
    );
  const list = show();
  assert.equal(buttons(list).length, 3);
  assert(!contains(list, 'other'));
  assert.equal(buttons(list)[2].props.disabled, true);
  const [all, add, detail] = named(list, 'Pressable');
  all.props.onPress();
  add.props.onPress();
  detail.props.onPress();
  assert.deepEqual(routes.splice(-3), [
    '/reminders',
    '/reminders/new',
    '/reminders/0',
  ]);
  buttons(list)[0].props.onPress();
  await new Promise(setImmediate);
  assert.equal(
    calls.length,
    0,
    'Cancelling a recent-care prompt must not finish a reminder.',
  );
  allowCare = true;
  buttons(list)[0].props.onPress();
  buttons(list)[0].props.onPress();
  await new Promise(setImmediate);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].scheduledFor, items[0].scheduled_for);
  buttons(list)[1].props.onPress();
  await only(show(), 'TaskCompletionModal').props.onComplete({
    durationMinutes: 15,
    note: null,
  });
  assert.equal(calls[1].durationMinutes, 15);
  assert.equal(calls[1].taskId, '1');
  assert.equal(buttons(show({ canWrite: false })).length, 0);
  assert.equal(
    named(show({ canWrite: false, pending: [] }), 'Pressable').length,
    1,
  );
  assert(contains(show({ pending: [] }), 'reminders.todayEmpty'));
  assert(
    contains(show({ pending: [], next: items[0] }), 'reminders.nextOccurrence'),
  );
  assert(contains(show({ failed: true }), 'reminders.errors.load'));
  assert(!contains(show({ failed: true }), 'reminders.todayEmpty'));
  const tasks = [
    {
      id: 'birthday',
      title: 'Birthday',
      schedule_type: 'yearly',
      time_zone: 'UTC',
      starts_on: '2024-02-29',
      local_time: '12:00',
    },
    { id: 'once', schedule_type: 'once', scheduled_at: '2027-05-01T00:00:00Z' },
  ];
  const builder = { select: () => builder, eq: () => builder, data: tasks };
  const { useLaterReminder } = load('src/features/home/next-reminder.ts', {
    '@tanstack/react-query': { useQuery: (options) => options },
    '@/features/reminders/care-task-recurrence': recurrence,
    '@/lib/supabase/client': {
      requireSupabase: () => ({ from: () => builder }),
    },
  });
  const later = await useLaterReminder(
    'user',
    'pet',
    new Date(now),
    true,
  ).queryFn();
  assert.equal(later.scheduled_for, '2027-02-28T12:00:00.000Z');
  console.log(
    'PASS: Home todos, navigation, role gates, due time, double tap, walk details, error, empty and next birthday.',
  );
}

{
  const writes = [];
  const messages = [];
  const notice = {
    id: 'comment',
    post_id: 'entry',
    kind: 'comment',
    unread: true,
  };
  const inbox = { refetch: noOp, data: { pages: [[notice]] }, isError: false };
  let destination = notice.post_id;
  const screen = load('src/features/notifications/notification-screen.tsx', {
    ...appText,
    'react-native': { ...mocks['react-native'], FlatList: 'FlatList' },
    'react-native-safe-area-context': direct('SafeAreaView'),
    'expo-router': { ...mocks['expo-router'], useFocusEffect: (fn) => fn() },
    '@tanstack/react-query': {
      useQueryClient: () => ({ invalidateQueries: noOp }),
    },
    '@/components/avatar': direct('Avatar'),
    '@/components/content-container': { contentStyles: {} },
    '@/components/icon-button': direct('IconButton'),
    '@/components/feedback-provider': {
      useFeedback: () => ({
        showFeedback: (message) => messages.push(message),
      }),
    },
    '@/features/auth/auth-context': { useAuth },
    '@/features/media/storage-signed-url': {},
    '@/features/profile/profile-avatar': {},
    '@/theme/home-and-tabs': tokens,
    './notification-queries': {
      useInbox: () => inbox,
      useUnreadNotifications: () => ({ data: 1 }),
      inboxKey: (id) => [id],
      readNotifications: async (item) => {
        writes.push(item?.id ?? 'all');
        return destination;
      },
    },
  }).default;
  const account = render(screen).tree;
  const show = () => render(account.type, account.props).tree;
  const page = show();
  const open = only(page, 'FlatList').props.renderItem({
    item: notice,
    index: 0,
  }).props.onOpen;
  assert.equal(writes.length, 0);
  open();
  open();
  await new Promise(setImmediate);
  assert.deepEqual(writes, ['comment']);
  assert.equal(routes.pop(), '/posts/entry');
  destination = null;
  open();
  await new Promise(setImmediate);
  assert.deepEqual(messages, ['inbox.gone']);
  only(page, 'Pressable').props.onPress();
  await new Promise(setImmediate);
  assert.equal(writes.at(-1), 'all');
  inbox.isError = true;
  assert.equal(only(show(), 'FlatList').props.data.length, 0);
  assert(
    contains(only(show(), 'FlatList').props.ListEmptyComponent, 'inbox.failed'),
  );
  console.log(
    'PASS: notification list does not mark on mount, duplicate taps, authorized routing, unavailable target, mark all and failed refresh.',
  );
}

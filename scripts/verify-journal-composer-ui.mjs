import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

import {
  getPostPhotoAddPresentation,
  movePostPhoto,
  removePostPhoto,
} from '../src/features/posts/post-composer-photo-state.ts';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

assert.equal(getPostPhotoAddPresentation(0, 9), 'button');
for (const count of [1, 2, 8]) {
  assert.equal(getPostPhotoAddPresentation(count, 9), 'tile');
}
assert.equal(getPostPhotoAddPresentation(9, 9), 'none');

const photos = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
assert.deepEqual(
  movePostPhoto(photos, 1, -1).map((photo) => photo.id),
  ['b', 'a', 'c'],
);
assert.deepEqual(
  movePostPhoto(photos, 1, 1).map((photo) => photo.id),
  ['a', 'c', 'b'],
);
assert.equal(movePostPhoto(photos, 0, -1), photos);
assert.equal(movePostPhoto(photos, 2, 1), photos);
assert.deepEqual(
  removePostPhoto(photos, 'b').map((photo) => photo.id),
  ['a', 'c'],
);

const [create, edit, form, sheet, editor, publishing, enText, zhText] =
  await Promise.all([
    read('src/features/posts/create-post-screen.tsx'),
    read('src/features/posts/edit-post-screen.tsx'),
    read('src/features/posts/components/post-form.tsx'),
    read('src/features/posts/components/post-composer-action-modal.tsx'),
    read('src/features/posts/components/post-photo-editor.tsx'),
    read('src/features/posts/post-publishing.ts'),
    read('src/i18n/locales/en.json'),
    read('src/i18n/locales/zh-HK.json'),
  ]);

assert.ok(create.includes("t('posts.create.title')"));
assert.ok(edit.includes("t('posts.edit.title')"));
assert.ok(create.includes('icon="chevron-back"'));
assert.ok(edit.includes('icon="chevron-back"'));
assert.equal(create.includes("t('posts.create.subtitle'"), false);
assert.equal(edit.includes("t('posts.edit.subtitle'"), false);
assert.ok(create.includes('<PostForm'));
assert.ok(edit.includes('<PostForm'));

assert.equal(form.includes("addPhotoPresentation === 'button'"), false);
assert.ok(form.includes("addPhotoPresentation === 'tile'"));
assert.equal(form.includes('<MediaTypeCard'), false);
assert.equal((form.match(/<MediaAddAction/g) ?? []).length, 2);
assert.ok(form.includes('media.length === 0 && !video'));
assert.ok(form.includes("t('posts.media.optionalLabel')"));
assert.ok(form.includes("t('posts.media.helper')"));
assert.ok(form.includes("t('posts.media.addPhotos')"));
assert.ok(form.includes("t('posts.media.addVideo')"));
assert.ok(form.includes("t('posts.media.addPhotosAccessibility'"));
assert.ok(form.includes("t('posts.media.addVideoAccessibility'"));
assert.ok(form.includes("t('posts.media.switchToVideo')"));
assert.ok(form.includes("t('posts.fields.media')"));
assert.ok(form.includes('styles.mediaAddActions'));
assert.ok(form.includes('styles.mediaAddAction'));
assert.equal(form.includes('styles.mediaHeaderAction'), false);
assert.ok(form.includes('styles.photoMediaFooter'));
assert.equal(form.includes('styles.mediaChoice'), false);
assert.equal(form.includes("label={t('posts.photos.add')}"), false);
assert.equal(form.includes("label={t('posts.video.choose')}"), false);
assert.equal(form.includes("label={t('posts.video.replace')}"), false);
assert.ok(form.includes('styles.videoPreviewActions'));
assert.ok(form.includes('styles.previewAction'));
assert.ok(form.includes('styles.addPhotoTile'));
assert.equal((form.match(/onPress=\{showPhotoSourceMenu\}/g) ?? []).length, 2);
assert.equal((form.match(/t\('posts\.photos\.count'/g) ?? []).length, 1);
assert.ok(form.includes("t('posts.photos.countAccessibility'"));
assert.match(
  form,
  /!composer \? \(\s*<AppText\s+numberOfLines=\{2\}\s+style=\{styles.addPhotoLabel\}\s+tone="brand"\s+variant="subheadline"\s*>\s*\{t\('posts.media.addPhotos'\)\}/,
);
assert.ok(form.includes("width: '48.5%'"));
assert.ok(form.includes('icon="ellipsis-horizontal"'));
assert.equal((form.match(/<PhotoOverlayAction/g) ?? []).length, 1);
assert.equal(form.includes('styles.editPhotoAction'), false);
assert.ok(form.includes('onPress={() => openPhotoEditor(item)}'));
assert.ok(form.includes("icon: 'create-outline'"));
assert.ok(form.includes('styles.photoActionVisual'));
assert.ok(form.includes('width: 30'));
assert.ok(form.includes("t('posts.photos.moveEarlier')"));
assert.ok(form.includes("t('posts.photos.moveLater')"));
assert.ok(form.includes("t('posts.photos.remove')"));
assert.equal(form.includes('styles.photoActions'), false);
assert.equal(form.includes('ActionSheetIOS'), false);
assert.ok(form.includes("selectPhotoSource('camera')"));
assert.ok(form.includes("selectPhotoSource('library')"));
assert.ok(form.includes('maximumPostMedia - media.length'));
assert.ok(form.includes('createEditedPostMediaDraft(item, result'));
assert.ok(form.includes('onDone={applyPhotoEdit}'));
assert.ok(editor.includes("t('posts.photoEditor.crop')"));

assert.ok(sheet.includes('accessibilityViewIsModal'));
assert.ok(sheet.includes("useContentLayout('modal')"));
assert.ok(sheet.includes('...contentStyles.modal'));
assert.ok(sheet.includes("justifyContent: 'flex-end'"));
assert.ok(sheet.includes("justifyContent: 'center'"));
assert.ok(sheet.includes('minHeight: 56'));
assert.ok(sheet.includes("t('common.cancel')"));

assert.ok(publishing.includes("item.kind === 'existing'"));
assert.ok(publishing.includes('const newMedia = media.filter'));
assert.ok(publishing.includes('preparePostPhoto(newMedia[index]!)'));
assert.ok(publishing.includes('media.map((item, position)'));

const en = JSON.parse(enText);
const zh = JSON.parse(zhText);
assert.equal(en.posts.photos.sourceTitle, 'Add Photos');
assert.equal(en.posts.photos.takePhoto, 'Take Photo');
assert.equal(en.posts.photos.chooseLibrary, 'Choose from Library');
assert.equal(en.posts.photoEditor.edit, 'Edit Photo');
assert.equal(en.posts.fields.media, 'Media');
assert.equal(en.posts.media.optionalLabel, 'Media (optional)');
assert.equal(en.posts.media.helper, 'Up to 9 photos or one video up to 15 sec');
assert.equal(en.posts.media.addPhotos, 'Add photos');
assert.equal(en.posts.media.addVideo, 'Add video');
assert.equal(
  en.posts.media.addPhotosAccessibility,
  'Add photos, up to 9 photos',
);
assert.equal(
  en.posts.media.addVideoAccessibility,
  'Add video, up to 15 seconds',
);
assert.equal(en.posts.media.switchToVideo, 'Switch to video');
assert.equal(en.posts.video.replace, 'Replace video');
assert.equal(en.posts.photos.moveEarlier, 'Move Left');
assert.equal(en.posts.photos.moveLater, 'Move Right');
assert.equal(en.posts.photos.remove, 'Delete Photo');
assert.equal(zh.posts.photos.sourceTitle, '新增相片');
assert.equal(zh.posts.photos.takePhoto, '拍照');
assert.equal(zh.posts.photos.chooseLibrary, '從相片選擇');
assert.equal(zh.posts.fields.media, '媒體');
assert.equal(zh.posts.media.optionalLabel, '媒體（可選）');
assert.equal(zh.posts.media.helper, '最多 9 張相片，或 1 段 15 秒內影片');
assert.equal(zh.posts.media.addPhotos, '添加相片');
assert.equal(zh.posts.media.addVideo, '添加影片');
assert.equal(
  zh.posts.media.addPhotosAccessibility,
  '添加相片，最多可選擇 9 張',
);
assert.equal(zh.posts.media.addVideoAccessibility, '添加影片，最長 15 秒');
assert.equal(zh.posts.media.switchToVideo, '切換為影片');
assert.equal(zh.posts.video.replace, '更換影片');
assert.equal(zh.posts.photos.moveEarlier, '向前移動');
assert.equal(zh.posts.photos.moveLater, '向後移動');
assert.equal(zh.posts.photos.remove, '刪除相片');

console.log(
  'PASS: Journal Composer uses compact media add actions, selected-media controls, photo grid additions, and shared Create/Edit behavior.',
);

const composer = await read(
  'src/features/posts/components/journal-composer.tsx',
);
const jsx = (type, props, key) => ({ type, props, key });
let tagsOpen = false;
const modules = {
  'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
  react: {
    useState: () => [
      tagsOpen,
      (next) => {
        tagsOpen = typeof next === 'function' ? next(tagsOpen) : next;
      },
    ],
  },
  'react-native': {
    StyleSheet: { create: (styles) => styles },
    View: 'View',
    Pressable: 'Pressable',
    TextInput: 'TextInput',
    ScrollView: 'ScrollView',
    ActivityIndicator: 'ActivityIndicator',
    Keyboard: { dismiss() {} },
  },
  'react-hook-form': {
    Controller: 'Controller',
    useWatch: ({ control, name }) => control[name],
  },
  'react-i18next': { useTranslation: () => ({ t: (key) => key }) },
  '@/theme/home-and-tabs': { homeColors: {} },
  '@/features/pets/components/pet-avatar': { PetAvatar: 'PetAvatar' },
  '@/features/journal/components/journal-date-field': {
    JournalDateField: 'JournalDateField',
  },
  '@/features/journal/journal-feed': { tagIcons: {} },
  '../post-schema': { postTags: Object.keys(zh.posts.tags) },
  '@/components/app-text': { AppText: 'AppText' },
};
const output = ts.transpileModule(composer, {
  fileName: 'composer.tsx',
  compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const exports = {};
new Function('exports', 'require', output)(
  exports,
  (key) => modules[key] ?? {},
);
function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  if (!tree?.props) return [];
  return [tree, ...nodes(tree.props.children)];
}
const find = (tree, type) =>
  nodes(tree).find((node) => node.type === type)?.props;
let published = 0;
const render = (options = {}) =>
  exports.JournalComposer({
    context: {
      title: 'New journal entry',
      petName: 'Mochi',
      avatarPath: 'pet/avatar',
    },
    control: { content: '' },
    onPublish: () => published++,
    submitLabel: 'Post',
    ...options,
  });
const composerTree = render();
assert.equal(find(composerTree, 'PetAvatar').name, 'Mochi');
assert.equal(find(composerTree, 'PetAvatar').avatarPath, 'pet/avatar');
assert.equal(find(composerTree, 'Pressable').disabled, true);
assert.equal(
  find(render({ control: { content: '   ' } }), 'Pressable').disabled,
  true,
);
assert.equal(
  find(render({ hasMedia: true, disabled: true }), 'Pressable').disabled,
  true,
);
assert.equal(
  find(render({ hasMedia: true, submitting: true }), 'Pressable').disabled,
  true,
);
for (const props of [{ hasMedia: true }, { control: { content: 'A walk' } }]) {
  const publish = find(render(props), 'Pressable');
  assert.equal(publish.disabled, false);
  publish.onPress();
}
assert.equal(published, 2);
const fields = () =>
  nodes(render())
    .filter((n) => n.type === 'Controller')
    .map((n) => n.props);
assert.deepEqual(
  fields().map((f) => f.name),
  ['content', 'tag', 'locationName', 'eventDate'],
);
const drawField = (name, field = {}) =>
  fields()
    .find((f) => f.name === name)
    .render({ field, fieldState: {} });
assert.equal(find(drawField('content'), 'TextInput').maxLength, 4000);
assert.equal(find(drawField('locationName'), 'TextInput').maxLength, 160);
assert.equal(
  find(drawField('eventDate', { value: '2026-12-12' }), 'JournalDateField')
    .value,
  '2026-12-12',
);
let selection = null;
const tags = () =>
  drawField('tag', {
    value: selection,
    onChange: (value) => {
      selection = value;
    },
  });
const radios = () =>
  nodes(tags()).filter((n) => n.props.accessibilityRole === 'radio');
for (const expected of ['walk', null]) {
  assert.equal(radios().length, 0);
  find(tags(), 'Pressable').onPress();
  assert.equal(radios().length, 9);
  radios()
    .find((n) => n.key === 'walk')
    .props.onPress();
  assert.equal(selection, expected);
}
assert.ok(form.includes('disabled={submitDisabled || isBusy}'));
assert.ok(form.includes('hasMedia={media.length > 0 || Boolean(video)}'));
assert.ok(form.includes('onPublish={() => void submit()}'));
assert.ok(edit.includes('composer={'));
assert.ok(!edit.includes('useCurrentPet'));
assert.ok(!form.includes("{' '}"));
console.log(
  'PASS: S21 pet scope, publish gating, media-only and text-only drafts, optional tag selection, date and field limits.',
);

// Run the edit screen and save pipeline with local stand-ins for native and network I/O.
function loadEditModule(source, overrides = {}) {
  const result = {};
  const js = ts.transpileModule(source, {
    fileName: 'screen.tsx',
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  new Function('exports', 'require', js)(
    result,
    (key) => overrides[key] ?? modules[key] ?? {},
  );
  return result;
}
const postMedia = loadEditModule(
  await read('src/features/posts/post-media.ts'),
);
const videoStorage = loadEditModule(
  await read('src/features/posts/video/post-video-storage.ts'),
);
const uploads = [],
  requests = [],
  feedback = [],
  petIds = [];
const { savePostEdit } = loadEditModule(publishing, {
  './post-media': {
    preparePostPhoto: async (draft) => ({ ...draft, base64: 'fixture' }),
    uploadPostPhoto: async (input) => {
      uploads.push(input);
      return { ...input, storagePath: 'new/' + input.mediaId };
    },
    removePostMedia: () => assert.fail('Unexpected media cleanup'),
  },
  './video/post-video-storage': {
    uploadPostVideo: () => assert.fail('Existing video reuploaded'),
  },
  '@/lib/supabase/client': {
    requireSupabase: () => ({
      rpc: async (name, args) => {
        requests.push({ name, args });
        return { data: { id: args.target_post_id } };
      },
    }),
  },
});
const entry = {
  id: 'entry',
  author_id: 'author',
  pet_id: 'original-pet',
  content: 'A walk',
  tag: 'walk',
  location_name: 'Park',
  event_date: '2026-09-29',
  post_media: ['a', 'b', 'c'].map((id) => ({
    id,
    storage_path: 'original/' + id,
    height: 800,
    width: 600,
  })),
  post_videos: null,
};
let viewer = 'author',
  photoUrls = Object.fromEntries(
    entry.post_media.map((m) => [m.storage_path, 'signed/' + m.id]),
  ),
  thumbUrls = {},
  backs = 0;
const editScreen = loadEditModule(edit, {
  react: {
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useState: (value) => [value, () => {}],
    useRef: (current) => ({ current }),
    useEffect: () => {},
  },
  'expo-router': {
    Stack: { Screen: 'StackScreen' },
    useLocalSearchParams: () => ({ id: entry.id }),
    useRouter: () => ({ canGoBack: () => true, back: () => backs++ }),
  },
  '@/components/screen': { Screen: 'Screen' },
  '@/components/feedback-provider': {
    useFeedback: () => ({ showFeedback: (key) => feedback.push(key) }),
  },
  '@/features/auth/auth-context': { useAuth: () => ({ user: { id: viewer } }) },
  '@/features/pets/pet-queries': {
    usePet: (id) => {
      petIds.push(id);
      return { data: { id, name: 'Mochi', avatar_path: 'original/avatar' } };
    },
  },
  './components/post-form': { PostForm: 'PostForm' },
  './post-media': postMedia,
  './video/post-video-storage': videoStorage,
  './post-queries': {
    usePost: () => ({ data: entry }),
    usePostMediaUrls: () => ({ data: photoUrls }),
    usePostVideoThumbnailUrls: (_, petId) => {
      assert.equal(petId, entry.pet_id);
      return { data: thumbUrls };
    },
    useUpdatePost: () => ({
      mutateAsync: (input) => {
        assert.equal(input.petId, entry.pet_id);
        assert.equal(input.originalMedia, entry.post_media);
        assert.equal(input.originalVideo, entry.post_videos);
        return savePostEdit({ ...input, userId: viewer });
      },
    }),
  },
}).default;
const getEdit = () => find(editScreen(), 'PostForm');
const draft = getEdit();
assert.equal(petIds.at(-1), entry.pet_id);
assert.equal(draft.composer.title, 'posts.edit.title');
assert.equal(draft.composer.petName, 'Mochi');
assert.equal(draft.composer.avatarPath, 'original/avatar');
assert.equal(draft.submitLabel, 'common.save');
assert.deepEqual(draft.initialValues, {
  content: 'A walk',
  tag: 'walk',
  locationName: 'Park',
  eventDate: '2026-09-29',
});
assert.deepEqual(
  draft.initialMedia.map((m) => [m.kind, m.uri]),
  [
    ['existing', 'signed/a'],
    ['existing', 'signed/b'],
    ['existing', 'signed/c'],
  ],
);
const mixed = removePostPhoto(
  movePostPhoto(
    [
      ...draft.initialMedia,
      { kind: 'new', id: 'd', height: 800, width: 600, uri: 'file://local' },
    ],
    3,
    -1,
  ),
  'b',
);
await draft.onSubmit(draft.initialValues, mixed, null);
assert.deepEqual(
  uploads.map((u) => [u.mediaId, u.petId, u.postId]),
  [['d', 'original-pet', 'entry']],
);
assert.equal(requests[0].name, 'update_post');
assert.deepEqual(
  requests[0].args.media_items.map((m) => [m.position, m.storage_path]),
  [
    [0, 'original/a'],
    [1, 'new/d'],
    [2, 'original/c'],
  ],
);
photoUrls = {};
assert.equal(getEdit(), undefined, 'never save a partially signed photo set');
entry.post_media = [];
entry.post_videos = {
  id: 'clip',
  thumbnail_path: 'thumb',
  storage_path: 'remote/video',
  duration_ms: 3000,
  height: 800,
  width: 600,
};
assert.equal(
  getEdit(),
  undefined,
  'never save without the existing video thumbnail',
);
thumbUrls = { thumb: 'signed-thumb' };
const clip = getEdit();
assert.equal(clip.initialVideo.kind, 'existing');
assert.equal(clip.initialVideo.thumbnailUri, 'signed-thumb');
await clip.onSubmit(clip.initialValues, [], clip.initialVideo);
assert.equal(requests[1].name, 'update_post_v2');
assert.equal(requests[1].args.video_item.storage_path, 'remote/video');
assert.deepEqual(feedback, ['posts.edit.saved', 'posts.edit.saved']);
assert.equal(backs, 2);
viewer = 'another-member';
assert.equal(getEdit(), undefined);
assert.equal(petIds.at(-1), '');
assert.equal(requests.length, 2);
console.log(
  'PASS: author-only editing, original pet, field hydration, mixed media ordering, upload isolation and retained video.',
);

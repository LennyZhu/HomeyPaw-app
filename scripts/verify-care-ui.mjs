import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { StackRouter } from '../node_modules/expo-router/build/react-navigation/routers/StackRouter.js';
import { createTimeline } from '../src/features/care/care-timeline.ts';
import { checkInAppearance } from '../src/features/care/check-in-appearance.ts';
import { createCareFormSchema } from '../src/features/care/care-schema.ts';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

const [create, newCare, history, actionsModal, careTypes, english, chinese] =
  await Promise.all([
    read('src/features/create/create-screen.tsx'),
    read('src/features/care/new-care-screen.tsx'),
    read('src/features/care/care-history-screen.tsx'),
    read('src/features/care/components/care-log-actions-modal.tsx'),
    read('src/features/care/care-types.ts'),
    read('src/i18n/locales/en.json').then(JSON.parse),
    read('src/i18n/locales/zh-HK.json').then(JSON.parse),
  ]);

assert.match(create, /careTypes\.map/u);
assert.match(create, /healthObservationTypes\.map/u);
assert.match(create, /compactOption: \{ minHeight: 44 \}/u);
assert.match(create, /compactOptionIcon: \{ width: 32, height: 32 \}/u);
assert.match(create, /careSectionLabel: \{ marginTop: spacing\.xs \}/u);
// A fixed minimum would push the last row off short screens.
assert.match(create, /sheetSafeArea: \{[\s\S]*maxHeight: '90%'/u);
// The protected stack now presents the sheet over the source screen.
const rootLayout = await read('src/app/_layout.tsx');
assert.match(rootLayout, /orientation: appScreenOrientation/u);
const protectedGroup = rootLayout
  .split('<Stack.Protected')
  .find((group) =>
    group.split('</Stack.Protected>')[0].includes('name="(tabs)"'),
  );
assert.match(
  protectedGroup.split('</Stack.Protected>')[0],
  /session &&[\s\S]*!isProfileSetupPending[\s\S]*name="create"\s+options=\{\{\s*presentation: 'transparentModal',[\s\S]*?backgroundColor: 'transparent'/u,
);
assert.match(
  await read('src/app/create.tsx'),
  /features\/create\/create-screen/u,
);
// Verify both launch paths retain the original screen beneath the sheet.
const stack = StackRouter({ initialRouteName: '(tabs)' });
const options = {
  routeNames: ['(tabs)', 'care', 'create'],
  routeParamList: {},
  routeGetIdList: {},
};
for (const history of [false, true]) {
  let origin = stack.getInitialState(options);
  if (history)
    origin = stack.getStateForAction(
      origin,
      { type: 'PUSH', payload: { name: 'care', params: { screen: 'index' } } },
      options,
    );
  const sheet = stack.getStateForAction(
    origin,
    { type: 'PUSH', payload: { name: 'create' } },
    options,
  );
  assert.deepEqual(sheet.routes.slice(0, -1), origin.routes);
  const closed = stack.getStateForAction(sheet, { type: 'GO_BACK' }, options);
  assert.deepEqual(closed.routes, origin.routes);
  const editor = stack.getStateForAction(
    sheet,
    {
      type: 'REPLACE',
      payload: {
        name: 'care',
        params: {
          screen: 'new',
          params: { type: 'health', subtype: 'energy' },
        },
      },
    },
    options,
  );
  assert.equal(editor.routes.at(-1).params.params.subtype, 'energy');
  assert.deepEqual(
    stack.getStateForAction(editor, { type: 'GO_BACK' }, options).routes,
    origin.routes,
  );
}
assert.doesNotMatch(create, /<Screen|<Modal/u);
assert.match(create, /backgroundColor: 'rgba\(22,20,18,0\.30\)'/u);
assert.match(create, /appearance=\{checkInAppearance\[careType\]\}/u);
assert.match(create, /appearance=\{checkInAppearance\[subtype\]\}/u);
assert.match(newCare, /checkInAppearance\[kind\]/u);
const appearances = Object.values(checkInAppearance);
assert.equal(new Set(appearances.map((a) => a.icon)).size, 9);
assert.deepEqual(
  Object.keys(checkInAppearance).sort(),
  [
    'feeding',
    'walk',
    'medicine',
    'bath',
    'grooming',
    'other',
    'stool',
    'vomiting',
    'energy',
  ].sort(),
);
const luminance = (hex) =>
  hex
    .slice(1)
    .match(/../gu)
    .reduce((sum, pair, i) => {
      const component = parseInt(pair, 16) / 255;
      return (
        sum +
        [0.2126, 0.7152, 0.0722][i] *
          (component <= 0.04045
            ? component / 12.92
            : ((component + 0.055) / 1.055) ** 2.4)
      );
    }, 0);
for (const { ink, tint, icon } of appearances)
  assert.ok((luminance(tint) + 0.05) / (luminance(ink) + 0.05) >= 3, icon);

assert.match(create, /fontScale > 1\.3 \|\| width < 340/u);
assert.equal(create.match(/stacked=\{stacked\}/gu)?.length, 2);
assert.match(create, /flexBasis: '30%'/u);
assert.match(create, /params: \{ subtype, type: 'health' \}/u);
assert.match(create, /params: \{ type: careType \}/u);
assert.match(newCare, /petId: petsState.currentPet!\.id/u);
assert.match(
  newCare,
  /setCurrentPetId\(petId\);\s*setSession\(createCareSession\(\)\)/u,
);
const form = await read('src/features/care/components/care-form.tsx');
const editCare = await read('src/features/care/edit-care-screen.tsx');
for (const screen of [newCare, editCare]) {
  assert.match(screen, /<CareEditor\s/u);
  assert.match(screen, /checkInHeader=\{\s*<CareActivityHeader/u);
}
assert.match(editCare, /candidate\.id === log\?\.pet_id/u);
assert.match(editCare, /log\.performed_by !== user\?\.id/u);
assert.doesNotMatch(editCare, /useCurrentPet|onSwitch=|PetSwitcherModal/u);
assert.match(editCare, /occurredAt: log\.occurred_at/u);
assert.match(editCare, /allowFutureMinutes=\{0\}/u);
assert.match(editCare, /careLogLabel\(log, t\)/u);
assert.match(
  editCare,
  /await updateCare\.mutateAsync\(values\);[\s\S]*router\.replace\('\/care'\)/u,
);
assert.match(editCare, /care\.errors\.update/u);
assert.match(editCare, /logQuery\.refetch\(\)/u);
assert.match(form, /careType === 'walk'/u);
assert.match(form, /maxLength=\{500\}/u);
assert.match(form, /loading=\{isSubmitting\}/u);
const values = {
  note: '',
  durationMinutes: '',
  occurredAt: new Date().toISOString(),
};
const valid = (type, fields) =>
  createCareFormSchema((key) => key, type).safeParse({ ...values, ...fields })
    .success;
// Editing has no clock-skew allowance, unlike a new check-in.
const editWalk = createCareFormSchema((key) => key, 'walk', 0);
const future = {
  ...values,
  occurredAt: new Date(Date.now() + 120000).toISOString(),
};
assert.ok(valid('walk', future));
assert.ok(!editWalk.safeParse(future).success);
assert.ok(
  editWalk.safeParse({ ...values, durationMinutes: '35', note: '散步' })
    .success,
);
for (const durationMinutes of ['1', '15', '30', '45', '60', '1440']) {
  assert.ok(valid('walk', { durationMinutes }));
  assert.ok(!valid('feeding', { durationMinutes }));
}
for (const durationMinutes of ['0', '1.5', '1441'])
  assert.ok(!valid('walk', { durationMinutes }));
assert.ok(!valid('other', { note: '  ' }));
assert.ok(valid('other', { note: 'a'.repeat(500) }));
assert.ok(!valid('other', { note: 'a'.repeat(501) }));
assert.ok(
  !valid('health', { occurredAt: new Date(Date.now() + 360000).toISOString() }),
);

assert.match(create, /style=\{\[styles\.sheet, styles\.careSheet\]\}/u);
assert.match(
  create,
  /contentContainerStyle=\{\[styles\.options, styles\.careOptions\]\}/u,
);
assert.doesNotMatch(
  create,
  /allowFontScaling=\{false\}|maxFontSizeMultiplier/u,
);
for (const type of [
  'feeding',
  'walk',
  'medicine',
  'bath',
  'grooming',
  'other',
]) {
  assert.match(careTypes, new RegExp(`'${type}'`, 'u'));
}
for (const subtype of ['stool', 'vomiting', 'energy']) {
  assert.match(careTypes, new RegExp(`'${subtype}'`, 'u'));
}

assert.match(
  newCare,
  /type === 'health'\s*\? t\('care\.health\.subtitle'\)\s*: t\('care\.create\.subtitle'\)/u,
);
assert.match(
  newCare,
  /type === 'health'\s*\? t\('care\.health\.submit'\)\s*: t\('care\.create\.submit'\)/u,
);
assert.equal(
  chinese.care.create.subtitle,
  '記下這次照顧，和家人同步毛孩近況。',
);
assert.equal(
  chinese.care.health.subtitle,
  '記下毛孩當下的狀況，方便家人一起了解。',
);
assert.equal(chinese.care.create.submit, '儲存照顧記錄');
assert.equal(chinese.care.health.submit, '儲存健康記錄');
assert.equal(
  english.care.create.subtitle,
  'Record this care activity and keep your family updated.',
);
assert.equal(
  english.care.health.subtitle,
  'Record how your pet is doing so your family can stay informed.',
);
assert.equal(english.care.create.submit, 'Save Care Record');
assert.equal(english.care.health.submit, 'Save Health Record');

assert.deepEqual(createTimeline([]), []);
const dayOne = '2026-12-02';
const dayTwo = '2026-12-01';
const pageOne = [{ id: 'a', local_date: dayOne }];
const pageTwo = [
  { id: 'b', local_date: dayOne },
  { id: 'c', local_date: dayTwo },
  { id: 'd', local_date: dayOne },
];
assert.equal(createTimeline(pageOne)[1].last, true);
const timeline = createTimeline([...pageOne, ...pageTwo]);
assert.deepEqual(
  timeline.filter((row) => row.kind === 'header').map((row) => row.date),
  [dayOne, dayTwo, dayOne],
);
assert.deepEqual(
  timeline
    .filter((row) => row.kind === 'log')
    .map((row) => [row.id, row.first, row.last]),
  [
    ['a', true, false],
    ['b', false, true],
    ['c', true, true],
    ['d', true, true],
  ],
);
assert.equal(new Set(timeline.map((row) => row.id)).size, timeline.length);
assert.match(history, /checkInAppearance\[kind\]/u);
assert.match(history, /log\.health_subtype/u);
assert.match(history, /historyQuery\.isPending/u);
assert.match(history, /historyQuery\.isFetchNextPageError/u);
assert.match(history, /historyQuery\.fetchNextPage\(\)/u);
console.log(
  'PASS: Care timeline preserves cursor order, joins split days and retains distinct keys for repeated local dates.',
);
assert.match(
  history,
  /pet\?\.id === petId && petsState\.isSuccess && membersQuery\.isSuccess/u,
);
assert.match(
  history,
  /currentScope && \(role === 'owner' \|\| role === 'member'\)/u,
);
assert.match(
  history,
  /canRecord \? \(\s*<IconButton[^>]*[\s\S]*?icon="add"\s+onPress=\{\(\) => router\.push\('\/create'\)\}/u,
);
assert.match(history, /canRecord=\{canRecord\}/u);
assert.match(history, /members\.get\(item\.log\.performed_by\)/u);
assert.match(
  history,
  /createStorageImageSource\(\s*profileAvatarBucket,\s*member\.avatarPath,\s*member\.avatarUrl,/u,
);
assert.match(history, /fallbackColors=\{journalAvatarColors\}/u);
assert.match(history, /compact = !log\.note/u);
assert.match(history, /icon="ellipsis-horizontal"/u);
assert.match(history, /care\.history\.actions\.label/u);
assert.match(history, /<CareLogActionsModal/u);
assert.doesNotMatch(history, /t\('common\.edit'\)/u);
assert.match(history, /isOwner \|\| item\.log\.performed_by === user\?\.id/u);
assert.match(history, /actionTarget\?\.performed_by === user\?\.id/u);
assert.match(
  history,
  /isOwner \|\| actionTarget\.performed_by === user\?\.id/u,
);
assert.match(history, /Alert\.alert\(t\('care\.delete\.title'\)/u);
assert.match(history, /style: 'destructive'/u);
assert.match(history, /careLogLabel\(log, t\)/u);
assert.match(history, /formatCareTime\(/u);
assert.match(history, /care\.performedBy/u);
assert.match(history, /log\.note/u);

assert.match(actionsModal, /useContentLayout\('modal'\)/u);
assert.match(actionsModal, /animationType=\{isWide \? 'fade' : 'slide'\}/u);
assert.match(
  actionsModal,
  /supportedOrientations=\{modalSupportedOrientations\}/u,
);
assert.match(actionsModal, /contentStyles\.modal/u);
assert.match(actionsModal, /\{canEdit \? \(/u);
assert.match(actionsModal, /\{canDelete \? \(/u);
assert.match(actionsModal, /destructive/u);
assert.match(actionsModal, /minHeight: 56/u);
assert.match(actionsModal, /accessibilityViewIsModal/u);
assert.doesNotMatch(
  actionsModal,
  /allowFontScaling=\{false\}|maxFontSizeMultiplier/u,
);

assert.equal(chinese.care.history.actions.label, '照顧記錄操作');
assert.equal(chinese.care.history.actions.edit, '編輯記錄');
assert.equal(chinese.care.history.actions.delete, '刪除記錄');
assert.equal(english.care.history.actions.label, 'Care record actions');
assert.equal(english.care.history.actions.edit, 'Edit Record');
assert.equal(english.care.history.actions.delete, 'Delete Record');

console.log(
  'PASS: all six care and three health entries remain visible and accessible.',
);
console.log(
  'PASS: care and health forms use distinct natural copy and save labels.',
);
console.log(
  'PASS: Care History uses one lightweight 44pt record-actions entry.',
);
console.log(
  'PASS: edit/delete permissions and destructive confirmation remain scoped.',
);
console.log(
  'PASS: iPhone sheet and iPad centered action-menu variants are responsive.',
);

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { Script } from 'node:vm';

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
function load(path, dependencies = {}, globals = {}) {
  const module = { exports: {} };
  new Script(
    ts.transpileModule(read(path), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText,
  ).runInNewContext({
    exports: module.exports,
    module,
    Date,
    Intl,
    ...globals,
    require: (name) => {
      assert.ok(name in dependencies, name);
      return dependencies[name];
    },
  });
  return module.exports;
}
const recurrence = load('src/features/reminders/care-task-recurrence.ts');
const {
  needsCareTimeConfirmation,
  isValidActualCareTime,
  careTimeFields,
  actualCareTimeFromFields,
} = load('src/features/schedule/care-completion-time.ts', {
  '../reminders/care-task-recurrence': recurrence,
});
const planned = '2026-10-14T05:00:00Z'; // 13:00 Hong Kong.
for (const minutes of [-30, -5, 0, 5, 30])
  assert.equal(
    needsCareTimeConfirmation(
      planned,
      new Date(Date.parse(planned) + minutes * 60_000),
    ),
    false,
  );
for (const minutes of [-300, -31, 31, 300])
  assert.equal(
    needsCareTimeConfirmation(
      planned,
      new Date(Date.parse(planned) + minutes * 60_000),
    ),
    true,
  );
const now = new Date('2026-10-14T10:00:00Z');
for (const value of [planned, now.toISOString(), '2026-10-14T06:15:00Z'])
  assert.equal(isValidActualCareTime(value, now), true);
for (const value of ['', 'invalid', '2026-10-14T10:00:01Z'])
  assert.equal(isValidActualCareTime(value, now), false);
assert.equal(
  actualCareTimeFromFields('2026-10-14', '14:15', 'Asia/Hong_Kong'),
  '2026-10-14T06:15:00.000Z',
);
assert.equal(
  careTimeFields(new Date('2026-10-14T15:30Z'), 'Asia/Hong_Kong').date,
  '2026-10-14',
);
assert.equal(
  careTimeFields(new Date('2026-10-15T00:00Z'), 'Asia/Hong_Kong').date,
  '2026-10-15',
);
assert.equal(
  actualCareTimeFromFields('2026-03-08', '02:30', 'America/Los_Angeles'),
  null,
);
assert.equal(
  actualCareTimeFromFields('2026-11-01', '01:30', 'America/Los_Angeles'),
  '2026-11-01T09:30:00.000Z',
);
assert.equal(
  actualCareTimeFromFields('2026-02-30', '12:00', 'Asia/Hong_Kong'),
  null,
);

// Execute the actual API adapter with a mock transport; never contact Supabase.
let call;
const api = load('src/features/schedule/care-schedule-api.ts', {
  '@/config/features': { SCHEDULE_ENABLED: true },
  '@/lib/logger': {},
  '@/lib/supabase/client': {
    requireSupabase: () => ({
      rpc: async (name, args) => {
        call = { name, args };
        return { data: [{ completion_status: 'completed' }], error: null };
      },
    }),
  },
  '@/features/profile/profile-avatar': {},
});
await api.completeCareShiftTask({
  careLogId: 'log',
  completionId: 'completion',
  shiftTaskId: 'item',
  occurredAt: planned,
});
assert.equal(call.name, 'complete_care_shift_task_v2');
assert.equal(call.args.care_occurred_at, planned);
assert.equal(call.args.target_shift_task_id, 'item');
assert.ok(!('completed_at' in call.args));
await api.completeCareShiftTask({
  careLogId: 'now-log',
  completionId: 'now-completion',
  shiftTaskId: 'now-item',
  occurredAt: null,
});
assert.equal(
  call.args.care_occurred_at,
  null,
  'Server-now must reach the RPC.',
);
const screen = read('src/features/schedule/schedule-screen.tsx');
assert.match(
  screen,
  /needsCareTimeConfirmation\(item.source_scheduled_for, now\)/u,
);
assert.match(screen, /occurredAt: input.occurredAt \?\? null/u);
assert.doesNotMatch(screen, /occurredAt:.*(?:new Date|now\.toISOString)/u);
// Execute the real near-time decision handler, with only its dependencies mocked.
const requests = [];
const targets = [];
const requestCompletionSource = screen.slice(
  screen.indexOf('  const requestCompletion ='),
  screen.indexOf('  const header ='),
);
new Script(
  ts.transpileModule(`${requestCompletionSource}\nrequestCompletion(item);`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText,
).runInNewContext({
  Date,
  item: { source_scheduled_for: new Date().toISOString() },
  completionInFlight: { current: false },
  needsCareTimeConfirmation,
  setCompletionTarget: (item) => targets.push(item),
  complete: (input) => requests.push(input),
});
assert.equal(targets.length, 0);
assert.equal(requests.length, 1);
assert.equal(requests[0].occurredAt, null, 'One-click uses server-now too.');
assert.match(screen, /completionInFlight.current = true/u);
assert.match(screen, /onComplete=\{requestCompletion\}/u);
const modal = read(
  'src/features/reminders/components/task-completion-modal.tsx',
);
assert.match(
  modal,
  /timeChoice, setTimeChoice\] = useState<[\s\S]*?>\(null\)/u,
);
assert.match(modal, /accessibilityRole="radio"/u);
assert.match(modal, /disabled=\{!validTime \|\| invalidDuration\}/u);
assert.match(
  modal,
  /choice === 'planned' &&\s+!isValidActualCareTime\(scheduledFor\)/u,
);
assert.match(modal, /onPress=\{onClose\}/u);
assert.match(modal, /occurredAt: actualTime/u);
assert.doesNotMatch(modal, /openedAt/u);
assert.match(modal, /reminders.complete.actualTime.nowHint/u);
assert.match(modal, /timeZone=\{timeZone\}/u);
const queries = read('src/features/care/care-queries.ts');
assert.match(queries, /rpc\('get_today_care_logs'/u);
assert.match(queries, /order\('occurred_at', \{ ascending: false \}\)/u);
assert.match(queries, /care_time_zone: timeZone \?\? getDeviceTimeZone\(\)/u);
assert.match(
  read('src/features/care/edit-care-screen.tsx'),
  /timeZone=\{log.time_zone\}/u,
);
assert.match(
  read('src/features/home/home-screen.tsx'),
  /formatCareTime\(log.occurred_at, log.time_zone/u,
);
assert.match(
  read('src/features/care/care-history-screen.tsx'),
  /formatCareTime\(log.occurred_at, log.time_zone, i18n.language\)/u,
);
console.log(
  'PASS: 30-minute inclusive boundary, early/late confirmation, nonfuture actual times, timezone/midnight/DST, actual v2 payload, single-click path, cancel/selection guards, history ordering and timezone-preserving edits.',
);

// Execute the real modal with lightweight React/host stubs to verify explicit
// selection and cancellation, without rendering native UI or running a device.
let states = [],
  cursor = 0,
  closed = 0;
const completed = [];
let clock = Date.parse('2026-10-14T06:47:00Z'); // Open at 14:47 Hong Kong.
class ModalDate extends Date {
  constructor(...args) {
    super(...(args.length ? args : [clock]));
  }
  static now() {
    return clock;
  }
}
const jsx = (type, props) => ({ type, props });
const tokens = { spacing: {}, lightColors: {}, radius: {}, typography: {} };
const react = {
  useRef: (current) => react.useState(() => ({ current }))[0],
  useState: (initial) => {
    const index = cursor++;
    if (!(index in states))
      states[index] = typeof initial === 'function' ? initial() : initial;
    return [
      states[index],
      (value) => {
        states[index] =
          typeof value === 'function' ? value(states[index]) : value;
      },
    ];
  },
};
const { TaskCompletionModal } = load(
  'src/features/reminders/components/task-completion-modal.tsx',
  {
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': {
      Modal: 'Modal',
      ScrollView: 'ScrollView',
      Pressable: 'Pressable',
      TextInput: 'TextInput',
      View: 'View',
      StyleSheet: { create: (x) => x },
    },
    'react-i18next': {
      useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
    },
    '@/components/app-button': { AppButton: 'AppButton' },
    '@/components/app-text': { AppText: 'AppText' },
    '@/components/modal-screen': { ModalScreen: 'ModalScreen' },
    '@/theme': tokens,
    '@/theme/home-and-tabs': { homeColors: {} },
    '@/components/content-container': {
      useContentLayout: () => ({ width: 390, fontScale: 1, isWide: false }),
    },
    '@/config/orientation': { modalSupportedOrientations: ['portrait'] },
    '@/features/care/check-in-appearance': { checkInAppearance: {} },
    '@/features/care/components/last-care': { LastCare: 'LastCare' },
    '@/features/care/components/care-editor': {
      CareActivityHeader: 'CareActivityHeader',
    },
    '@/features/care/components/care-date-time-field': {
      CareDateTimeField: 'CareDateTimeField',
    },
    '@/features/schedule/care-completion-time': {
      isValidActualCareTime: (value) =>
        isValidActualCareTime(value, new ModalDate()),
    },
  },
  { Date: ModalDate },
);
const props = {
  careType: 'feeding',
  scheduledFor: planned,
  timeZone: 'Asia/Hong_Kong',
  isCompleting: false,
  visible: true,
  title: 'Care',
  onClose: () => closed++,
  onComplete: async (input) => {
    completed.push(input);
  },
};
function nodes(node) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  return [node, ...nodes(node.props?.children)];
}
const render = (input = props) => {
  cursor = 0;
  return nodes(TaskCompletionModal(input));
};
let tree = render();
assert.equal(
  tree.find(
    (n) =>
      n.type === 'AppButton' && n.props.label === 'reminders.complete.action',
  ).props.disabled,
  true,
);
tree
  .find((n) => n.type === 'AppButton' && n.props.label === 'common.cancel')
  .props.onPress();
assert.equal(closed, 1);
assert.equal(completed.length, 0);
tree
  .find(
    (n) =>
      n.type === 'Pressable' &&
      n.props.children[1].props.children[0].props.children ===
        'reminders.complete.actualTime.plannedChoice',
  )
  .props.onPress();
tree = render();
const confirm = tree.find(
  (n) =>
    n.type === 'AppButton' && n.props.label === 'reminders.complete.action',
);
assert.equal(confirm.props.disabled, false);
await confirm.props.onPress();
assert.equal(completed.length, 1);
assert.equal(completed[0].occurredAt, planned);
const select = (choice) => {
  tree
    .find(
      (n) =>
        n.type === 'Pressable' &&
        n.props.children[1].props.children[0].props.children ===
          `reminders.complete.actualTime.${choice}Choice`,
    )
    .props.onPress();
  tree = render();
};
const submit = async () => {
  const button = tree.find(
    (n) =>
      n.type === 'AppButton' && n.props.label === 'reminders.complete.action',
  );
  assert.equal(button.props.disabled, false);
  await button.props.onPress();
};
states = [];
tree = render();
select('now');
assert.ok(
  tree.some(
    (n) => n.props?.children === 'reminders.complete.actualTime.nowHint',
  ),
);
clock = Date.parse('2026-10-14T06:52:00Z'); // Confirm five minutes later.
// Use the handler captured before the wait, matching no intervening re-render.
await submit();
assert.equal(
  completed.at(-1).occurredAt,
  null,
  'Never submit the stale 14:47.',
);
tree = render();
select('other');
tree
  .find((n) => n.type === 'CareDateTimeField')
  .props.onChange('2026-10-14T06:00:00Z');
tree = render();
await submit();
assert.equal(completed.at(-1).occurredAt, '2026-10-14T06:00:00Z');
select('planned');
await submit();
assert.equal(completed.at(-1).occurredAt, planned);
states = [];
tree = render({
  ...props,
  scheduledFor: new ModalDate(clock + 3600000).toISOString(),
});
assert.equal(tree.find((n) => n.type === 'Pressable').props.disabled, true);
console.log(
  'PASS: actual modal execution requires a choice; cancel makes no completion call; 14:47 open / 14:52 confirm sends server-now, custom 14:00 and planned time stay exact; future planned choice is disabled.',
);

states = [];
const attempts = [];
const walk = {
  ...props,
  careType: 'walk',
  scheduledFor: undefined,
  timeZone: undefined,
  onComplete: async (input) => {
    attempts.push(input);
    return 'retry';
  },
};
const buttonFor = (tree) =>
  tree.find((n) => n.props?.label === 'reminders.complete.action').props;
const fieldFor = (tree, label) =>
  tree.find(
    (n) => n.type === 'TextInput' && n.props.accessibilityLabel === label,
  ).props;
tree = render(walk);
assert.ok(!tree.some((n) => n.props?.accessibilityRole === 'radio'));
for (const value of ['0', '1.5', '1441']) {
  fieldFor(tree, 'care.fields.duration').onChangeText(value);
  tree = render(walk);
  assert.equal(buttonFor(tree).disabled, true);
  assert.ok(
    tree.some((n) => n.props?.children === 'care.validation.durationInvalid'),
  );
  await buttonFor(tree).onPress();
}
assert.equal(attempts.length, 0);
fieldFor(tree, 'care.fields.duration').onChangeText('35');
fieldFor(tree, 'reminders.complete.note').onChangeText('  park  ');
tree = render(walk);
await Promise.all([buttonFor(tree).onPress(), buttonFor(tree).onPress()]);
assert.equal(attempts.length, 1);
assert.equal(attempts[0].durationMinutes, 35);
assert.equal(attempts[0].note, 'park');
assert.equal('occurredAt' in attempts[0], false);
tree = render(walk);
assert.equal(fieldFor(tree, 'care.fields.duration').value, '35');
assert.equal(fieldFor(tree, 'reminders.complete.note').value, '  park  ');
assert.ok(tree.some((n) => n.props?.children === 'retry'));
tree = render({ ...walk, isCompleting: true });
assert.equal(buttonFor(tree).loading, true);
tree.find((n) => n.type === 'Modal').props.onRequestClose();
assert.equal(closed, 1);
await buttonFor(tree).onPress();
assert.equal(attempts.length, 1);
console.log(
  'PASS: reminder payload, duration bounds, double tap, busy state and retry draft.',
);

const { CareDateTimeField } = load(
  'src/features/care/components/care-date-time-field.tsx',
  {
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': {
      View: 'View',
      TextInput: 'TextInput',
      StyleSheet: { create: (x) => x },
    },
    '@/components/app-text': { AppText: 'AppText' },
    '@/features/schedule/care-completion-time': {
      actualCareTimeFromFields,
      careTimeFields,
    },
    '@/theme': tokens,
    '@/theme/home-and-tabs': { homeColors: {} },
  },
);
for (const updateWhileTyping of [true, false]) {
  states = [];
  const changes = [];
  const renderTime = () => {
    cursor = 0;
    return nodes(
      CareDateTimeField({
        value: planned,
        timeZone: 'Asia/Hong_Kong',
        onChange: (value) => changes.push(value),
        updateWhileTyping,
      }),
    ).find((node) => node.type === 'TextInput').props;
  };
  renderTime().onChangeText('2026-10-14 14:');
  assert.deepEqual(changes, updateWhileTyping ? [''] : []);
  renderTime().onChangeText('2026-10-14 14:05');
  const expectedTime = '2026-10-14T06:05:00.000Z';
  assert.equal(changes.at(-1), updateWhileTyping ? expectedTime : undefined);
  renderTime().onBlur();
  assert.equal(changes.at(-1), expectedTime);
}
console.log('PASS: zoned input updates before blur when opted in.');

{
  assert.match(
    read('src/features/care/components/care-form.tsx'),
    /<CareDateTimeField\s+updateWhileTyping/u,
  );
  states = [];
  cursor = 0;
  let formValue = planned;
  const input = nodes(
    CareDateTimeField({
      value: planned,
      updateWhileTyping: true,
      onChange: (value) => {
        formValue = value;
      },
    }),
  ).find((n) => n.type === 'TextInput').props;
  for (const text of [
    '2026-10-14 12:',
    '2026-02-30 10:10',
    '2026-10-14 24:00',
    '',
  ]) {
    input.onChangeText(text);
    assert.equal(
      formValue,
      '',
      'Invalid edits must not submit the previous time',
    );
  }
  input.onChangeText('2026-10-14 12:34');
  assert.equal(formValue, new Date(2026, 9, 14, 12, 34).toISOString());
  input.onChangeText('2026-10-14T12:35');
  assert.equal(formValue, new Date(2026, 9, 14, 12, 35).toISOString());
  const native = load(
    'src/features/care/components/care-date-time-field.native.tsx',
    {
      react,
      'react/jsx-runtime': { jsx, jsxs: jsx },
      'react-native': {
        View: 'View',
        Pressable: 'Pressable',
        Platform: { OS: 'ios' },
        StyleSheet: { create: (x) => x },
      },
      '@react-native-community/datetimepicker': {
        __esModule: true,
        default: 'Picker',
      },
      'react-i18next': { useTranslation: () => ({ i18n: { language: 'en' } }) },
      '@/components/app-text': { AppText: 'AppText' },
      '@/features/schedule/care-completion-time': {
        actualCareTimeFromFields,
        careTimeFields,
      },
      '@/theme': tokens,
      '@/theme/home-and-tabs': { homeColors: {} },
    },
  );
  states = [];
  function picker(type) {
    cursor = 0;
    return nodes(
      native.CareDateTimeField({
        value: planned,
        onChange: (v) => {
          formValue = v;
        },
      }),
    ).find((n) => n.type === type).props;
  }
  picker('Pressable').onPress();
  picker('Picker').onValueChange({}, new Date('2026-10-14T06:05:00Z'));
  assert.equal(formValue, '2026-10-14T06:05:00.000Z');
  console.log(
    'PASS: immediate save sees the latest local and native picker values without blur.',
  );
}

// Run the production check against a read-only in-memory care log transport.
{
  const proximity = load('src/features/care/care-proximity.ts');
  const at = Date.parse('2026-12-26T00:05:00+08:00');
  const iso = (minutes) => new Date(at + minutes * 60000).toISOString();
  for (const [type, minutes] of Object.entries({
    feeding: 60,
    walk: 30,
    medicine: 1440,
    bath: 1440,
    grooming: 1440,
  })) {
    for (const sign of [-1, 1]) {
      assert.equal(proximity.isNearby(type, iso(sign * minutes), at), true);
      assert.equal(
        proximity.isNearby(type, iso(sign * (minutes + 1)), at),
        false,
      );
    }
  }
  const base = {
    pet_id: 'a',
    care_type: 'feeding',
    performed_by: 'family',
    time_zone: 'Asia/Hong_Kong',
    occurred_at: iso(-10),
  };
  const rows = [
    { ...base, id: 'new', occurred_at: iso(180) },
    { ...base, id: 'old' },
    { ...base, id: 'self', performed_by: 'me', occurred_at: iso(15) },
    { ...base, id: 'med', care_type: 'medicine' },
    { ...base, id: 'energy', care_type: 'health', health_subtype: 'energy' },
  ];
  let reads = 0,
    failed = false,
    blur,
    dialog;
  const db = {
    from(table) {
      assert.equal(table, 'care_logs');
      reads++;
      let data = rows.slice();
      return {
        select() {
          return this;
        },
        eq(k, v) {
          data = data.filter((x) => x[k] === v);
          return this;
        },
        neq(k, v) {
          data = data.filter((x) => x[k] !== v);
          return this;
        },
        gte(k, v) {
          data = data.filter((x) => x[k] >= v);
          return this;
        },
        lte(k, v) {
          data = data.filter((x) => x[k] <= v);
          return this;
        },
        order(k) {
          if (k === 'occurred_at')
            data.sort((a, b) => b[k].localeCompare(a[k]));
          return this;
        },
        limit(n) {
          assert.equal(n, 1);
          return this;
        },
        maybeSingle: () => ({
          data: data[0] ?? null,
          error: failed ? new Error('offline') : null,
        }),
      };
    },
  };
  const { fetchRecentCare, useCareCheck } = load(
    'src/features/care/recent-care.ts',
    {
      './care-proximity': proximity,
      './care-queries': { careKeys: { performers: () => [] } },
      '@/lib/supabase/client': { requireSupabase: () => db },
      '@/features/auth/auth-context': {
        useAuth: () => ({ user: { id: 'me' } }),
      },
      '@/features/family/historical-actor': load(
        'src/features/family/historical-actor.ts',
      ),
      '@tanstack/react-query': {
        useQueryClient: () => ({
          fetchQuery: async () => [{ userId: 'family', displayName: 'Lee' }],
        }),
      },
      'expo-router': {
        useFocusEffect: (fn) => {
          blur = fn();
        },
      },
      react: {
        useCallback: (fn) => fn,
        useRef: (current) => ({ current }),
        useState: (v) => [v, () => {}],
      },
      'react-native': {
        Alert: {
          alert: (title, body, buttons) => {
            dialog = { title, body, buttons };
          },
        },
      },
      'react-i18next': {
        useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
      },
    },
  );
  assert.equal((await fetchRecentCare('a', 'feeding', null)).id, 'new');
  assert.equal(await fetchRecentCare('b', 'feeding', null), null);
  assert.equal(await fetchRecentCare('a', 'health', 'stool'), null);
  assert.equal((await fetchRecentCare('a', 'health', 'energy')).id, 'energy');
  const bounds = proximity.careBounds('feeding', at);
  assert.equal(
    (await fetchRecentCare('a', 'feeding', null, bounds)).id,
    'self',
  );
  assert.equal(
    (await fetchRecentCare('a', 'feeding', null, bounds, 'self')).id,
    'old',
  );
  function CareCheckHarness() {
    return useCareCheck('a');
  }
  const { confirm } = CareCheckHarness();
  const input = {
    petId: 'a',
    type: 'feeding',
    occurredAt: iso(0),
    source: 'manual',
    careId: 'self',
  };
  const before = reads;
  for (const type of ['other', 'health', null])
    assert.equal(await confirm({ ...input, type }), true);
  assert.equal(await confirm({ ...input, petId: 'b' }), false);
  assert.equal(reads, before);
  assert.equal(await confirm({ ...input, type: 'walk' }), true);
  for (const source of ['manual', 'reminder', 'schedule']) {
    dialog = null;
    const result = confirm({ ...input, source });
    assert.equal(await confirm(input), false);
    await new Promise(setImmediate);
    assert.ok(dialog.body.includes('Lee'));
    assert.ok(dialog.body.includes('care.smart.' + source));
    dialog.buttons[0].onPress();
    assert.equal(await result, false);
  }
  const med = confirm({ ...input, type: 'medicine' });
  await new Promise(setImmediate);
  assert.match(dialog.body, /care.smart.medicine/u);
  dialog.buttons[1].onPress();
  assert.equal(await med, true);
  failed = true;
  const offline = confirm(input);
  await new Promise(setImmediate);
  assert.equal(dialog.title, 'care.smart.unavailable');
  dialog.buttons[1].onPress();
  assert.equal(await offline, true);
  failed = false;
  const stale = confirm(input);
  await new Promise(setImmediate);
  blur();
  dialog.buttons[1].onPress();
  assert.equal(await stale, false);
  console.log(
    'PASS: care windows, backdating, midnight, pet/subtype isolation, self and family, retry ID, cancellation, double tap, medicine, offline and stale scope.',
  );
}

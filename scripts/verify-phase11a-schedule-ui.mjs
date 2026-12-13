import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

import {
  addCalendarDays,
  buildCalendarMonth,
  formatCalendarDate,
  formatScheduleDayHeading,
  getCalendarMonthRange,
  getLocalDateInTimeZone,
  getSixWeekCalendarRange,
  parseCalendarDate,
  shiftCalendarDateByMonth,
  shiftCalendarMonth,
} from '../src/features/schedule/calendar-date.ts';
import { getUserAvatarInitial } from '../src/components/avatar-initial.ts';
import { getScheduleAssigneeOptions } from '../src/features/schedule/schedule-assignee-options.ts';
const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const modelSource = await read('src/features/schedule/care-schedule-model.ts');
const calendarModuleUrl = new URL(
  '../src/features/schedule/calendar-date.ts',
  import.meta.url,
).href;
const transpiledModel = ts
  .transpileModule(modelSource, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  })
  .outputText.replace("'./calendar-date'", `'${calendarModuleUrl}'`);
const {
  canCompleteCareScheduleItem,
  canManageCareShift,
  groupCareScheduleByAssignee,
  groupCareScheduleByShift,
  isCareScheduleItemMutable,
  scheduleItemsByDate,
  selectCurrentCareScheduleItems,
  shouldExpandScheduleGroup,
  summarizeScheduleDay,
  truncateCareScheduleGroups,
} = await import(
  `data:text/javascript;base64,${Buffer.from(transpiledModel).toString('base64')}`
);

function scheduleItem(overrides = {}) {
  return {
    assignee_avatar_path: null,
    assignee_avatar_url: null,
    assignee_display_name: 'Member B',
    assignee_user_id: 'member-b',
    care_log_id: null,
    care_task_id: 'task-1',
    claimed_at: null,
    completed_at: null,
    completed_by: null,
    completer_display_name: null,
    completion_id: null,
    local_date: '2026-09-08',
    pet_id: 'pet-1',
    shift_canceled_at: null,
    shift_id: 'shift-1',
    shift_note: null,
    shift_status: 'scheduled',
    shift_task_canceled_at: null,
    shift_task_id: 'shift-task-1',
    shift_task_status: 'scheduled',
    source_scheduled_for: '2026-09-08T00:00:00.000Z',
    split_from_shift_id: null,
    task_care_type: 'feeding',
    task_note: null,
    task_time_zone: 'Asia/Hong_Kong',
    task_title: 'Breakfast',
    ...overrides,
  };
}

const leapGrid = buildCalendarMonth('2024-02-14');
assert.equal(
  leapGrid.filter((cell) => cell.inMonth).at(-1)?.date,
  '2024-02-29',
);
assert.equal(
  buildCalendarMonth('2023-02-14')
    .filter((cell) => cell.inMonth)
    .at(-1)?.date,
  '2023-02-28',
);
assert.equal(buildCalendarMonth('2026-11-01')[0]?.date, '2026-11-01');
assert.equal(buildCalendarMonth('2026-06-01')[1]?.date, '2026-06-01');
for (const [month, weeks] of [
  ['2026-02-01', 4],
  ['2024-02-01', 5],
  ['2026-05-01', 6],
]) {
  const cells = buildCalendarMonth(month);
  assert.equal(cells.length, weeks * 7);
  assert.ok(cells.slice(-7).some((cell) => cell.inMonth));
  const range = getSixWeekCalendarRange(month);
  assert.equal(range.start, cells[0].date);
  assert.equal(range.end, addCalendarDays(range.start, 42));
  assert.deepEqual(
    buildCalendarMonth(month, { fixedSixWeeks: true }).slice(0, cells.length),
    cells,
  );
}
for (const [locale, labels] of [
  ['en', { today: 'Today', yesterday: 'Yesterday' }],
  ['zh-HK', { today: '今天', yesterday: '昨天' }],
]) {
  const heading = (day) =>
    formatScheduleDayHeading(day, '2027-01-01', locale, labels);
  const weekday = (day) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: 'UTC',
      weekday: 'short',
    }).format(new Date(day + 'T00:00:00Z'));
  assert.equal(
    heading('2027-01-01'),
    labels.today + ' · ' + weekday('2027-01-01'),
  );
  assert.equal(
    heading('2026-12-31'),
    labels.yesterday + ' · ' + weekday('2026-12-31'),
  );
  assert.ok(heading('2024-02-29').includes(weekday('2024-02-29')));
  assert.match(heading('2024-02-29'), /29/u);
  assert.doesNotMatch(heading('2024-02-29'), /2024/u);
}
assert.equal(buildCalendarMonth('2026-05-01').length, 42);
assert.equal(getSixWeekCalendarRange('2026-09-08').end, '2026-10-11');
assert.deepEqual(getCalendarMonthRange('2026-12-20'), {
  end: '2027-01-01',
  start: '2026-12-01',
});
assert.equal(shiftCalendarMonth('2026-12-01', 1), '2027-01-01');
assert.equal(shiftCalendarDateByMonth('2026-09-14', 1), '2026-10-14');
assert.equal(shiftCalendarDateByMonth('2024-01-31', 1), '2024-02-29');
assert.equal(shiftCalendarDateByMonth('2023-03-31', -1), '2023-02-28');
assert.equal(
  [1, 1, -1, 1, -1, -1].reduce(shiftCalendarDateByMonth, '2026-09-14'),
  '2026-09-14',
);
assert.equal(addCalendarDays('2024-02-28', 1), '2024-02-29');
assert.equal(parseCalendarDate('2026-02-29'), null);
assert.equal(formatCalendarDate('2026-09-11', 'zh-HK'), '2026年9月11日');
assert.equal(formatCalendarDate('2026-09-11', 'en'), 'Sep 11, 2026');
assert.equal(
  getLocalDateInTimeZone('2026-09-07T16:30:00.000Z', 'Asia/Hong_Kong'),
  '2026-09-08',
);
console.log(
  'PASS: leap year, month boundaries, localized headings, 4–6 week grids, 42-day query range, and date-only math.',
);

const assigneeMembers = Array.from({ length: 10 }, (_, index) => ({
  avatarUrl: index === 0 ? 'https://example.test/avatar.jpg' : null,
  displayName:
    index === 9
      ? 'A very long family member name that must remain on one line'
      : `Member ${index + 1}`,
  role: index === 0 ? 'owner' : 'member',
  userId: index === 0 ? 'owner-a' : `member-${index}`,
}));
for (const count of [1, 5, 10]) {
  const ownerOptions = getScheduleAssigneeOptions(
    assigneeMembers.slice(0, count),
    'owner',
    'owner-a',
  );
  assert.equal(ownerOptions.length, count + 1);
  assert.equal(ownerOptions[0]?.userId, null);
}
const memberOptions = getScheduleAssigneeOptions(
  assigneeMembers,
  'member',
  'member-4',
);
assert.deepEqual(
  memberOptions.map((option) => option.userId),
  ['member-4'],
);
assert(
  getScheduleAssigneeOptions(assigneeMembers, 'owner', 'owner-a').some(
    (option) => option.userId === 'member-4',
  ),
);
assert.equal(
  getScheduleAssigneeOptions(assigneeMembers, 'viewer', 'member-4').length,
  0,
);
assert.equal(
  getScheduleAssigneeOptions(assigneeMembers, 'owner', 'owner-a').at(-1)
    ?.displayName,
  'A very long family member name that must remain on one line',
);
console.log(
  'PASS: assignee options cover 1, 5, and 10 members, long names, and role-safe choices.',
);

assert.equal(getUserAvatarInitial(' Simulator Member '), 'S');
assert.equal(getUserAvatarInitial('jamie'), 'J');
assert.equal(getUserAvatarInitial('Alex'), 'A');
assert.equal(getUserAvatarInitial(' 家明'), '家');
assert.equal(getUserAvatarInitial(''), '?');
assert.equal(getUserAvatarInitial('   '), '?');
assert.equal(getUserAvatarInitial(null), '?');
console.log(
  'PASS: shared user avatar initials cover English, Chinese, and empty names.',
);

const groupedInput = [
  scheduleItem(),
  scheduleItem({
    care_task_id: 'task-2',
    shift_task_id: 'shift-task-2',
    source_scheduled_for: '2026-09-08T04:30:00.000Z',
    task_title: 'Walk',
  }),
  scheduleItem({
    assignee_display_name: 'Member C',
    assignee_user_id: 'member-c',
    shift_id: 'shift-2',
    shift_task_id: 'shift-task-3',
  }),
  scheduleItem({
    assignee_display_name: null,
    assignee_user_id: null,
    shift_id: 'shift-3',
    shift_task_id: 'shift-task-4',
  }),
];
const shifts = groupCareScheduleByShift(groupedInput);
assert.equal(shifts.length, 3);
assert.equal(shifts[0]?.items.length, 2);
assert.equal(scheduleItemsByDate(groupedInput)['2026-09-08']?.length, 4);
assert.deepEqual(summarizeScheduleDay(groupedInput), {
  completedCount: 0,
  itemCount: 4,
  members: [
    {
      avatarPath: null,
      avatarUrl: null,
      displayName: 'Member B',
      userId: 'member-b',
    },
    {
      avatarPath: null,
      avatarUrl: null,
      displayName: 'Member C',
      userId: 'member-c',
    },
  ],
  memberIds: ['member-b', 'member-c'],
  unassignedCount: 1,
});
const markerSummary = summarizeScheduleDay([
  scheduleItem(),
  scheduleItem({ shift_task_id: 'duplicate-member-task' }),
  scheduleItem({
    assignee_display_name: 'Member C',
    assignee_user_id: 'member-c',
    shift_id: 'shift-c',
    shift_task_id: 'member-c-task',
  }),
  scheduleItem({
    assignee_display_name: 'Member D',
    assignee_user_id: 'member-d',
    shift_id: 'shift-d',
    shift_task_id: 'member-d-task',
  }),
  scheduleItem({
    assignee_display_name: null,
    assignee_user_id: null,
    shift_id: 'shift-unassigned',
    shift_task_id: 'unassigned-task',
  }),
]);
assert.deepEqual(
  markerSummary.members.map((member) => member.userId),
  ['member-b', 'member-c', 'member-d'],
);
assert.equal(markerSummary.unassignedCount, 1);

const assigneeGroups = groupCareScheduleByAssignee(
  groupCareScheduleByShift([
    ...groupedInput,
    scheduleItem({
      care_task_id: 'task-5',
      shift_id: 'shift-4',
      shift_task_id: 'shift-task-5',
    }),
    scheduleItem({
      assignee_display_name: 'Member Complete',
      assignee_user_id: 'member-complete',
      completed_at: '2026-09-08T01:00:00.000Z',
      completed_by: 'member-complete',
      completion_id: 'completion-1',
      shift_id: 'shift-complete',
      shift_task_id: 'shift-task-complete',
    }),
    scheduleItem({
      assignee_display_name: 'Member Canceled',
      assignee_user_id: 'member-canceled',
      shift_canceled_at: '2026-09-07T00:00:00.000Z',
      shift_id: 'shift-canceled',
      shift_status: 'canceled',
      shift_task_canceled_at: '2026-09-07T00:00:00.000Z',
      shift_task_id: 'shift-task-canceled',
      shift_task_status: 'canceled',
    }),
  ]),
);
assert.equal(
  assigneeGroups.filter((group) => group.key === 'member-b').length,
  1,
);
assert.equal(
  assigneeGroups.find((group) => group.key === 'member-b')?.items.length,
  3,
);
const homeSummary = truncateCareScheduleGroups(assigneeGroups, 4);
assert.equal(
  homeSummary.visibleGroups.reduce(
    (total, group) => total + group.items.length,
    0,
  ),
  4,
);
assert.equal(homeSummary.hiddenCount, 3);
assert.equal(
  shouldExpandScheduleGroup(
    assigneeGroups.find((group) => group.key === 'member-complete'),
  ),
  false,
);
assert.equal(
  shouldExpandScheduleGroup(
    assigneeGroups.find((group) => group.key === 'member-canceled'),
  ),
  false,
);
assert.equal(
  shouldExpandScheduleGroup(
    assigneeGroups.find((group) => group.key === 'unassigned'),
  ),
  true,
);
assert.equal(
  shouldExpandScheduleGroup(
    assigneeGroups.find((group) => group.key === 'member-b'),
  ),
  true,
);

const completedJason = scheduleItem({
  assignee_display_name: 'Jason',
  assignee_user_id: 'jason',
  completion_id: 'jason-completion',
  shift_id: 'jason-shift',
});
const canceledAgnes = scheduleItem({
  assignee_display_name: 'Agnes',
  assignee_user_id: 'agnes',
  shift_id: 'agnes-shift',
  shift_status: 'canceled',
  shift_task_id: 'agnes-task',
});
const canceledJason = scheduleItem({
  assignee_display_name: 'Jason',
  assignee_user_id: 'jason',
  shift_id: 'jason-shift',
  shift_task_id: 'jason-canceled-task',
  shift_task_status: 'canceled',
});
const futureJason = scheduleItem({
  ...completedJason,
  completion_id: null,
  local_date: '2099-09-22',
  source_scheduled_for: '2099-09-22T05:00:00Z',
});
const canceledUnassigned = scheduleItem({
  assignee_user_id: null,
  shift_task_status: 'canceled',
});
for (const { label, history, expected, completedCount } of [
  {
    label: 'completed Jason plus canceled Agnes',
    history: [completedJason, canceledAgnes],
    expected: [completedJason],
    completedCount: 1,
  },
  {
    label: 'mixed completed/canceled items within one Jason shift',
    history: [completedJason, canceledJason],
    expected: [completedJason],
    completedCount: 1,
  },
  {
    label: 'all-canceled day including unassigned and completed history',
    history: [
      canceledAgnes,
      canceledUnassigned,
      { ...completedJason, shift_task_status: 'canceled' },
    ],
    expected: [],
    completedCount: 0,
  },
  {
    label: 'completed result remains visible',
    history: [completedJason],
    expected: [completedJason],
    completedCount: 1,
  },
  {
    label: 'future pending schedule remains visible',
    history: [futureJason],
    expected: [futureJason],
    completedCount: 0,
  },
]) {
  const historySnapshot = structuredClone(history);
  const current = selectCurrentCareScheduleItems(history);
  assert.deepEqual(current, expected, label);
  const summary = summarizeScheduleDay(history);
  assert.equal(summary.itemCount, expected.length, label);
  assert.equal(summary.completedCount, completedCount, label);
  assert.equal(summary.unassignedCount, 0, label);
  assert.deepEqual(summary.memberIds, expected.length ? ['jason'] : [], label);
  assert.deepEqual(
    summary.members.map((member) => member.userId),
    summary.memberIds,
    label,
  );
  const groups = groupCareScheduleByAssignee(groupCareScheduleByShift(current));
  assert.deepEqual(
    groups.map((group) => group.key),
    summary.memberIds,
    label,
  );
  assert.equal(groups[0]?.items.length ?? 0, expected.length, label);
  assert.equal(groups[0]?.completedCount ?? 0, completedCount, label);
  assert.equal(
    groups[0]?.pendingCount ?? 0,
    expected.length - completedCount,
    label,
  );
  assert.equal(groups[0]?.canceledCount ?? 0, 0, label);
  const home = truncateCareScheduleGroups(groups, 4);
  assert.equal(home.hiddenCount, 0, label);
  assert.equal(home.visibleGroups.length, groups.length, label);
  assert.deepEqual(
    history,
    historySnapshot,
    'presentation must retain history',
  );
  assert.equal(
    groupCareScheduleByShift(history).flatMap((group) => group.items).length,
    history.length,
    'raw shift grouping must still expose every historical item',
  );
}
console.log(
  'PASS: canceled shifts/tasks cannot contribute current calendar avatars, counts, groups, or Home rows; mixed/completed/future schedules remain visible and raw history stays intact.',
);
const shift = shifts[0];
assert(shift);
assert.equal(canManageCareShift(shift, 'owner', 'owner-a'), true);
assert.equal(canManageCareShift(shift, 'member', 'member-b'), true);
assert.equal(canManageCareShift(shift, 'member', 'member-c'), false);
assert.equal(canManageCareShift(shift, 'viewer', 'member-b'), false);
assert.equal(
  isCareScheduleItemMutable(scheduleItem(), new Date('2026-09-07T20:00:00Z')),
  true,
);
assert.equal(
  canCompleteCareScheduleItem(scheduleItem(), new Date('2026-09-08T00:01:00Z')),
  true,
);
assert.equal(
  canCompleteCareScheduleItem(
    scheduleItem({ shift_task_status: 'canceled' }),
    new Date('2026-09-08T00:01:00Z'),
  ),
  false,
);
console.log(
  'PASS: Avatar deduplication, assignee grouping, truncation, defaults, and permissions.',
);

const [
  packageJson,
  avatar,
  rootLayout,
  homeScreen,
  homeSchedule,
  calendar,
  scheduleScreen,
  assigneeGroup,
  assigneeSelector,
  assigneeOptions,
  scheduleDateField,
  occurrencePicker,
  newScreen,
  editScreen,
  queries,
  scheduleApi,
  featureFlags,
  backendTarget,
  enText,
  zhText,
] = await Promise.all([
  read('package.json'),
  read('src/components/avatar.tsx'),
  read('src/app/_layout.tsx'),
  read('src/features/home/home-screen.tsx'),
  read('src/features/schedule/components/home-schedule-card.tsx'),
  read('src/features/schedule/components/schedule-month-calendar.tsx'),
  read('src/features/schedule/schedule-screen.tsx'),
  read('src/features/schedule/components/schedule-assignee-group.tsx'),
  read('src/features/schedule/components/schedule-assignee-selector.tsx'),
  read('src/features/schedule/schedule-assignee-options.ts'),
  read('src/features/schedule/components/schedule-date-field.native.tsx'),
  read('src/features/schedule/components/care-task-occurrence-picker.tsx'),
  read('src/features/schedule/new-schedule-screen.tsx'),
  read('src/features/schedule/edit-schedule-screen.tsx'),
  read('src/features/schedule/care-schedule-queries.ts'),
  read('src/features/schedule/care-schedule-api.ts'),
  read('src/config/features.ts'),
  read('src/config/backend-target.ts'),
  read('src/i18n/locales/en.json'),
  read('src/i18n/locales/zh-HK.json'),
]);

const packageData = JSON.parse(packageJson);
assert.equal(
  packageData.scripts['verify:phase11a-schedule-ui'],
  'node --experimental-strip-types scripts/verify-phase11a-schedule-ui.mjs',
);
assert(avatar.includes('source && sourceKey !== failedSourceKey'));
assert(avatar.includes('setFailedSourceKey(sourceKey)'));
assert(avatar.includes('getUserAvatarInitial(name)'));
assert(!avatar.includes('name="paw"'));
assert(
  !Object.keys(packageData.dependencies).some((name) =>
    /calendar/iu.test(name),
  ),
);
assert(rootLayout.includes('<Stack.Screen name="schedule" />'));
assert(homeScreen.includes('<HomeScheduleCard'));
assert(scheduleScreen.includes('<FlatList'));
assert(scheduleScreen.includes('getSixWeekCalendarRange'));
assert(scheduleScreen.includes("AppState.addEventListener('change'"));
assert(scheduleScreen.includes('<RefreshControl'));
assert(scheduleScreen.includes('refreshing={isManualRefreshing}'));
assert(
  scheduleScreen.includes('runManualRefresh(setIsManualRefreshing, refresh)'),
);
assert(scheduleScreen.includes('scheduleQuery.data !== undefined'));
assert(scheduleScreen.includes('isInitialScheduleLoading'));
assert(scheduleScreen.includes('isBackgroundScheduleFetching'));
assert(scheduleScreen.includes('isUpdating={isBackgroundScheduleFetching}'));
assert(!scheduleScreen.includes('scheduleQuery.isRefetching'));
assert(!scheduleScreen.includes('membersQuery.isRefetching'));
assert(
  !scheduleScreen.match(/key=\{(?:currentMonth|monthKey|month|rangeKey)\}/u),
);
assert(scheduleScreen.includes('groupCareScheduleByAssignee'));
assert(scheduleScreen.includes('setGroupExpansion'));
assert(scheduleScreen.includes('<ScheduleMonthCalendar'));
assert(homeSchedule.includes('<ScheduleMonthCalendar'));
assert(homeSchedule.includes('getCalendarMonthRange(today)'));
assert(homeSchedule.includes('month={range.start}'));
assert(scheduleScreen.includes('onNextMonth={() => moveMonth(1)}'));
assert(scheduleScreen.includes('onPreviousMonth={() => moveMonth(-1)}'));
assert.doesNotMatch(calendar, /variant\?:|selectedCell|todayNumber/u);
assert.match(
  calendar,
  /styles\.dateBadge,\s*isSelected && styles\.selectedDate,\s*isToday && !disabled && styles\.todayRing/u,
);
assert.doesNotMatch(scheduleScreen, /schedule\.emptyDateBody/u);
assert.match(
  scheduleScreen,
  /taskCount\s*\? t\('schedule\.dayItemCount'[\s\S]*?: t\('schedule\.emptyDate'\)/u,
);
assert.match(
  scheduleScreen,
  /\{canAdd \? \(\s*<AppButton\s+label=\{t\('schedule\.add'\)\}/u,
);
// Exercise the screen selectors with stale range data during a pet switch.
const selectors = scheduleScreen.slice(
  scheduleScreen.indexOf('  const canAdd ='),
  scheduleScreen.indexOf('  const selectedShifts ='),
);
const visible = scheduleItem();
const stale = scheduleItem({ pet_id: 'previous-pet' });
const canceledTask = scheduleItem({ shift_task_status: 'canceled' });
for (const role of ['owner', 'member', 'viewer', null]) {
  const result = runInNewContext(selectors + '\n({canAdd,currentItems})', {
    role,
    petId: visible.pet_id,
    scheduleQuery: { data: [stale, visible, canceledTask] },
    selectCurrentCareScheduleItems,
    useMemo: (fn) => fn(),
  });
  assert.equal(result.canAdd, role === 'owner' || role === 'member');
  assert.deepEqual(result.currentItems, [visible]);
}
console.log(
  'PASS: shared calendar presentation, role-based Add, and previous-pet placeholders excluded.',
);
assert.doesNotMatch(scheduleScreen, /fixedSixWeeks/u);
assert(calendar.includes('const cells = buildCalendarMonth(month);'));
assert.match(scheduleScreen, /getSixWeekCalendarRange\(month\)/u);
assert(!scheduleScreen.includes('icon="add"'));
assert(
  scheduleScreen.includes(
    '/schedule/new?date=${encodeURIComponent(selectedDate)}',
  ),
);
assert(homeSchedule.includes('const homeItemLimit = 4'));
assert(homeSchedule.includes('truncateCareScheduleGroups'));
assert(homeSchedule.includes('/schedule?date=${encodeURIComponent(date)}'));
assert(homeSchedule.includes("t('schedule.overflowCount'"));
for (const source of [homeSchedule, scheduleScreen]) {
  assert(
    source.includes('selectCurrentCareScheduleItems(scheduleQuery.data ?? [])'),
  );
  assert(
    source.includes(
      'currentItems.filter((item) => item.local_date === selectedDate)',
    ),
  );
  assert(source.includes('items={currentItems}'));
}
assert(calendar.includes('summarizeScheduleDay(itemsByDate[cell.date] ?? [])'));
assert(editScreen.includes('groupCareScheduleByShift(rangeQuery.data ?? [])'));
assert(newScreen.includes('<CareTaskOccurrencePicker'));
assert(newScreen.includes('<ScheduleAssigneeSelector'));
assert(editScreen.includes('<ScheduleAssigneeSelector'));
assert(newScreen.includes("pathname: '/reminders/new'"));
assert(editScreen.includes("pathname: '/reminders/new'"));
assert(newScreen.includes("role === 'member' ? user!.id : assigneeUserId"));
assert(editScreen.includes("role === 'member' ? user!.id : assigneeUserId"));
assert(editScreen.includes('useCancelCareShiftTask'));
assert(editScreen.includes('isCareScheduleItemMutable'));
console.log(
  'PASS: Home integration, full-screen routing, forms, and virtualized day list.',
);

assert(scheduleApi.includes("'complete_care_shift_task_v2'"));
assert(scheduleApi.includes('care_occurred_at: input.occurredAt'));
assert(featureFlags.includes('PRODUCTION_SCHEDULE_ENABLED = true'));
assert(
  featureFlags.includes('PRODUCTION_SCHEDULE_ENABLED || LOCAL_FEATURE_PREVIEW'),
);
assert(featureFlags.includes('__DEV__ && LOCAL_BACKEND'));
assert(backendTarget.includes("['localhost', '127.0.0.1']"));
assert(scheduleApi.includes('SCHEDULE_BACKEND_UNAVAILABLE'));
assert(scheduleApi.includes('rpcCallsBlocked: true'));
assert(queries.includes('retry: false'));
assert(!scheduleScreen.includes("rpc('complete_care_task'"));
assert(queries.includes('careTaskKeys.all'));
assert(queries.includes('careKeys.all'));
assert(queries.includes('placeholderData: keepPreviousData'));
assert(queries.includes('queryClient.cancelQueries'));
assert(queries.includes('userId') && queries.includes('petId'));
assert(scheduleScreen.includes('isCareShiftAlreadyClaimed'));
assert(scheduleScreen.includes('clearCareSchedulePetCache'));
console.log(
  'PASS: completion wrapper, claim reconciliation, and user/Pet/range cache safety.',
);

assert(
  calendar.includes('accessibilityState={{ disabled, selected: isSelected }}'),
);
assert(calendar.includes('<Avatar'));
assert(calendar.includes('summary.members.slice(0, 2)'));
assert(
  calendar.includes('const overflow = Math.max(summary.members.length - 2, 0)'),
);
assert(calendar.includes('name="hand-left-outline"'));
assert(calendar.includes('minHeight: 44'));
assert(calendar.includes('wideCell: { minHeight: 50 }'));
assert(calendar.includes("selectedDate: { backgroundColor: '#D9EBE0' }"));
assert(
  calendar.includes('todayRing: { borderColor: checkInAppearance.walk.ink }'),
);
assert(calendar.includes('fallbackColors={journalAvatarColors}'));
assert(calendar.includes('size={denseMarkers ? 14 : 16}'));
assert(calendar.includes('backgroundColor: checkInAppearance.feeding.tint'));
assert(assigneeGroup.includes('accessibilityState={{ expanded }}'));
assert(
  assigneeGroup.includes(
    "name={expanded ? 'chevron-down' : 'chevron-forward'}",
  ),
);
assert(assigneeSelector.includes('accessibilityRole="radio"'));
assert(assigneeSelector.includes('accessibilityState={{ checked: selected }}'));
assert(assigneeSelector.includes('accessibilityViewIsModal'));
assert(assigneeSelector.includes("useContentLayout('modal')"));
assert(assigneeSelector.includes('contentStyles.modal'));
assert(assigneeSelector.includes('maxHeight: 480'));
assert(assigneeSelector.includes('numberOfLines={1}'));
assert(assigneeSelector.includes('<Avatar'));
assert(assigneeSelector.includes('minHeight: 56'));
assert(assigneeOptions.includes("role === 'owner'"));
assert(assigneeOptions.includes("role === 'member'"));
assert(scheduleDateField.includes('formatCalendarDate(value, i18n.language)'));
assert(scheduleDateField.includes('display="inline"'));
assert(newScreen.includes('formatCalendarDate(date, i18n.language)'));
assert(editScreen.includes('formatCalendarDate(date, i18n.language)'));
assert(
  occurrencePicker.includes(
    'accessibilityState={{ checked: selected, disabled }}',
  ),
);
assert(occurrencePicker.includes('disabled={disabled}'));
const en = JSON.parse(enText);
const zh = JSON.parse(zhText);
assert.equal(
  en.schedule.subtitle,
  "Plan who is responsible for your pet's care each day.",
);
assert.equal(zh.schedule.subtitle, '安排每天由誰負責毛孩的照顧。');
assert.equal(
  en.schedule.form.createSubtitle,
  'Choose existing care reminders and assign responsibility.',
);
assert.equal(
  zh.schedule.form.createSubtitle,
  '選擇已有的照顧提醒，安排由誰負責。',
);
assert.equal(en.schedule.addCareTask, 'New Care Reminder');
assert.equal(zh.schedule.addCareTask, '新增照顧提醒');
const translatedValues = (value) =>
  typeof value === 'string'
    ? [value]
    : Object.values(value).flatMap(translatedValues);
assert(
  !translatedValues(en.schedule).some((value) =>
    value.match(/\boccurrences?\b/iu),
  ),
);
assert(
  !translatedValues(zh.schedule).some((value) =>
    value.match(/\boccurrences?\b/iu),
  ),
);
for (const key of [
  'title',
  'seeAll',
  'add',
  'edit',
  'canceled',
  'unassigned',
  'claim',
  'completed',
  'pending',
  'scheduled',
  'addCareTask',
  'previousMonth',
  'nextMonth',
  'today',
  'overflowCount_one',
  'overflowCount_other',
  'groupItemCount_one',
  'groupItemCount_other',
  'groupStatusCount',
]) {
  assert.equal(typeof en.schedule[key], 'string');
  assert.equal(typeof zh.schedule[key], 'string');
}
assert(
  !`${homeScreen}${homeSchedule}${scheduleScreen}${newScreen}${editScreen}`.match(
    /postgres_changes|realtime\.channel|Broadcast|Presence/u,
  ),
);
console.log(
  'PASS: accessibility structure, i18n coverage, and no Schedule Realtime.',
);

// Render the editor controls without a native runtime. Keep the actual disabled
// expressions, event handlers and accessibility state in the tested path.
const editorSource = await read(
  'src/features/schedule/components/schedule-editor.tsx',
);
function renderableControls(source) {
  const exports = {};
  const jsx = (type, props) => ({ type, props });
  const modules = {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': {
      StyleSheet: { create: (styles) => styles },
      Pressable: 'Pressable',
      View: 'View',
    },
    'react-i18next': {
      useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
    },
    '@/theme/home-and-tabs': { homeColors: {} },
    '@/features/care/check-in-appearance': { checkInAppearance: { walk: {} } },
    './schedule-editor': { editorStyles: {} },
    '../schedule-reminder-return': { occurrenceKey: (item) => item.task_id },
    '../calendar-date': { formatScheduleTime: (time) => time },
  };
  const code = ts.transpileModule(source, {
    fileName: 'editor.tsx',
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  runInNewContext(code, { exports, require: (name) => modules[name] ?? {} });
  return exports;
}
const { EditorAction } = renderableControls(editorSource);
for (const loading of [false, true])
  for (const disabled of [false, true]) {
    const { props } = EditorAction({
      loading,
      disabled,
      label: 'Save',
      tone: 'save',
    });
    assert.equal(props.disabled, loading || disabled);
    assert.equal(props.accessibilityState.busy, loading);
    assert.equal(props.accessibilityState.disabled, props.disabled);
  }
const { CareTaskOccurrencePicker } = renderableControls(occurrencePicker);
const picked = [];
const taskRows = CareTaskOccurrencePicker({
  assignedKeys: new Set(['assigned']),
  selectedKeys: new Set(['selected']),
  occurrences: ['open', 'selected', 'assigned', 'done'].map((task_id) => ({
    task_id,
    completion_id: task_id === 'done' ? 'completed' : null,
  })),
  onToggle: (item) => picked.push(item.task_id),
}).props.children;
assert.deepEqual(
  Array.from(taskRows, (row) => row.props.disabled),
  [false, false, true, true],
);
assert.deepEqual(
  Array.from(taskRows, (row) => row.props.accessibilityState.checked),
  [false, true, false, false],
);
taskRows[0].props.onPress();
assert.deepEqual(picked, ['open']);
for (const page of [newScreen, editScreen]) {
  assert.match(page, /<ScheduleEditor/u);
  assert.match(page, /<ScheduleNote/u);
  assert.match(page, /occurrencesQuery.isError/u);
}
assert.match(editorSource, /maxLength=\{300\}/u);
assert.match(newScreen, /onSave=\{\(\) => void submit\(\)\}/u);
assert.match(editScreen, /onSave=\{\(\) => void saveDetails\(\)\}/u);
assert.match(editScreen, /onPress=\{\(\) => void addSelected\(\)\}/u);
assert.match(
  editScreen,
  /onPress=\{\(\) => cancelItem\(item.shift_task_id\)\}/u,
);
assert.doesNotMatch(editScreen, /<ScheduleDateField/u);
console.log(
  'PASS: shared schedule editor, busy actions, disabled reminders and separate edit operations.',
);

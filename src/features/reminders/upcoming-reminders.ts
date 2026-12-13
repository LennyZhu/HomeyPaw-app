import type { CareTaskOccurrence } from './care-task-types';

export type ReminderListItem = CareTaskOccurrence & {
  series?: { key: string; remaining: number; expanded: boolean };
  continuation?: boolean;
};

// Only project the already-filtered future window. Never infer dates from a
// cadence: individual occurrences can reflect end dates, DST and completions.
export function upcomingReminderRows(
  occurrences: readonly CareTaskOccurrence[],
  expandedKeys: ReadonlySet<string>,
): ReminderListItem[] {
  const rules = new Map<string, CareTaskOccurrence[]>();
  const groups: CareTaskOccurrence[][] = [];
  const ordered = [...occurrences].sort(
    (a, b) => Date.parse(a.scheduled_for) - Date.parse(b.scheduled_for),
  );
  for (const item of ordered) {
    if (item.schedule_type === 'once') {
      groups.push([item]);
      continue;
    }
    const key = item.pet_id + ':' + item.task_id;
    const group = rules.get(key);
    if (group) group.push(item);
    else {
      const entries = [item];
      rules.set(key, entries);
      groups.push(entries);
    }
  }
  return groups.flatMap((group): ReminderListItem[] => {
    const first = group[0]!;
    if (group.length === 1) return [first];
    const key = first.pet_id + ':' + first.task_id;
    const expanded = expandedKeys.has(key);
    const head = {
      ...first,
      series: { key, remaining: group.length - 1, expanded },
    };
    return expanded
      ? [
          head,
          ...group.slice(1).map((item) => ({ ...item, continuation: true })),
        ]
      : [head];
  });
}

import type { CareLog } from '@/types/database';

type TimelineItem =
  | { id: string; kind: 'header'; date: string }
  | { id: string; kind: 'log'; log: CareLog; first: boolean; last: boolean };

// Keep cursor order. Different recording time zones can make a local day recur.
export function createTimeline(logs: CareLog[]): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (const [index, log] of logs.entries()) {
    const first = logs[index - 1]?.local_date !== log.local_date;
    if (first) {
      items.push({
        id: 'date-' + log.id,
        kind: 'header',
        date: log.local_date,
      });
    }
    items.push({
      id: log.id,
      kind: 'log',
      log,
      first,
      last: logs[index + 1]?.local_date !== log.local_date,
    });
  }
  return items;
}

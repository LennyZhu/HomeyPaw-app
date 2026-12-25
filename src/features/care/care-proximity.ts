import type { CareType } from '@/types/database';

// Advisory windows only. These are not dosing or scheduling rules.
export function careWindowMs(type: CareType | null) {
  switch (type) {
    case 'feeding':
      return 60 * 60_000;
    case 'walk':
      return 30 * 60_000;
    case 'medicine':
    case 'bath':
    case 'grooming':
      return 24 * 60 * 60_000;
    default:
      return 0;
  }
}

export function careBounds(type: CareType | null, actual: number) {
  const window = careWindowMs(type);
  if (!window || !Number.isFinite(actual)) return null;
  return {
    from: new Date(actual - window).toISOString(),
    until: new Date(actual + window).toISOString(),
  };
}

export function isNearby(type: CareType, occurredAt: string, actual: number) {
  const window = careWindowMs(type);
  return window > 0 && Math.abs(Date.parse(occurredAt) - actual) <= window;
}

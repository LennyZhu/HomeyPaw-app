import { useQuery } from '@tanstack/react-query';
import { expandCareTaskOccurrences } from '@/features/reminders/care-task-recurrence';
import type { CareTaskOccurrence } from '@/features/reminders/care-task-types';
import { requireSupabase } from '@/lib/supabase/client';

export type ReminderPreview = Pick<
  CareTaskOccurrence,
  | 'task_id'
  | 'scheduled_for'
  | 'time_zone'
  | 'title'
  | 'care_type'
  | 'task_category'
>;

// The occurrence RPC has a 35-day window. Look beyond it only for sparse schedules.
export function useLaterReminder(
  userId: string | undefined,
  petId: string | null,
  start: Date,
  enabled: boolean,
) {
  return useQuery({
    enabled: Boolean(userId && petId && enabled),
    queryKey: ['care-tasks', userId, 'later', petId, start.toISOString()],
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('care_tasks')
        .select(
          'id,title,care_type,task_category,schedule_type,scheduled_at,starts_on,ends_on,local_time,time_zone,month_day,week_days',
        )
        .eq('pet_id', petId!)
        .eq('is_active', true);
      if (error) throw error;
      let next: ReminderPreview | null = null;
      for (const task of data) {
        const { schedule_type: kind, starts_on: anchor } = task;
        const from = Math.max(
          start.getTime(),
          anchor ? Date.parse(anchor) - 86400000 : start.getTime(),
        );
        const days = {
          daily: 4,
          weekly: 16,
          monthly: 96,
          yearly: 740,
          once: 1,
        }[kind];
        const instant =
          kind === 'once'
            ? task.scheduled_at
              ? new Date(task.scheduled_at)
              : null
            : expandCareTaskOccurrences(
                {
                  scheduleType: kind,
                  startsOn: anchor,
                  endsOn: task.ends_on,
                  scheduledAt: task.scheduled_at,
                  localTime: task.local_time,
                  timeZone: task.time_zone,
                  monthDay: task.month_day,
                  weekDays: task.week_days,
                },
                new Date(from),
                new Date(from + days * 86400000),
              )[0];
        if (
          !instant ||
          instant < start ||
          (next && instant >= new Date(next.scheduled_for))
        )
          continue;
        next = {
          task_id: task.id,
          scheduled_for: instant.toISOString(),
          title: task.title,
          time_zone: task.time_zone,
          care_type: task.care_type,
          task_category: task.task_category,
        };
      }
      return next;
    },
  });
}

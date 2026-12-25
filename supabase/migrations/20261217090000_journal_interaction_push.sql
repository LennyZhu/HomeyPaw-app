-- SOCIAL-08. Reuse the family queue, leases, receipts and final delivery check.
begin;
set local lock_timeout = '5s';

alter table private.push_devices add column interaction_push_v1 boolean not null default false;

-- The four/five argument APIs write chat_push_v1 on every binding. Clear the
-- opt-in on legacy re-registration, account change and device deactivation.
create function private.clear_interaction_push_capability() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.interaction_push_v1 := false;
  return new;
end $$;
revoke all on function private.clear_interaction_push_capability() from public, anon, authenticated, service_role;
create trigger clear_interaction_push_capability before update of chat_push_v1,user_id,enabled,expo_push_token
  on private.push_devices for each row execute function private.clear_interaction_push_capability();

create function public.register_push_device(
  device_installation_id text, device_expo_push_token text, device_platform text,
  device_app_version text, device_chat_push_v1 boolean, device_interaction_push_v1 boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare registered uuid;
begin
  registered := public.register_push_device(device_installation_id,device_expo_push_token,
    device_platform,device_app_version,device_chat_push_v1);
  update private.push_devices set interaction_push_v1=coalesce(device_interaction_push_v1,false)
    where id=registered and user_id=auth.uid() and enabled;
  if not found then raise exception 'registration unavailable' using errcode='42501'; end if;
  return registered;
end $$;
revoke all on function public.register_push_device(text,text,text,text,boolean,boolean) from public,anon,service_role;
grant execute on function public.register_push_device(text,text,text,text,boolean,boolean) to authenticated;

alter table private.family_notification_outbox
  add column journal_post_id uuid references public.posts(id) on delete cascade,
  drop constraint family_notification_outbox_event_type,
  add constraint family_notification_outbox_event_type check (
    (event_type in ('journal_created','care_log_created','reminder_created','chat_message') and journal_post_id is null)
    or (event_type in ('journal_like','journal_comment') and activity_kind='journal' and journal_post_id is not null)
  );
create index family_interaction_push_recent on private.family_notification_outbox
  (journal_post_id,event_type,created_at desc) where journal_post_id is not null;

-- The source is the recipient's inbox item, never a client-supplied post or actor.
-- Interaction writes already serialize on the family lock. Coalesce likes for
-- ten minutes and comments by the same author for 30s without dropping inbox rows.
create function private.enqueue_journal_interaction_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  kind text;
  pet uuid;
begin
  select p.pet_id,coalesce(l.user_id,c.author_id) into pet,actor
  from public.posts p
  left join public.post_likes l on l.id=new.like_id and l.post_id=p.id
  left join public.post_comments c on c.id=new.comment_id and c.post_id=p.id
    and not c.former_member and c.deleted_at is null
  where p.id=new.post_id and p.author_id=new.recipient;
  if actor is null or actor=new.recipient then return null; end if;
  kind := case when new.like_id is null then 'journal_comment' else 'journal_like' end;
  if exists (
    select 1 from private.family_notification_outbox e
    where e.journal_post_id=new.post_id and e.event_type=kind
      and (kind='journal_like' or e.actor_user_id=actor)
      and e.created_at > new.created_at - case when kind='journal_like' then interval '10 minutes' else interval '30 seconds' end
      and (exists (select 1 from private.journal_notifications prior
          where prior.id=e.source_id and prior.membership_id=new.membership_id and prior.read_at is null
            and e.status in ('pending','processing','retry'))
        or exists (select 1 from private.family_notification_deliveries d
          where d.event_id=e.id and d.recipient_user_id=new.recipient
            and d.status in ('sending','ticketed','delivered')))
  ) then return null; end if;
  insert into private.family_notification_outbox
    (event_type,activity_kind,family_id,pet_id,actor_user_id,source_id,journal_post_id,created_at,available_at)
  values (kind,'journal',new.family_id,pet,actor,new.id,new.post_id,new.created_at,
    new.created_at + case when kind='journal_like' then interval '30 seconds' else interval '0 seconds' end)
  on conflict (event_type,source_id) do nothing;
  return null;
end $$;
revoke all on function private.enqueue_journal_interaction_push() from public,anon,authenticated,service_role;
create trigger enqueue_journal_interaction_push after insert on private.journal_notifications
  for each row execute function private.enqueue_journal_interaction_push();

-- This predicate is called on event claim, device claim and immediately before Expo.
create or replace function private.is_family_notification_recipient(
  target_event_id uuid, target_device_id uuid, target_recipient_id uuid
) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.family_notification_outbox e
    join public.family_members fm on fm.family_id=e.family_id
    join private.push_devices d on d.id=target_device_id and d.user_id=fm.user_id
    where e.id=target_event_id and fm.user_id=target_recipient_id
      and fm.role in ('owner','member') and fm.user_id<>e.actor_user_id and d.enabled
      and case
        when e.event_type='chat_message' then d.chat_push_v1 and exists (
          select 1 from public.chat_messages m where m.id=e.source_id
            and m.family_id=e.family_id and m.sender_id=e.actor_user_id
        )
        when e.event_type in ('journal_like','journal_comment') then d.interaction_push_v1 and exists (
          select 1 from private.journal_notifications n
          join public.posts p on p.id=n.post_id and p.author_id=n.recipient
          join public.pets pet on pet.id=p.pet_id and pet.family_id=n.family_id
          join public.family_members actor on actor.family_id=n.family_id and actor.user_id=e.actor_user_id
          where n.id=e.source_id and n.read_at is null and n.recipient=fm.user_id
            and n.membership_id=fm.interaction_membership_id and n.family_id=e.family_id
            and n.post_id=e.journal_post_id and pet.id=e.pet_id
            and ((e.event_type='journal_like' and exists (
              select 1 from public.post_likes l
              where l.id=n.like_id and l.post_id=p.id and l.user_id=actor.user_id
            )) or (e.event_type='journal_comment' and exists (
              select 1 from public.post_comments c
              where c.id=n.comment_id and c.post_id=p.id and c.author_id=actor.user_id
                and not c.former_member and c.deleted_at is null
            )))
        )
        else e.event_type in ('journal_created','care_log_created','reminder_created')
      end
  );
$$;
revoke all on function private.is_family_notification_recipient(uuid,uuid,uuid) from public,anon,authenticated,service_role;
commit;

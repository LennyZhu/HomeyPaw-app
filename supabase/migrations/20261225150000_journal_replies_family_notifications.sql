-- Replies reference the original row. No persisted names or quoted bodies.
begin;
set local lock_timeout = '5s';
alter table public.post_comments add column reply_to_id uuid references public.post_comments(id) on delete set null;
create index post_comments_reply_target on public.post_comments(reply_to_id) where reply_to_id is not null;

create function private.write_journal_comment(target_post_id uuid, comment_body text, client_comment_id uuid, expected_membership_id uuid, parent_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  saved public.post_comments;
  -- Unicode White_Space plus BOM, independent of database LC_CTYPE.
  content text := btrim(comment_body, U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
begin
  if private.lock_interaction_role(target_post_id,expected_membership_id) not in ('owner','member') then
    raise exception 'contributor required' using errcode = '42501';
  end if;
  if client_comment_id is null or content is null or char_length(content) not between 1 and 500 then
    raise exception 'invalid comment' using errcode = '22023';
  end if;
  if parent_id is not null and not exists (
    select 1 from public.post_comments c where c.id=parent_id
      and c.post_id=target_post_id and c.deleted_at is null
  ) then
    raise exception 'invalid reply target' using errcode='22023';
  end if;
  insert into public.post_comments(post_id,author_id,body,client_comment_id,reply_to_id)
    values(target_post_id,actor,content,client_comment_id,parent_id)
    on conflict on constraint post_comments_author_id_client_comment_id_key do nothing
    returning * into saved;
  if not found then
    select c.* into saved from public.post_comments c
    where c.author_id = actor and c.client_comment_id = $3;
    if saved.post_id is distinct from target_post_id or saved.body is distinct from content
        or saved.reply_to_id is distinct from parent_id or saved.former_member or saved.deleted_at is not null then
      raise exception 'comment request conflict' using errcode = '22023';
    end if;
  end if;
  return saved.id;
end $$;

revoke all on function private.write_journal_comment(uuid,text,uuid,uuid,uuid) from public,anon,authenticated,service_role;

create or replace function public.create_post_comment(target_post_id uuid, comment_body text, client_comment_id uuid, expected_membership_id uuid)
returns uuid language sql security definer set search_path = '' as $$
  select private.write_journal_comment($1,$2,$3,$4,null);
$$;

create function public.create_post_reply(target_post_id uuid, comment_body text, client_comment_id uuid,
  expected_membership_id uuid, parent_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if parent_id is null then raise exception 'missing reply target' using errcode='22023'; end if;
  return private.write_journal_comment($1,$2,$3,$4,$5);
end $$;
revoke all on function public.create_post_reply(uuid,text,uuid,uuid,uuid) from public,anon,service_role;
grant execute on function public.create_post_reply(uuid,text,uuid,uuid,uuid) to authenticated;

-- Preserve the existing cursor and first seven fields for 1.5.0.
drop function public.get_post_comments(uuid,timestamptz,uuid,integer);
create function public.get_post_comments(target_post_id uuid, before_at timestamptz default null,
  before_id uuid default null, page_size integer default 20)
returns table(id uuid, author_id uuid, author_state text, display_name text, avatar_path text,
  body text, created_at timestamptz, reply_to_id uuid, reply_name text, reply_state text)
language plpgsql stable security definer set search_path = '' as $$
declare scope uuid := private.interaction_page_family(target_post_id,before_at,before_id,page_size);
begin
  return query
  select c.id, m.user_id,
    case when c.author_id is null then 'deleted' when m.user_id is null then 'former' else 'current' end,
    profile.display_name, profile.avatar_url, c.body, c.created_at, c.reply_to_id, pp.display_name,
    case when c.reply_to_id is null then null when parent.id is null then 'removed'
      when parent.author_id is null then 'deleted' when pm.user_id is null then 'former' else 'current' end
  from public.post_comments c
  left join public.family_members m on m.user_id = c.author_id and m.family_id = scope and not c.former_member
  left join public.profiles profile on profile.id = m.user_id
  left join public.post_comments parent on parent.id=c.reply_to_id and parent.post_id=c.post_id and parent.deleted_at is null
  left join public.family_members pm on pm.user_id=parent.author_id and pm.family_id=scope and not parent.former_member
  left join public.profiles pp on pp.id=pm.user_id
  where c.post_id = target_post_id and c.deleted_at is null
    and (before_at is null or (c.created_at,c.id) < (before_at,before_id))
  order by c.created_at desc,c.id desc limit page_size;
end $$;

revoke all on function public.get_post_comments(uuid,timestamptz,uuid,integer) from public,anon,service_role;
grant execute on function public.get_post_comments(uuid,timestamptz,uuid,integer) to authenticated;

-- One inbox row per interaction per current member, no historical backfill.
alter table private.journal_notifications
  drop constraint journal_notifications_like_id_key,
  drop constraint journal_notifications_comment_id_key,
  add unique(like_id,recipient), add unique(comment_id,recipient);

create or replace function private.record_journal_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
declare actor uuid; liked uuid; commented uuid;
begin
  if tg_table_name = 'post_comments' then
    if new.deleted_at is not null then
      delete from private.journal_notifications where comment_id = new.id;
      return null;
    end if;
    actor := new.author_id;
    commented := new.id;
  else
    actor := new.user_id;
    liked := new.id;
  end if;
  with recipients as (
    insert into private.journal_notifications(recipient,family_id,membership_id,post_id,like_id,comment_id)
    select m.user_id,pet.family_id,m.interaction_membership_id,p.id,liked,commented
    from public.posts p join public.pets pet on pet.id=p.pet_id
    join public.family_members m on m.family_id=pet.family_id
    where p.id=new.post_id and m.user_id<>actor and m.role in ('owner','member','viewer')
      and exists(select 1 from public.family_members a where a.family_id=pet.family_id and a.user_id=actor)
    on conflict do nothing returning recipient
  )
  delete from private.journal_notifications n using recipients r
    where n.recipient=r.recipient and n.created_at < statement_timestamp()-interval '90 days';
  return null;
end $$;

create or replace view private.my_journal_events as
select n.id,n.post_id,n.like_id,n.comment_id,n.created_at,n.read_at,pet.name as pet_name
from private.journal_notifications n
join public.family_members m on m.family_id=n.family_id and m.user_id=n.recipient
  and m.interaction_membership_id=n.membership_id
join public.posts p on p.id=n.post_id
join public.pets pet on pet.id=p.pet_id and pet.family_id=n.family_id
where n.recipient=(select auth.uid()) and m.role in ('owner','member','viewer')
  and n.created_at >= statement_timestamp()-interval '90 days';
revoke all on private.my_journal_events from public,anon,authenticated,service_role;

create or replace function private.enqueue_journal_interaction_push() returns trigger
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
  where p.id=new.post_id and exists (select 1 from public.pets pet_scope where pet_scope.id=p.pet_id and pet_scope.family_id=new.family_id);
  if actor is null or actor=new.recipient then return null; end if;
  kind := case when new.like_id is null then 'journal_comment' else 'journal_like' end;
  if exists (
    select 1 from private.family_notification_outbox e
    where e.journal_post_id=new.post_id and e.event_type=kind
      and (kind='journal_like' or e.actor_user_id=actor)
      and e.created_at > new.created_at - case when kind='journal_like' then interval '10 minutes' else interval '30 seconds' end
      and (exists (select 1 from private.journal_notifications prior
          where prior.id=e.source_id and prior.recipient=new.recipient and prior.membership_id=new.membership_id and prior.read_at is null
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
          join public.posts p on p.id=n.post_id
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

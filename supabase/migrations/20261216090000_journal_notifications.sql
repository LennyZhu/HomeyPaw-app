-- SOCIAL-07: author inbox. No historical backfill, push fanout or copied text.
begin;
set local lock_timeout = '5s';

create table private.journal_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient uuid not null,
  family_id uuid not null,
  membership_id uuid not null,
  post_id uuid not null references public.posts(id) on delete cascade,
  like_id uuid unique references public.post_likes(id) on delete cascade,
  comment_id uuid unique references public.post_comments(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  foreign key (family_id,recipient) references public.family_members(family_id,user_id) on delete cascade,
  check (num_nonnulls(like_id,comment_id) = 1)
);
create index journal_notifications_page on private.journal_notifications(recipient,created_at desc,id desc);
create index journal_notifications_parent on private.journal_notifications(post_id);
alter table private.journal_notifications enable row level security;
revoke all on private.journal_notifications from public,anon,authenticated,service_role;

-- Source inserts are already gated. Only mark-read is a client update.
create trigger pre_cutover_release_lock before update on private.journal_notifications
  for each row execute function private.assert_release_write_allowed();
create trigger require_supported_client before update on private.journal_notifications
  for each row execute function private.require_supported_client_mutation();

create function private.record_journal_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
declare actor uuid; liked uuid; commented uuid; recipient_id uuid;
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
  insert into private.journal_notifications(recipient,family_id,membership_id,post_id,like_id,comment_id)
  select p.author_id,pet.family_id,m.interaction_membership_id,p.id,liked,commented
  from public.posts p join public.pets pet on pet.id=p.pet_id
  join public.family_members m on m.family_id=pet.family_id and m.user_id=p.author_id
  where p.id=new.post_id and p.author_id<>actor
    and exists(select 1 from public.family_members a where a.family_id=pet.family_id and a.user_id=actor)
  on conflict do nothing returning recipient into recipient_id;
  if recipient_id is not null then
    delete from private.journal_notifications where recipient=recipient_id
      and created_at < statement_timestamp()-interval '90 days';
  end if;
  return null;
end $$;
revoke all on function private.record_journal_notification() from public,anon,authenticated,service_role;
create trigger journal_like_notice after insert on public.post_likes
  for each row execute function private.record_journal_notification();
create trigger journal_comment_notice after insert on public.post_comments
  for each row execute function private.record_journal_notification();
create trigger journal_comment_retract after update of deleted_at on public.post_comments
  for each row when (new.deleted_at is not null) execute function private.record_journal_notification();

-- Internal to the scoped definer functions below. Resolve membership on every read.
create view private.my_journal_events as
select n.id,n.post_id,n.like_id,n.comment_id,n.created_at,n.read_at,pet.name as pet_name
from private.journal_notifications n
join public.family_members m on m.family_id=n.family_id and m.user_id=n.recipient
  and m.interaction_membership_id=n.membership_id
join public.posts p on p.id=n.post_id and p.author_id=n.recipient
join public.pets pet on pet.id=p.pet_id and pet.family_id=n.family_id
where n.recipient=(select auth.uid()) and m.role in ('owner','member','viewer')
  and n.created_at >= statement_timestamp()-interval '90 days';
revoke all on private.my_journal_events from public,anon,authenticated,service_role;

create function public.get_my_notifications(before_at timestamptz default null,before_id uuid default null)
returns table(id uuid,post_id uuid,kind text,pet_name text,actor_name text,avatar_path text,
  actor_state text,preview text,actor_count bigint,created_at timestamptz,unread boolean)
language sql stable security definer set search_path = '' as $$
  with ranked as (
    select e.*,row_number() over grp as pos,count(*) over grp as total,
      bool_or(e.read_at is null) over grp as pending
    from private.my_journal_events e
    window grp as (partition by e.post_id,e.comment_id order by e.created_at desc,e.id desc
      rows between unbounded preceding and unbounded following)
  ), page as (
    select r.* from ranked r where r.pos=1
      and (before_at is null or (r.created_at,r.id)<(before_at,before_id))
    order by r.created_at desc,r.id desc limit 20
  )
  select r.id,r.post_id,case when r.like_id is null then 'comment' else 'like' end,
    r.pet_name,pr.display_name,pr.avatar_url,
    case when c.former_member then 'former' when pr.id is null then 'deleted' else 'current' end,
    left(c.body,120),r.total,r.created_at,r.pending
  from page r left join public.post_likes l on l.id=r.like_id
  left join public.post_comments c on c.id=r.comment_id and c.deleted_at is null
  left join public.profiles pr on pr.id=coalesce(l.user_id,c.author_id) and not coalesce(c.former_member,false)
  order by r.created_at desc,r.id desc;
$$;

create function public.get_my_notification_unread_count() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(distinct (post_id,comment_id)) from private.my_journal_events where read_at is null;
$$;

-- Resolve against live access. A later like on the same post stays unread.
create function public.open_my_notification(target_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare target private.my_journal_events;
begin
  select * into target from private.my_journal_events where id=target_id;
  if not found then return null; end if;
  update private.journal_notifications n set read_at=statement_timestamp()
  where n.recipient=auth.uid() and n.post_id=target.post_id and n.read_at is null
    and (n.id=target.id or (target.like_id is not null and n.like_id is not null
      and (n.created_at,n.id)<(target.created_at,target.id)));
  return target.post_id;
end $$;

create function public.mark_all_my_notifications_read() returns void
language sql security definer set search_path = '' as $$
  update private.journal_notifications n set read_at=statement_timestamp()
  from private.my_journal_events e where n.id=e.id and n.read_at is null;
$$;
revoke all on function public.get_my_notifications(timestamptz,uuid),
  public.get_my_notification_unread_count(),public.open_my_notification(uuid),
  public.mark_all_my_notifications_read() from public,anon,authenticated,service_role;
grant execute on function public.get_my_notifications(timestamptz,uuid),
  public.get_my_notification_unread_count(),public.open_my_notification(uuid),
  public.mark_all_my_notifications_read() to authenticated;
commit;

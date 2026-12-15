-- SOCIAL-02. RPC-only, no changes to post/read/media or notification contracts.
begin;
set local lock_timeout = '5s';

-- A request must carry the membership it was composed under, including retries.
-- A role change preserves this nonce. Every new admission gets a fresh one.
alter table public.family_members add column interaction_membership_id uuid
  not null default gen_random_uuid();

create table public.post_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  unique (post_id, user_id)
);
create index post_likes_page on public.post_likes(post_id, created_at desc, id desc);
create index post_likes_actor on public.post_likes(user_id, post_id);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  client_comment_id uuid,
  body text,
  created_at timestamptz not null default clock_timestamp(),
  former_member boolean not null default false,
  deleted_at timestamptz,
  unique (author_id, client_comment_id),
  check (author_id is null or client_comment_id is not null),
  check ((body is null) = (deleted_at is not null)),
  check (char_length(body) between 1 and 500 and body ~ '[^[:space:]]')
);
comment on column public.post_comments.deleted_at is
  'Deletion erases body. Retain the request key until parent deletion to block retries.';
comment on column public.post_comments.former_member is
  'Once set, rejoining never makes this historical actor visible again.';
create index post_comments_page on public.post_comments(post_id, created_at desc, id desc)
  where deleted_at is null;
-- Include tombstones for FK cascades and account cleanup.
create index post_comments_parent on public.post_comments(post_id);
create index post_comments_actor on public.post_comments(author_id, post_id)
  where not former_member and deleted_at is null;

-- No client policies: only the scoped functions below expose these rows.
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
revoke all on public.post_likes, public.post_comments from public, anon, authenticated, service_role;

create trigger pre_cutover_release_lock before insert or update or delete on public.post_likes
  for each row execute function private.assert_release_write_allowed();
create trigger require_supported_client_post_likes before insert or update or delete on public.post_likes
  for each row execute function private.require_supported_client_mutation();
create trigger pre_cutover_release_lock before insert or update or delete on public.post_comments
  for each row execute function private.assert_release_write_allowed();
create trigger require_supported_client_post_comments before insert or update or delete on public.post_comments
  for each row execute function private.require_supported_client_mutation();

-- Role changes alone never erase history. Membership deletion and the rare
-- identity change run cleanup in the transaction that ends access.
create function private.detach_journal_interactions()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.family_id = new.family_id and old.user_id = new.user_id then
    return null;
  end if;
  delete from public.post_likes l using public.posts p, public.pets pet
  where l.user_id = old.user_id and l.post_id = p.id and p.pet_id = pet.id
    and pet.family_id = old.family_id;
  update public.post_comments c set former_member = true
  from public.posts p join public.pets pet on p.pet_id = pet.id
  where c.post_id = p.id and pet.family_id = old.family_id
    and c.author_id = old.user_id and not c.former_member and c.deleted_at is null;
  return null;
end $$;
revoke all on function private.detach_journal_interactions() from public, anon, authenticated, service_role;
create trigger detach_journal_interactions after delete or update of family_id,user_id
  on public.family_members for each row execute function private.detach_journal_interactions();

-- prepare_account_deletion is the last authenticated transaction. Detach even
-- former-family rows and tombstones here, so Auth Admin never needs a client
-- version gate exemption to finish erasure. A rollback undoes both changes.
create function private.erase_journal_interaction_identity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.post_likes where user_id = new.user_id;
  update public.post_comments set author_id = null, client_comment_id = null where author_id = new.user_id;
  return null;
end $$;
revoke all on function private.erase_journal_interaction_identity()
  from public, anon, authenticated, service_role;
create trigger erase_journal_interaction_identity after insert
  on private.account_deletion_preparations for each row
  execute function private.erase_journal_interaction_identity();

-- Reuse the canonical family -> actor -> post/pet/membership lock order.
-- An inaccessible post and a nonexistent one have the same error.
create function private.lock_interaction_role(target_post_id uuid, expected_membership_id uuid)
returns public.pet_member_role language plpgsql security definer set search_path = '' as $$
declare
  target public.posts;
  actor_role public.pet_member_role;
begin
  -- Reject foreign and missing targets before taking any family lock.
  if not exists (
    select 1 from public.posts p join public.pets pet on pet.id = p.pet_id
    join public.family_members m on m.family_id = pet.family_id
    where p.id = target_post_id and m.user_id = auth.uid()
      and m.interaction_membership_id = expected_membership_id
  ) then raise exception 'post not found' using errcode = '42501'; end if;
  target := private.lock_post_read_access(target_post_id);
  select m.role into actor_role from public.pets pet
  join public.family_members m on m.family_id = pet.family_id
  where pet.id = target.pet_id and m.user_id = auth.uid()
    and m.interaction_membership_id = expected_membership_id;
  if actor_role is null then
    raise exception 'post not found' using errcode = '42501';
  end if;
  return actor_role;
end $$;
revoke all on function private.lock_interaction_role(uuid,uuid) from public, anon, authenticated, service_role;

create function public.get_post_interaction_summaries(target_post_ids uuid[])
returns table(post_id uuid, like_count bigint, comment_count bigint, liked_by_me boolean, membership_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'post not found' using errcode = '42501'; end if;
  if target_post_ids is null or cardinality(target_post_ids) > 50 then
    raise exception 'expected up to 50 post ids' using errcode = '22023';
  end if;
  return query
  with allowed as materialized (
    select p.id, m.interaction_membership_id from public.posts p
    join public.pets pet on pet.id = p.pet_id
    join public.family_members m on m.family_id = pet.family_id
    where p.id = any(target_post_ids) and m.user_id = actor
      and m.role in ('owner','member','viewer')
  ), likes as (
    select l.post_id, count(*) as total, bool_or(l.user_id = actor) as mine
    from allowed a join public.post_likes l on l.post_id = a.id group by l.post_id
  ), comments as (
    select c.post_id, count(*) as total
    from allowed a join public.post_comments c on c.post_id = a.id
    where c.deleted_at is null group by c.post_id
  )
  select a.id, coalesce(l.total,0), coalesce(c.total,0), coalesce(l.mine,false), a.interaction_membership_id
  from allowed a left join likes l on l.post_id = a.id left join comments c on c.post_id = a.id;
end $$;

create function public.set_post_like(target_post_id uuid, liked boolean, expected_membership_id uuid)
returns table(post_id uuid, like_count bigint, comment_count bigint, liked_by_me boolean)
language plpgsql security definer set search_path = '' as $$
declare actor_role public.pet_member_role := private.lock_interaction_role(target_post_id,expected_membership_id);
begin
  if liked is null then raise exception 'missing like state' using errcode = '22023'; end if;
  if liked then
    if actor_role not in ('owner','member') then
      raise exception 'contributor required' using errcode = '42501';
    end if;
    insert into public.post_likes(post_id,user_id) values(target_post_id,auth.uid())
    on conflict on constraint post_likes_post_id_user_id_key do nothing;
  else
    delete from public.post_likes l where l.post_id = target_post_id and l.user_id = auth.uid();
  end if;
  return query select s.post_id,s.like_count,s.comment_count,s.liked_by_me from public.get_post_interaction_summaries(array[target_post_id]) s;
end $$;

create function public.create_post_comment(target_post_id uuid, comment_body text, client_comment_id uuid, expected_membership_id uuid)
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
  insert into public.post_comments(post_id,author_id,body,client_comment_id)
    values(target_post_id,actor,content,client_comment_id)
    on conflict on constraint post_comments_author_id_client_comment_id_key do nothing
    returning * into saved;
  if not found then
    select c.* into saved from public.post_comments c
    where c.author_id = actor and c.client_comment_id = $3;
    if saved.post_id is distinct from target_post_id or saved.body is distinct from content
        or saved.former_member or saved.deleted_at is not null then
      raise exception 'comment request conflict' using errcode = '22023';
    end if;
  end if;
  return saved.id;
end $$;

create function public.delete_post_comment(target_comment_id uuid, expected_membership_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare parent uuid; actor_role public.pet_member_role;
begin
  select c.post_id into parent from public.post_comments c where c.id = target_comment_id;
  if parent is not null then
    actor_role := private.lock_interaction_role(parent,expected_membership_id);
    update public.post_comments c set body = null, deleted_at = clock_timestamp()
    where c.id = target_comment_id and c.post_id = parent and c.deleted_at is null
      and (actor_role = 'owner' or c.author_id = auth.uid());
    if found then return; end if;
    if exists(select 1 from public.post_comments c where c.id = target_comment_id
      and c.post_id = parent and (actor_role = 'owner' or c.author_id = auth.uid())) then return; end if;
  end if;
  raise exception 'post not found' using errcode = '42501';
end $$;

-- Both lists return newest first. Pass the last (created_at,id) unchanged.
create function private.interaction_page_family(target_post_id uuid, before_at timestamptz,
  before_id uuid, page_size integer)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare scope uuid;
begin
  if page_size is null or page_size not between 1 and 50 or (before_at is null) <> (before_id is null) then
    raise exception 'invalid page' using errcode = '22023';
  end if;
  select pet.family_id into scope from public.posts p
  join public.pets pet on pet.id = p.pet_id
  join public.family_members m on m.family_id = pet.family_id
  where p.id = target_post_id and m.user_id = auth.uid() and m.role in ('owner','member','viewer');
  if scope is null then raise exception 'post not found' using errcode = '42501'; end if;
  return scope;
end $$;
revoke all on function private.interaction_page_family(uuid,timestamptz,uuid,integer)
  from public, anon, authenticated, service_role;

create function public.get_post_likers(target_post_id uuid, before_at timestamptz default null,
  before_id uuid default null, page_size integer default 20)
returns table(id uuid, user_id uuid, display_name text, avatar_path text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare scope uuid := private.interaction_page_family(target_post_id,before_at,before_id,page_size);
begin
  return query
  select l.id, l.user_id, profile.display_name, profile.avatar_url, l.created_at
  from public.post_likes l
  join public.family_members m on m.user_id = l.user_id and m.family_id = scope
  left join public.profiles profile on profile.id = l.user_id
  where l.post_id = target_post_id
    and (before_at is null or (l.created_at,l.id) < (before_at,before_id))
  order by l.created_at desc,l.id desc limit page_size;
end $$;

create function public.get_post_comments(target_post_id uuid, before_at timestamptz default null,
  before_id uuid default null, page_size integer default 20)
returns table(id uuid, author_id uuid, author_state text, display_name text, avatar_path text,
  body text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare scope uuid := private.interaction_page_family(target_post_id,before_at,before_id,page_size);
begin
  return query
  select c.id, m.user_id,
    case when c.author_id is null then 'deleted' when m.user_id is null then 'former' else 'current' end,
    profile.display_name, profile.avatar_url, c.body, c.created_at
  from public.post_comments c
  left join public.family_members m on m.user_id = c.author_id and m.family_id = scope and not c.former_member
  left join public.profiles profile on profile.id = m.user_id
  where c.post_id = target_post_id and c.deleted_at is null
    and (before_at is null or (c.created_at,c.id) < (before_at,before_id))
  order by c.created_at desc,c.id desc limit page_size;
end $$;

revoke all on function
  public.get_post_interaction_summaries(uuid[]),
  public.set_post_like(uuid,boolean,uuid),
  public.create_post_comment(uuid,text,uuid,uuid),
  public.delete_post_comment(uuid,uuid),
  public.get_post_likers(uuid,timestamptz,uuid,integer),
  public.get_post_comments(uuid,timestamptz,uuid,integer)
  from public, anon, authenticated, service_role;
grant execute on function
  public.get_post_interaction_summaries(uuid[]),
  public.set_post_like(uuid,boolean,uuid),
  public.create_post_comment(uuid,text,uuid,uuid),
  public.delete_post_comment(uuid,uuid),
  public.get_post_likers(uuid,timestamptz,uuid,integer),
  public.get_post_comments(uuid,timestamptz,uuid,integer)
  to authenticated;
commit;

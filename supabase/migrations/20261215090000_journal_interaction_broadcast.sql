-- Reuse the canonical Family channel epoch, never the contributor-only chat room.
begin;
set local lock_timeout = '5s';

create function private.journal_topic(family uuid, epoch bigint)
returns text language sql immutable strict set search_path = '' as $$
  select pg_catalog.format('family:%s:journal:v%s',family,epoch);
$$;

create function public.get_journal_channel_version(target_family_id uuid,
  expected_membership_id uuid, expected_role text)
returns bigint language plpgsql stable security definer set search_path = '' as $$
declare epoch bigint;
begin
  select s.channel_version into epoch from private.family_chat_states s
    join public.family_members m using (family_id)
    where s.family_id=target_family_id and m.user_id=auth.uid()
      and m.interaction_membership_id=expected_membership_id
      and m.role in ('owner','member','viewer') and m.role::text=expected_role;
  if epoch is null then raise exception 'family not found' using errcode='42501'; end if;
  return epoch;
end $$;

create function private.can_receive_journal(requested_topic text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.family_members m
    join private.family_chat_states s using(family_id)
    where m.user_id=auth.uid() and m.role in ('owner','member','viewer')
      and requested_topic=private.journal_topic(s.family_id,s.channel_version));
$$;
revoke all on function private.journal_topic(uuid,bigint),
  public.get_journal_channel_version(uuid,uuid,text),private.can_receive_journal(text)
  from public,anon,authenticated,service_role;
grant execute on function public.get_journal_channel_version(uuid,uuid,text),
  private.can_receive_journal(text) to authenticated;
create policy "Current family can receive journal invalidations"
  on realtime.messages for select to authenticated using
  (extension='broadcast' and topic=(select realtime.topic()) and (select private.can_receive_journal((select realtime.topic()))));

-- The retiring room gets only a revalidation signal, never the next version.
create function private.rotate_journal_room()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb,'journal_rotated',
    private.journal_topic(old.family_id,old.channel_version),true);
  return null;
end $$;
create trigger journal_epoch_changed after update of channel_version on private.family_chat_states
  for each row when (old.channel_version is distinct from new.channel_version)
  execute function private.rotate_journal_room();

create function private.broadcast_journal_interaction()
returns trigger language plpgsql security definer set search_path = '' as $$
declare target uuid; room text;
begin
  target := case when tg_op='DELETE' then old.post_id else new.post_id end;
  -- Membership cleanup runs before rotation. Remaining clients reconcile on rejoin.
  if tg_table_name='post_likes' and tg_op='DELETE' then
    if not exists(select 1 from public.family_members m join public.pets t using(family_id)
      join public.posts p on p.pet_id=t.id where p.id=target and m.user_id=old.user_id)
      then return null; end if;
  end if;
  select private.journal_topic(s.family_id,s.channel_version) into room
    from public.posts p join public.pets t on t.id=p.pet_id
    join private.family_chat_states s on s.family_id=t.family_id
    where p.id=target for share of s;
  if room is not null then
    perform realtime.send(jsonb_build_object('post_id',target),
      case when tg_table_name='post_likes' then 'journal_likes' else 'journal_comments' end,
      room,true);
  end if;
  return null;
end $$;
revoke all on function private.rotate_journal_room(),private.broadcast_journal_interaction()
  from public,anon,authenticated,service_role;
create trigger journal_likes_changed after insert or delete on public.post_likes
  for each row execute function private.broadcast_journal_interaction();
create trigger journal_comments_changed after insert or delete or update of deleted_at,author_id on public.post_comments
  for each row execute function private.broadcast_journal_interaction();
commit;

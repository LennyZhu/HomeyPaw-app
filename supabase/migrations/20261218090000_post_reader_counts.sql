begin;

-- Same audience and reader eligibility as get_post_readers, in one read-only snapshot.
create function public.get_post_reader_counts(target_post_ids uuid[])
returns table(post_id uuid, reader_count bigint)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or not exists (select from auth.users where id = actor) then
    raise exception 'post not found' using errcode = '42501';
  end if;
  if target_post_ids is null or cardinality(target_post_ids) > 50 then
    raise exception 'expected up to 50 post ids' using errcode = '22023';
  end if;
  return query
  select p.id, count(profile.id)
  from public.posts p
  join public.pets pet on pet.id = p.pet_id
  join public.family_members caller on caller.family_id = pet.family_id
    and caller.user_id = actor and caller.role in ('owner','member','viewer')
  left join public.post_read_states receipt on receipt.post_id = p.id
    and receipt.user_id is distinct from p.author_id
  left join public.family_members reader on reader.family_id = pet.family_id
    and reader.user_id = receipt.user_id and reader.role in ('owner','member','viewer')
  left join public.profiles profile on profile.id = reader.user_id
  where p.id = any(target_post_ids)
  group by p.id;
end $$;

revoke execute on function public.get_post_reader_counts(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.get_post_reader_counts(uuid[]) to authenticated;

commit;

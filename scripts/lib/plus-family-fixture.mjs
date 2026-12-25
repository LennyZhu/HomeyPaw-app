// Only for synthetic schema-only SQL suites. Free families cannot hold the
// Owner, Member, Viewer and revoked-member fixtures at the same time.
export function withPlusFamily(seed, idFunction) {
  const marker = 'insert into public.family_members(';
  const index = seed.indexOf(marker);
  if (index < 0 || !['rv2_id', 'push_test_id'].includes(idFunction))
    throw Error('Expected synthetic membership fixture');
  return (
    seed.slice(0, index) +
    `
  do $fixture$
  declare
    customer uuid := gen_random_uuid();
    intent uuid := gen_random_uuid();
    subscription uuid := gen_random_uuid();
    family uuid := public.${idFunction}('family');
  begin
    if current_database() !~ '^homeypaw_(actual_care|chat_push)_verify_[0-9]+$' then
      raise exception 'Expected disposable verification database';
    end if;
    if to_regprocedure('private.family_member_plan(uuid,timestamptz)') is null then return; end if;
    insert into private.family_billing_config(monthly_product_id) values('synthetic.monthly');
    insert into private.family_billing_customers(id,user_id) values(customer,public.${idFunction}('owner'));
    insert into private.family_billing_intents(id,family_id,customer_id,product_id,status)
      values(intent,family,customer,'synthetic.monthly','fulfilled');
    insert into private.family_store_subscriptions(id,environment,store,original_transaction_id,rc_subscription_id,customer_id,family_id,intent_id,product_id,status,gives_access,auto_renewal_status,started_at,access_until,last_generation,checked_at)
      values(subscription,'SANDBOX','APP_STORE','synthetic-chain','synthetic-sub',customer,family,intent,'synthetic.monthly','active',true,'will_renew',now()-interval '1 day',now()+interval '2 hours',1,now());
    insert into private.family_media_entitlements(family_id,tier,starts_at,ends_at,ends_inclusive,source_reference,billing_subscription_id,billing_environment)
      values(family,'plus',now()-interval '1 day',now()+interval '2 hours',false,'synthetic-linked-grant',subscription,'SANDBOX');
  end $fixture$;
  ` +
    seed.slice(index)
  );
}

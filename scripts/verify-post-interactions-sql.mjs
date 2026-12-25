// Only the local Unix docker socket. Never use a linked Supabase project or copy user rows.
import strictAssert from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { promisify } from 'node:util';

let assertions = 0;
const assert = new Proxy(strictAssert, {
  get(target, key) {
    return (...args) => {
      assertions++;
      return target[key](...args);
    };
  },
});
const db = 'homeypaw_social_' + randomUUID().replaceAll('-', '');
const dockerArgs = ['exec', '-i', 'supabase_db_pawday'];
const env = { ...process.env };
delete env.DOCKER_HOST;
delete env.DOCKER_CONTEXT;
const options = {
  stdio: ['pipe', 'pipe', 'pipe'],
  encoding: 'utf8',
  timeout: 60000,
  maxBuffer: 32 * 1024 * 1024,
  env,
};
const docker = (args, input) =>
  execFileSync('docker', [...dockerArgs, ...args], {
    ...options,
    input,
  }).trim();
const psql = (database, user) => [
  'psql',
  '-X',
  '-qAt',
  '-v',
  'ON_ERROR_STOP=1',
  '-v',
  'VERBOSITY=verbose',
  '-U',
  user,
  '-d',
  database,
];
const sql = (query, user = 'postgres') => docker(psql(db, user), query);
const inspect = () =>
  docker(
    psql('postgres', 'postgres'),
    `
  begin read only;
  select max(version),to_regclass('public.post_comments'),to_regclass('public.post_likes')
  from supabase_migrations.schema_migrations; end;`,
  );
const context = execFileSync(
  'docker',
  ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'],
  options,
).trim();
assert.match(context, /^unix:\/\//);
const before = inspect();
const version = before.split('|')[0];
assert.match(version, /^\d{14}$/);
const migrations = new URL('../supabase/migrations/', import.meta.url);
const target = '20261214090000';
const broadcastVersion = '20261215090000';
assert.ok(version >= '20260929070417' && version <= '20261225150000');
const schema = docker([
  'pg_dump',
  '-U',
  'postgres',
  '-d',
  'postgres',
  '--schema-only',
]);
docker(['createdb', '-U', 'postgres', '-T', 'template0', db]);
try {
  sql(schema, 'supabase_admin');
  let pending;
  for (const file of readdirSync(migrations).sort()) {
    const stamp = file.slice(0, 14);
    if (!file.endsWith('.sql') || stamp <= version || stamp > target) continue;
    console.log('Scratch only:', file);
    const source = readFileSync(new URL(file, migrations), 'utf8');
    if (stamp === target) pending = source;
    else sql(source);
  }
  const [
    owner,
    member,
    outsider,
    family,
    other,
    pet,
    sibling,
    foreignPet,
    post,
    second,
    foreignPost,
    request,
  ] = Array.from({ length: 12 }, () => randomUUID());
  const memberships = new Map();
  const asUser = (
    id,
  ) => `set request.jwt.claim.role='authenticated'; set request.jwt.claim.sub='${id}';
 set request.headers='{"x-homeypaw-platform":"ios","x-homeypaw-app-version":"1.4.1","x-homeypaw-build":"99"}';
 set test.membership='${memberships.get(id) ?? '00000000-0000-0000-0000-000000000000'}';
 set role authenticated;`;
  const call = (id, stmt) => sql(asUser(id) + stmt);
  sql(`begin;
 insert into private.pre_cutover_release_lock(singleton,enabled) values(true,false);
 insert into public.app_release_policy(platform,minimum_app_version,minimum_build,enforce_mutation_gate) values('ios','1.2.0',9,true);
 insert into auth.users(id,raw_user_meta_data) values ('${owner}','{"display_name":"Owner"}'),('${member}','{"display_name":"Member"}'),('${outsider}','{"display_name":"Outsider"}');
 insert into public.families(id) values('${family}'),('${other}');
 insert into public.family_members(family_id,user_id,role) values('${family}','${owner}','owner'),('${family}','${member}','member'),('${other}','${outsider}','owner');
 insert into public.pets(id,name,species,family_id) values('${pet}','A','dog','${family}'),('${sibling}','B','cat','${family}'),('${foreignPet}','C','dog','${other}');
 insert into public.posts(id,pet_id,author_id,content) values('${post}','${pet}','${member}','A'),('${second}','${sibling}','${owner}','B'),('${foreignPost}','${foreignPet}','${outsider}','C');
 commit;`);
  if (version < target) {
    assert.ok(pending);
    sql(pending);
  }
  assert.equal(
    sql(
      'select count(distinct interaction_membership_id) from public.family_members;',
    ),
    '3',
  );
  assert.equal(sql('select count(*) from public.posts;'), '3');
  console.log('PASS: scratch migration and synthetic accounts');
  const refresh = (id, target = post) => {
    const token = call(
      id,
      `select membership_id from public.get_post_interaction_summaries(array['${target}']::uuid[]);`,
    );
    assert.match(token, /^[0-9a-f-]{36}$/);
    assert.notEqual(token, memberships.get(id));
    memberships.set(id, token);
  };
  refresh(owner);
  refresh(member);
  refresh(outsider, foreignPost);
  const like = (id = post, value = true) =>
    `select like_count,comment_count,liked_by_me from public.set_post_like('${id}',${value},current_setting('test.membership')::uuid);`;
  const add = (body = 'Hello 🐾', key = request, id = post) =>
    `select public.create_post_comment('${id}','${body}','${key}',current_setting('test.membership')::uuid);`;
  const remove = (id) =>
    `select public.delete_post_comment('${id}',current_setting('test.membership')::uuid);`;
  const summary = `select like_count,comment_count,liked_by_me from public.get_post_interaction_summaries(array['${post}']::uuid[]);`;
  const comments = `public.get_post_comments('${post}')`;
  const likers = `public.get_post_likers('${post}')`;
  const denied = (user, query, expected = '42501') =>
    assert.throws(
      () => call(user, query),
      (e) => e.stderr.includes(expected),
      query,
    );
  assert.equal(
    call(
      member,
      `select interaction_membership_id from public.family_members
      where user_id=auth.uid() and family_id='${family}';`,
    ),
    memberships.get(member),
  );
  denied(
    member,
    `update public.family_members set interaction_membership_id=gen_random_uuid() where user_id=auth.uid();`,
  );
  denied(
    member,
    `insert into public.family_members(family_id,user_id,role,interaction_membership_id)
    values ('${other}',auth.uid(),'member',gen_random_uuid());`,
  );
  denied(member, `set test.membership='${memberships.get(owner)}'; ${like()}`);
  assert.equal(
    sql(`select has_column_privilege('authenticated','public.family_members',
      'interaction_membership_id','INSERT,UPDATE');`),
    'f',
  );
  assert.equal(
    sql(`select count(*) from pg_proc p where pronamespace='public'::regnamespace
      and has_function_privilege('authenticated',p.oid,'EXECUTE')
      and prosrc ~* '(set|insert into)[^;]*interaction_membership_id[[:space:]]*(=|,|\\))'
      and proname not in ('get_post_interaction_summaries');`),
    '0',
  );
  const parallel = (stmt) =>
    promisify(execFile)(
      'docker',
      [...dockerArgs, ...psql(db, 'postgres'), '-c', stmt],
      { ...options, timeout: 15000 },
    ).then((r) => r.stdout.trim());
  const rejoin = () =>
    sql(
      `insert into public.family_members(family_id,user_id,role) values('${family}','${member}','member');`,
    );
  assert.equal(
    sql(
      `select count(*) from pg_class where oid in ('public.post_likes'::regclass,'public.post_comments'::regclass) and relrowsecurity;`,
    ),
    '2',
  );
  for (const rel of ['post_likes', 'post_comments']) {
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal(
        sql(
          `select has_table_privilege('${role}','public.${rel}','SELECT,INSERT,UPDATE,DELETE,TRUNCATE');`,
        ),
        'f',
      );
    }
    denied(member, `select * from public.${rel};`);
  }
  assert.equal(
    sql(`select count(*) from pg_proc p where pronamespace='public'::regnamespace
 and proname in ('set_post_like','get_post_interaction_summaries','get_post_likers','get_post_comments','create_post_comment','delete_post_comment')
 and prosecdef and proconfig @> array['search_path=""']
 and not exists(select from aclexplode(p.proacl) a where a.grantee=0 and a.privilege_type='EXECUTE')
 and not has_function_privilege('anon',p.oid,'EXECUTE')
 and not has_function_privilege('service_role',p.oid,'EXECUTE')
 and has_function_privilege('authenticated',p.oid,'EXECUTE');`),
    '6',
  );
  assert.equal(call(member, summary), '0|0|f');
  assert.equal(
    call(
      member,
      'select count(*) from public.get_post_interaction_summaries(array[]::uuid[]);',
    ),
    '0',
  );
  for (const stmt of [
    summary,
    like(),
    add(),
    remove(randomUUID()),
    `select * from ${comments};`,
    `select * from ${likers};`,
  ]) {
    assert.throws(
      () =>
        sql(
          "set role authenticated; set test.membership='" +
            randomUUID() +
            "';" +
            stmt,
        ),
      /42501/,
    );
  }
  for (const id of [foreignPost, randomUUID()]) {
    for (const stmt of [
      like(id),
      add('invalid', randomUUID(), id),
      `select * from public.get_post_likers('${id}');`,
      `select * from public.get_post_comments('${id}');`,
    ]) {
      assert.throws(
        () => call(member, stmt),
        (e) => e.stderr.includes('42501: post not found'),
      );
    }
  }
  assert.equal(
    call(
      member,
      `select count(*) from public.get_post_interaction_summaries(array['${post}','${post}','${second}','${foreignPost}']::uuid[]);`,
    ),
    '2',
  );
  denied(
    member,
    `select * from public.get_post_interaction_summaries(array_fill('${post}'::uuid,array[51]));`,
    '22023',
  );
  denied(
    member,
    `select * from public.get_post_comments('${post}',now());`,
    '22023',
  );
  denied(
    member,
    `select * from public.get_post_likers('${post}',null,null,51);`,
    '22023',
  );
  denied(member, `set request.headers='{}'; ${like()}`, 'APP_UPDATE_REQUIRED');
  sql('update private.pre_cutover_release_lock set enabled=true;');
  denied(owner, add(), 'PRE_CUTOVER_RELEASE_LOCK');
  sql('update private.pre_cutover_release_lock set enabled=false;');
  for (const query of [
    like(),
    add(),
    `select * from ${comments};`,
    `select * from ${likers};`,
  ])
    denied(outsider, query);
  assert.equal(call(outsider, summary), '');
  console.log(
    'PASS: grants, RLS, release gates, mixed batches and cross-family denials',
  );

  // Roll back synthetic volume before the lifecycle cases. Capture nested
  // plans, because EXPLAIN alone reports only a PL/pgSQL Function Scan.
  const batch = Array.from({ length: 1000 }, () => randomUUID());
  const targets = (ids) => `array['${ids.join("','")}']::uuid[]`;
  const query = (ids) =>
    `select * from public.get_post_interaction_summaries(${targets(ids)})`;
  const mixed = [batch[0], batch[0], batch[1], foreignPost, randomUUID()];
  const cases = [
    ['10', query(batch.slice(0, 10)), 10],
    ['50', query(batch.slice(0, 50)), 50],
    ['duplicate', query([batch[0], batch[0]]), 1],
    ['mixed', query(mixed), 2],
    [
      'comments',
      `select * from public.get_post_comments('${batch[0]}', now()+interval '1 day','${post}',20)`,
      20,
    ],
    [
      'likers',
      `select * from public.get_post_likers('${batch[0]}', now()+interval '1 day','${post}',20)`,
      2,
    ],
  ];
  const plans = spawnSync(
    'docker',
    [...dockerArgs, ...psql(db, 'supabase_admin')],
    {
      ...options,
      input: `
  load 'auto_explain';
  begin;
  set session authorization postgres;
  insert into public.posts(id,pet_id,author_id,content)
    select id,'${pet}','${owner}','sample' from unnest(${targets(batch)}) id;
  insert into public.post_likes(post_id,user_id)
    select id,u from unnest(${targets(batch)}) id cross join unnest(${targets([owner, member])}) u;
  insert into public.post_comments(post_id,author_id,client_comment_id,body)
    select id,'${member}',gen_random_uuid(),'sample' from unnest(${targets(batch)}) id cross join generate_series(1,25);
  analyze public.post_comments; analyze public.posts; analyze public.post_likes;
  reset session authorization;
  set client_min_messages=log;
  set auto_explain.log_nested_statements=on;
  set auto_explain.log_analyze=on;
  set auto_explain.log_timing=off;
  set auto_explain.log_min_duration=0;
  ${asUser(member)}
  ${cases.map(([, q]) => 'explain (analyze,buffers,format json) ' + q + ';').join('\n')}
  select count(*) from (${query(batch.slice(0, 50))}) x
    where like_count=2 and comment_count=25 and liked_by_me;
  select count(*) from pg_locks where pid=pg_backend_pid() and locktype='advisory';
  rollback;`,
    },
  );
  if (plans.status !== 0)
    throw Error(plans.stderr?.slice(-1000) ?? String(plans.error));
  const results = JSON.parse(
    '[' +
      plans.stdout
        .trim()
        .replaceAll(']\n[', '],[')
        .replace(/\]\n50\n0$/, ']') +
      ']',
  );
  assert.ok(plans.stdout.trim().endsWith(']\n50\n0'));
  for (const [i, [name, , rows]] of cases.entries()) {
    const result = results[i][0];
    assert.equal(result.Plan['Actual Rows'], rows);
    console.log(name, rows, 'rows', result['Execution Time'], 'ms');
  }
  const indexes = [
    ...new Set(
      [
        ...plans.stderr.matchAll(
          /Index (?:Only )?Scan (?:Backward )?using (\w+)|Bitmap Index Scan on (\w+)/g,
        ),
      ].map((m) => m[1] ?? m[2]),
    ),
  ];
  console.log('Nested plan indexes', indexes.join(', '));
  console.log(
    [
      ...new Set(
        plans.stderr
          .split('\n')
          .filter((line) =>
            /Scan .*on post_(likes|comments)|Aggregate .*actual rows/.test(
              line,
            ),
          )
          .map((line) => line.trim()),
      ),
    ]
      .slice(0, 14)
      .join('\n'),
  );
  for (const line of plans.stderr
    .split('\n')
    .filter((line) =>
      /Index .*Scan .*post_(likes|comments).*loops=1\)/.test(line),
    )
    .slice(-5))
    console.log('Index detail', line.trim());
  assert.match(plans.stderr, /post_comments_page/);
  assert.match(plans.stderr, /post_likes_page/);
  denied(
    member,
    'explain (analyze) ' + query(batch.slice(0, 51)) + ';',
    '22023',
  );
  console.log(
    'PASS: batch plans, counts, index coverage and zero advisory locks',
  );

  if (version < broadcastVersion)
    sql(
      readFileSync(
        new URL('20261215090000_journal_interaction_broadcast.sql', migrations),
        'utf8',
      ),
    );
  if (version < '20261216090000')
    sql(
      readFileSync(
        new URL('20261216090000_journal_notifications.sql', migrations),
        'utf8',
      ),
    );
  if (version < '20261217090000')
    sql(
      readFileSync(
        new URL('20261217090000_journal_interaction_push.sql', migrations),
        'utf8',
      ),
    );
  if (version < '20261218090000')
    sql(
      readFileSync(
        new URL('20261218090000_post_reader_counts.sql', migrations),
        'utf8',
      ),
    );
  if (version < '20261225150000')
    sql(
      readFileSync(
        new URL(
          '20261225150000_journal_replies_family_notifications.sql',
          migrations,
        ),
        'utf8',
      ),
    );
  assert.equal(
    sql(
      `select has_function_privilege('anon','public.create_post_reply(uuid,text,uuid,uuid,uuid)','execute'),has_function_privilege('authenticated','private.write_journal_comment(uuid,text,uuid,uuid,uuid)','execute');`,
    ),
    'f|f',
  );
  const counts = `public.get_post_reader_counts(array['${post}','${post}','${second}','${foreignPost}']::uuid[])`;
  assert.equal(
    call(owner, `select count(*),sum(reader_count) from ${counts};`),
    '2|0',
  );
  assert.equal(call(outsider, `select post_id from ${counts};`), foreignPost);
  assert.equal(sql('select count(*) from public.post_read_states;'), '0');
  assert.equal(
    sql(`begin; ${asUser(owner)} do $$begin perform public.mark_post_read('${post}'); end$$;
    select reader_count,(select count(*) from public.get_post_readers('${post}')) from ${counts} where post_id='${post}'; rollback;`),
    '1|1',
  );
  assert.equal(
    sql(
      "select has_function_privilege('anon','public.get_post_reader_counts(uuid[])','execute')",
    ),
    'f',
  );
  const countInbox = 'select public.get_my_notification_unread_count();';
  const notices = 'public.get_my_notifications()';
  denied(member, 'select * from private.journal_notifications;');
  assert.equal(
    sql(
      "select has_function_privilege('anon','public.get_my_notifications(timestamptz,uuid)','execute')",
    ),
    'f',
  );
  assert.equal(call(member, countInbox), '0');
  const epochQuery = (role) =>
    `select public.get_journal_channel_version('${family}',current_setting('test.membership')::uuid,'${role}');`;
  const epoch = call(member, epochQuery('member'));
  assert.match(epoch, /^[1-9][0-9]*$/);
  const room = `family:${family}:journal:v${epoch}`;
  const receive = `select private.can_receive_journal('${room}');`;
  assert.equal(call(member, receive), 't');
  assert.equal(call(outsider, receive), 'f');
  denied(outsider, epochQuery('owner'));
  denied(member, epochQuery('viewer'));
  assert.equal(
    call(
      member,
      `select private.can_receive_journal('family:${family}:chat:v${epoch}');`,
    ),
    'f',
  );
  assert.equal(
    sql(`begin; update public.family_members set role='viewer' where user_id='${member}';
    ${asUser(member)} ${receive} select private.can_receive_journal('family:${family}:journal:v'||public.get_journal_channel_version('${family}',current_setting('test.membership')::uuid,'viewer'));rollback;`),
    'f\nt',
  );
  assert.equal(
    sql(
      `begin; delete from public.family_members where user_id='${member}';${asUser(member)} ${receive} rollback;`,
    ),
    'f',
  );
  const probeRoom = (user) =>
    sql(`begin;
    select realtime.send('{}'::jsonb,'journal_likes','${room}',true);
    select realtime.send('{}'::jsonb,'journal_likes','family:${other}:journal:v1',true);
    ${asUser(user)} set local realtime.topic='${room}';
    select count(*) from realtime.messages where event='journal_likes';rollback;`);
  assert.equal(probeRoom(member), '1');
  assert.equal(probeRoom(outsider), '0');
  denied(
    member,
    `set realtime.topic='${room}'; insert into realtime.messages(topic,event,extension,private,payload) values('${room}','journal_likes','broadcast',true,'{}');`,
  );
  assert.equal(
    sql(`begin; delete from public.family_members where user_id='${member}';
    select count(*) from realtime.messages where topic='${room}' and event='journal_rotated' and private and payload-'id'='{}'::jsonb; rollback;`),
    '1',
  );
  const events =
    sql(`begin;${asUser(member)} ${like()} ${like()} ${like(post, false)}
    select public.create_post_comment('${post}','private','${request}',current_setting('test.membership')::uuid) as cid \\gset
    select public.delete_post_comment(:'cid',current_setting('test.membership')::uuid);
    reset role;
    select event,private,payload-'id'=jsonb_build_object('post_id','${post}'::uuid) from realtime.messages where topic='${room}' order by event;
    rollback;`);
  assert.deepEqual(events.split('\n').slice(-4), [
    'journal_comments|t|t',
    'journal_comments|t|t',
    'journal_likes|t|t',
    'journal_likes|t|t',
  ]);
  assert.equal(
    events.split('\n').filter((x) => x.startsWith('journal_')).length,
    4,
  );
  console.log('PASS: journal broadcasts, viewer rotation and isolation');
  const concurrent = (stmt) =>
    Promise.all([1, 2, 3].map(() => parallel(asUser(member) + stmt)));
  assert.deepEqual(await concurrent(like()), Array(3).fill('1|0|t'));
  const ids = await concurrent(add());
  assert.equal(new Set(ids).size, 1);
  const first = ids[0];
  assert.equal(call(member, add('  Hello 🐾  ')), first);
  denied(member, add('different'), '22023');
  denied(member, add('Hello 🐾', request, second), '22023');
  denied(member, add(' \n　  ', randomUUID()), '22023');
  denied(member, add('🐾'.repeat(501), randomUUID()), '22023');
  const long = call(member, add('🐾'.repeat(500), randomUUID()));
  assert.equal(call(owner, like()), '2|2|t');
  const theirs = call(owner, add('Owner comment'));
  assert.equal(call(member, summary), '2|3|t');
  assert.equal(call(member, `select count(*) from ${likers};`), '2');
  assert.equal(call(member, countInbox), '2');
  assert.equal(call(owner, countInbox), '3');
  assert.equal(
    call(owner, `select count(*) from ${notices} where actor_name='Owner';`),
    '0',
  );
  assert.equal(call(outsider, countInbox), '0');
  // All queue claims and fake Expo registrations run exclusively in the scratch DB.
  const register = (suffix, modern = true) =>
    `select public.register_push_device('installation-0000-${suffix}','ExpoPushToken[social0000${suffix}]','ios','1.4.1',true${modern ? ',true' : ''});`;
  const device = call(member, register('author'));
  const oldDevice = call(member, register('old', false));
  const senderDevice = call(owner, register('sender'));
  const strangerDevice = call(outsider, register('other'));
  const eligible = (deviceId, recipient, kind = 'journal_comment') =>
    `select private.is_family_notification_recipient(id,'${deviceId}','${recipient}') from private.family_notification_outbox where actor_user_id='${owner}' and event_type='${kind}' and journal_post_id='${post}';`;
  assert.equal(sql(eligible(device, member)), 't');
  assert.equal(sql(eligible(device, member, 'journal_like')), 't');
  assert.equal(sql(eligible(oldDevice, member)), 'f');
  assert.equal(sql(eligible(senderDevice, owner)), 'f');
  assert.equal(sql(eligible(strangerDevice, outsider)), 'f');
  assert.equal(
    sql(
      `begin; update public.family_members set role='viewer' where user_id='${member}';${eligible(device, member)}rollback;`,
    ),
    'f',
  );
  assert.equal(
    sql(
      `begin; ${asUser(owner)} ${like(post, false)} ${remove(theirs)} reset role; ${eligible(device, member)} ${eligible(device, member, 'journal_like')} rollback;`,
    )
      .split('\n')
      .slice(-2)
      .join(','),
    'f,f',
  );
  assert.equal(call(member, register('author', false)), device);
  assert.equal(sql(eligible(device, member)), 'f');
  assert.equal(call(member, register('author')), device);
  const worker =
    "set request.jwt.claim.role='service_role';set role service_role;";
  const existingPush = sql(String.raw`begin;
    update private.family_notification_outbox set available_at=now()+interval '1 hour';
    ${asUser(owner)}
    select id as message_id from public.send_family_chat_message('${family}',gen_random_uuid(),'Chat fixture') \gset
    reset role; reset request.headers; reset request.jwt.claim.role; reset request.jwt.claim.sub;
    insert into private.family_notification_outbox(event_type,activity_kind,actor_user_id,source_id,pet_id)
      values ('care_log_created','care','${owner}',gen_random_uuid(),'${pet}'),
             ('reminder_created','reminder','${owner}',gen_random_uuid(),'${pet}');
    ${worker}
    do $$ declare event record; target record; total int;
    begin
      for i in 1..3 loop
        select * into strict event from public.claim_family_notification_event();
        if event.event_type not in ('chat_message','care_log_created','reminder_created') then raise exception 'unexpected event';end if;
        total:=0;
        for target in select * from public.claim_family_notification_targets(event.event_id) loop
          if target.push_device_id not in ('${oldDevice}','${device}') or not public.validate_family_notification_delivery(target.delivery_id) then raise exception 'wrong device'; end if;
          total:=total+1;
        end loop;
        if total<>2 then raise exception 'incorrect recipients';end if;
      end loop;
    end $$;
    reset role;
    select string_agg(distinct event_type,',' order by event_type) from private.family_notification_outbox where status='processing';
    rollback;`);
  assert.equal(existingPush, 'care_log_created,chat_message,reminder_created');
  console.log(
    'PASS: existing Chat, Care and Reminder deliveries on both pre-SOCIAL-08 and new devices.',
  );
  const claim = sql(String.raw`begin;
    update private.family_notification_outbox set available_at=now()+interval '1 hour' where event_type<>'journal_comment' or actor_user_id<>'${owner}';
    ${worker}
    select event_id as eid from public.claim_family_notification_event() \gset
    select delivery_id as did from public.claim_family_notification_targets(:'eid') \gset
    select public.validate_family_notification_delivery(:'did');
    reset role; ${asUser(member)} select public.mark_all_my_notifications_read();
    reset role; ${worker}
    select public.validate_family_notification_delivery(:'did');
    rollback;`);
  assert.deepEqual(claim.split('\n').filter(Boolean), ['t', 'f']);
  assert.equal(
    sql(
      `select count(*) from private.family_notification_outbox where actor_user_id='${owner}' and event_type in ('journal_like','journal_comment');`,
    ),
    '2',
  );
  console.log(
    'PASS: interaction Push recipient, capabilities, legacy downgrade, cancellation, claim and pre-send read check',
  );
  // Rolled back Plus fixture for three active members, matching post-read tests.
  const [customer, intent, sub, third] = Array.from({ length: 4 }, () =>
    randomUUID(),
  );
  const oldLike = call(member, `select id from ${notices} where kind='like';`);
  const threeMembers = `
  insert into private.family_billing_config(monthly_product_id) values('synthetic.monthly');
insert into private.family_billing_customers(id,user_id) values('${customer}','${owner}');
insert into private.family_billing_intents(id,family_id,customer_id,product_id,status)
values('${intent}','${family}','${customer}','synthetic.monthly','fulfilled');
insert into private.family_store_subscriptions(id,environment,store,original_transaction_id,rc_subscription_id,customer_id,family_id,intent_id,product_id,status,gives_access,auto_renewal_status,started_at,access_until,last_generation,checked_at)
values('${sub}','SANDBOX','APP_STORE','synthetic-chain','synthetic-sub','${customer}','${family}','${intent}','synthetic.monthly','in_grace_period',true,'will_renew',now()-interval '1 day',now()+interval '2 hours',1,now());
insert into private.family_media_entitlements(family_id,tier,starts_at,ends_at,ends_inclusive,source_reference,billing_subscription_id,billing_environment)
values('${family}','plus',now()-interval '1 day',now()+interval '2 hours',false,'synthetic-linked-grant','${sub}','SANDBOX');

  insert into auth.users(id,raw_user_meta_data) values('${third}','{"display_name":"Third"}');
  insert into public.family_members(family_id,user_id,role) values('${family}','${third}','member');
  `;
  const grouped = sql(`begin; ${threeMembers}
  insert into public.post_likes(post_id,user_id) values('${post}','${third}');
  insert into private.push_devices(user_id,installation_id,expo_push_token,platform,app_version,interaction_push_v1)
  values('${third}','installation-0000-third','ExpoPushToken[social0000third]','ios','1.4.1',true);
  select count(*) from private.family_notification_outbox e cross join private.push_devices d
    where d.user_id='${third}' and e.journal_post_id='${post}' and private.is_family_notification_recipient(e.id,d.id,d.user_id);
  ${asUser(member)}
  select actor_count,unread from ${notices} where kind='like';
  select public.open_my_notification('${oldLike}');
  ${countInbox}
  select public.open_my_notification(id) from ${notices} where kind='like';
  ${countInbox}
  reset role; reset request.headers; reset request.jwt.claim.role; reset request.jwt.claim.sub;
  insert into public.post_comments(post_id,author_id,client_comment_id,body)
    select '${post}','${third}',gen_random_uuid(),'pagination' from generate_series(1,21);
  select count(*) from private.family_notification_outbox e join private.journal_notifications n on n.id=e.source_id where e.journal_post_id='${post}' and n.recipient='${member}';
  ${asUser(member)}
  with page as (select * from ${notices}), cursor_row as
    (select * from page order by created_at,id limit 1)
  select count(distinct id) from (select id from page union all
    select n.id from cursor_row c cross join lateral public.get_my_notifications(c.created_at,c.id) n) pages;
  reset role; reset request.headers; reset request.jwt.claim.role; reset request.jwt.claim.sub;
  delete from public.family_members where user_id='${third}';
  ${asUser(member)}
  with page as (select * from ${notices}), cursor_row as
    (select * from page order by created_at,id limit 1)
  select count(distinct id) from (select * from page union all
    select n.* from cursor_row c cross join lateral public.get_my_notifications(c.created_at,c.id) n) pages
    where actor_state='former' and actor_name is null and avatar_path is null;
  rollback;`);
  assert.deepEqual(grouped.split('\n'), [
    '0',
    '2|t',
    post,
    '2',
    post,
    '1',
    '3',
    '23',
    '21',
  ]);
  console.log(
    'PASS: grouped likes, concurrent unread preservation, two pages and historical privacy',
  );
  const replyKey = randomUUID();
  const replySql = (target, parent) =>
    `public.create_post_reply('${target}','reply','${replyKey}',current_setting('test.membership')::uuid,'${parent}')`;
  const reset =
    'reset role; reset request.headers; reset request.jwt.claim.role; reset request.jwt.claim.sub;';
  const rollout = sql(`begin;
    ${threeMembers}
    insert into private.push_devices(user_id,installation_id,expo_push_token,platform,app_version,interaction_push_v1)
    values('${third}','installation-0000-third','ExpoPushToken[social0000third]','ios','1.5.1',true);
    ${asUser(member)}
    select ${replySql(post, theirs)} = ${replySql(post, theirs)};
    select reply_state,reply_to_id='${theirs}' from ${comments} where body='reply';
    do $$begin
      begin perform ${replySql(post, first)}; raise exception 'rebound reply'; exception when invalid_parameter_value then null; end;
      begin perform ${replySql(second, theirs)}; raise exception 'cross-post reply'; exception when invalid_parameter_value then null; end;
    end$$;
    ${reset}
    insert into public.post_likes(post_id,user_id) values('${second}','${member}');
    select count(*),count(distinct recipient),count(*) filter(where recipient in ('${member}','${outsider}'))
    from private.journal_notifications where comment_id in (select id from public.post_comments where body='reply') or post_id='${second}';
    select count(*) from private.family_notification_outbox e cross join private.push_devices d
      where e.event_type in ('journal_like','journal_comment') and d.user_id='${third}' and private.is_family_notification_recipient(e.id,d.id,d.user_id);
    update public.family_members set role='viewer' where user_id='${third}';
    select count(*) from private.family_notification_outbox e cross join private.push_devices d
      where e.event_type in ('journal_like','journal_comment') and d.user_id='${third}' and private.is_family_notification_recipient(e.id,d.id,d.user_id);
    ${asUser(third)} ${countInbox}
    ${reset} ${asUser(owner)} ${remove(theirs)}
    select reply_state,reply_name is null from ${comments} where body='reply';
    ${reset} delete from public.family_members where user_id='${third}';
    select count(*) from private.journal_notifications where recipient='${third}';
    rollback;`);
  assert.deepEqual(rollout.split('\n').filter(Boolean), [
    't',
    'current|t',
    '4|2|0',
    '2',
    '0',
    '2',
    'removed|t',
    '0',
  ]);
  console.log(
    'PASS: scoped replies, idempotency, family fanout, viewer inbox, push isolation and removal',
  );
  const notice = call(
    member,
    `select id from ${notices} where kind='comment';`,
  );
  assert.match(notice, /^[0-9a-f-]{36}$/);
  const open = `select public.open_my_notification('${notice}');`;
  assert.equal(call(outsider, open), '');
  assert.equal(call(member, countInbox), '2');
  assert.equal(call(member, open), post);
  assert.equal(call(member, countInbox), '1');
  call(member, 'select public.mark_all_my_notifications_read();');
  assert.equal(call(member, countInbox), '0');
  assert.equal(call(member, `select count(*) from ${notices};`), '2');
  assert.equal(
    sql(
      `begin; ${asUser(owner)} ${like(post, false)} ${remove(theirs)} reset role; ${asUser(member)} select count(*) from ${notices}; rollback;`,
    )
      .split('\n')
      .at(-1),
    '0',
  );
  assert.equal(
    sql(
      `begin; delete from public.family_members where user_id='${member}'; select count(*) from private.journal_notifications where recipient='${member}'; rollback;`,
    ),
    '0',
  );
  console.log(
    'PASS: recipient isolation, no self alerts, mark one/all, unlike, deletion and revocation',
  );
  denied(member, remove(theirs));
  denied(outsider, remove(first));
  for (const [table, rpc, count] of [
    ['post_comments', 'get_post_comments', 3],
    ['post_likes', 'get_post_likers', 2],
  ]) {
    sql(`update public.${table} set created_at='2026-01-01T12:00:00Z';`);
    let cursor = 'null,null';
    const actual = [];
    for (let i = 0; i <= count; i++) {
      const row = call(
        member,
        `select id,created_at from public.${rpc}('${post}',${cursor},1);`,
      );
      if (!row) break;
      const [id, date] = row.split('|');
      actual.push(id);
      cursor = `'${date}','${id}'`;
    }
    assert.equal(actual.length, count);
    assert.equal(new Set(actual).size, count);
    assert.deepEqual(actual, [...actual].sort().reverse());
  }
  call(owner, remove(long));
  call(owner, remove(long));
  assert.equal(
    sql(`select body is null from public.post_comments where id='${long}';`),
    't',
  );
  assert.equal(call(member, summary), '2|2|t');
  console.log(
    'PASS: concurrent self-like and comment retries, 500 code points, cursor ties and owner moderation',
  );

  sql(
    `update public.family_members set role='viewer' where user_id='${member}';`,
  );
  assert.equal(call(member, `select count(*) from ${comments};`), '2');
  assert.equal(call(member, `select count(*) from ${likers};`), '2');
  denied(member, like(second));
  denied(member, add('viewer', randomUUID()));
  denied(member, remove(theirs));
  assert.equal(call(member, like(post, false)), '1|2|f');
  assert.equal(call(member, like(post, false)), '1|2|f');
  call(member, remove(first));
  sql(
    `update public.family_members set role='member' where user_id='${member}';`,
  );
  denied(member, add(), '22023');
  assert.equal(call(member, summary), '1|1|f');
  const history = call(member, add('Family memory', randomUUID()));
  call(member, like());
  call(member, like(second));
  const actor = `select author_state,author_id is null,display_name is null,avatar_path is null from ${comments} where id='${history}';`;
  assert.equal(call(owner, actor), 'current|f|f|t');
  const late = add('delayed', randomUUID());
  call(member, `select public.leave_family('${family}');`);
  assert.equal(call(owner, actor), 'former|t|t|t');
  assert.equal(
    sql(`select count(*) from public.post_likes where user_id='${member}';`),
    '0',
  );
  denied(member, remove(history));
  denied(member, like());
  denied(member, late);
  rejoin();
  assert.equal(call(owner, actor), 'former|t|t|t');
  denied(member, like());
  denied(member, late);
  denied(member, remove(history));
  refresh(member);
  assert.equal(call(member, like()), '2|2|t');
  const fresh = call(member, add('fresh', randomUUID()));
  call(member, remove(fresh));
  assert.equal(call(owner, actor), 'former|t|t|t');
  console.log(
    'PASS: viewer withdrawal only, deletion replay blocked, former identity frozen across rejoin',
  );

  const barrier = 100000000 + process.pid;
  async function raceRevocation(user, revoke) {
    const removing = parallel(
      asUser(user) +
        `begin; ${revoke} select pg_advisory_xact_lock(${barrier}); select pg_sleep(1.5); commit;`,
    );
    try {
      let locked = false;
      for (let n = 0; n < 40; n++) {
        if (
          sql(
            `select exists(select 1 from pg_locks where database=(select oid from pg_database where datname=current_database()) and locktype='advisory' and classid=0 and objid=${barrier} and granted);`,
          ) === 't'
        ) {
          locked = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      assert.ok(locked, 'removal transaction did not reach barrier');
      await Promise.all(
        [like(), add('late', randomUUID())].map((stmt) =>
          assert.rejects(parallel(asUser(member) + stmt), /42501/),
        ),
      );
    } finally {
      await removing;
    }
  }
  await raceRevocation(
    owner,
    `select public.remove_family_member('${family}','${member}');`,
  );
  assert.equal(call(member, summary), '');
  assert.equal(call(owner, summary), '1|2|t');
  denied(member, like());
  denied(member, late);
  rejoin();
  denied(member, like());
  denied(member, late);
  refresh(member);
  call(member, like());
  await raceRevocation(member, 'select public.prepare_account_deletion();');
  assert.equal(
    sql(`select count(*) from auth.users where id='${member}';`),
    '1',
  );
  assert.throws(rejoin, /ACCOUNT_DELETION/);
  denied(member, like());
  denied(member, add('after prepare', randomUUID()));
  assert.equal(
    sql(
      `select count(*) from public.post_comments where author_id is null and client_comment_id is not null;`,
    ),
    '0',
  );
  assert.equal(call(owner, actor), 'deleted|t|t|t');
  assert.equal(
    sql(
      `select count(*) from public.post_comments where author_id='${member}';`,
    ),
    '0',
  );
  assert.equal(
    call(member, 'select public.prepare_account_deletion();'),
    'prepared',
  );
  sql(
    `set session authorization supabase_auth_admin;
     delete from auth.users where id='${member}';`,
    'supabase_admin',
  );
  assert.equal(
    sql(`select count(*) from auth.users where id='${member}';`),
    '0',
  );
  assert.equal(call(owner, actor), 'deleted|t|t|t');
  assert.equal(call(owner, summary), '1|2|t');
  assert.equal(sql('select count(*) from public.post_read_states;'), '0');
  call(owner, like(second));
  call(owner, add('pet cascade', randomUUID(), second));
  sql(
    `set role service_role; set request.jwt.claim.role='service_role'; delete from public.posts where id='${post}';`,
  );
  assert.equal(
    sql(`select count(*) from public.post_comments where post_id='${post}';`),
    '0',
  );
  denied(owner, like());
  sql(`delete from public.pets where id='${sibling}';`);
  assert.equal(
    sql(
      'select (select count(*) from public.post_likes)+(select count(*) from public.post_comments);',
    ),
    '0',
  );
  assert.equal(
    call(
      outsider,
      `select count(*) from public.get_post_comments('${foreignPost}');`,
    ),
    '0',
  );
  call(outsider, like(foreignPost));
  call(outsider, add('Family cascade', randomUUID(), foreignPost));
  denied(
    outsider,
    'select public.prepare_account_deletion();',
    'ACCOUNT_OWNS_FAMILY',
  );
  assert.equal(call(outsider, like(foreignPost)), '1|1|t');
  assert.equal(
    call(outsider, `select public.delete_family('${other}');`),
    'deleted',
  );
  assert.equal(
    sql(
      'select (select count(*) from public.post_likes)+(select count(*) from public.post_comments);',
    ),
    '0',
  );
  console.log(
    'PASS: concurrent revocation, account erasure, read isolation, post, pet and family cascades',
  );
} finally {
  docker(['dropdb', '-U', 'postgres', '--force', db]);
  assert.equal(inspect(), before);
  console.log(
    'Scratch database removed. Local migration baseline unchanged:',
    version,
  );
}
console.log('PASS assertions:', assertions);

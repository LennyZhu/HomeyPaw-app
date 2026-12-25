// Transport contract only. The full migration, RLS and lifecycle run in verify:post-interactions-sql.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { QueryClient } from '@tanstack/react-query';
import { probeInteractions } from '../src/features/posts/interactions/interaction-rpc.ts';

const host =
  process.platform === 'darwin'
    ? 'unix://' + homedir() + '/.docker/run/docker.sock'
    : 'unix:///var/run/docker.sock';
const docker = (args, input) =>
  execFileSync('docker', ['--host', host, ...args], {
    input,
    encoding: 'utf8',
    stdio: 'pipe',
    timeout: 30000,
  }).trim();
const containers = [];
function start(network, ...args) {
  const id = docker([
    'run',
    '--pull=never',
    '--detach',
    '--network',
    network,
    ...args,
  ]);
  containers.push(id);
  return id;
}
async function until(fn) {
  for (let i = 0; i < 60; i++) {
    try {
      return fn();
    } catch (e) {
      if (i === 59) throw e;
    }
    await sleep(100);
  }
}
const client = new QueryClient();
try {
  const db = start(
    'none',
    '--tmpfs',
    '/tmp:rw,mode=1777',
    '--user',
    'postgres',
    '--entrypoint',
    '/bin/sh',
    'public.ecr.aws/supabase/postgres:17.11.0.003',
    '-c',
    'initdb -D /tmp/db --auth=trust >/tmp/init.log && exec postgres -D /tmp/db -k /tmp -h 127.0.0.1',
  );
  const sql = (q) =>
    docker(
      [
        'exec',
        '-i',
        db,
        'psql',
        '-X',
        '-h',
        '/tmp',
        '-U',
        'postgres',
        '-v',
        'ON_ERROR_STOP=1',
      ],
      q,
    );
  await until(() => sql('select 1;'));
  // Isolated fixed identity. No project URL, keys, published ports or user rows.
  sql(`create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql as $$select '${randomUUID()}'::uuid$$;
 create table posts(id uuid,pet_id uuid);
 create table pets(id uuid,family_id uuid);
 create table family_members(family_id uuid,user_id uuid,role text,interaction_membership_id uuid);
 create table post_likes(post_id uuid,user_id uuid);
 create table post_comments(post_id uuid,deleted_at timestamptz);`);
  start(
    'container:' + db,
    '-e',
    'PGRST_DB_URI=postgres://postgres@127.0.0.1:5432/postgres',
    '-e',
    'PGRST_DB_ANON_ROLE=authenticated',
    '-e',
    'PGRST_SERVER_HOST=127.0.0.1',
    'public.ecr.aws/supabase/postgrest:v16.1',
  );
  const rpc = async (name, args) => {
    const body = JSON.stringify(args);
    const raw = docker(
      [
        'exec',
        '-i',
        db,
        'bash',
        '-c',
        'exec 3<>/dev/tcp/127.0.0.1/3000 || exit 1; cat >&3; cat <&3',
      ],
      `POST /rpc/${name} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: ${body.length}\r\n\r\n${body}`,
    );
    const status = Number(raw.split(' ')[1]);
    const response = JSON.parse(
      raw
        .split('\r\n\r\n')[1]
        .replace(/^[0-9a-f]+\r\n/i, '')
        .split('\r\n')[0],
    );
    if (status !== 200) throw { ...response, status };
    return response;
  };
  const check = async (expected) =>
    assert.equal(await probeInteractions(client, 'fixture', rpc), expected);
  await until(() =>
    docker(['exec', db, 'bash', '-c', 'exec 3<>/dev/tcp/127.0.0.1/3000']),
  );
  await check('unavailable');
  const migration = readFileSync(
    'supabase/migrations/20261214090000_journal_interactions_v1.sql',
    'utf8',
  );
  const fn = migration.match(
    /create function public\.get_post_interaction_summaries[\s\S]*?end \$\$;/,
  )[0];
  sql(fn);
  await check('unavailable');
  sql("notify pgrst, 'reload schema';");
  for (let n = 0; n < 40; n++) {
    await sleep(100);
    if ((await probeInteractions(client, 'fixture', rpc)) === 'supported')
      break;
  }
  await check('supported');
  console.log(
    'PASS: real HTTP missing RPC, stale schema cache, reloaded exact summary RPC',
  );
} finally {
  client.clear();
  for (const id of containers.reverse()) docker(['rm', '--force', id]);
}

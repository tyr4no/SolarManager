import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import type { Data } from '../lib/model'
export const admin = '00000000-0000-4000-9000-000000000001'
export async function database(seed = false, legacy = false) {
  const db = new PGlite()
  await db.exec(`create role anon; create role authenticated;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create schema storage; create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text);alter table storage.objects enable row level security;
 insert into auth.users values('${admin}');`)
  await db.exec(readFileSync(legacy ? 'supabase/migrations/001_initial.sql' : 'supabase/setup.sql', 'utf8'))
  await db.exec(`insert into admin_profiles(id) values('${admin}');set "request.jwt.claim.sub"='${admin}';`)
  if (seed) await db.exec(readFileSync('supabase/seed.sql', 'utf8'))
  await db.exec('set role authenticated')
  async function rpc(fn: string, args: Record<string, unknown> = {}) {
    const params = Object.values(args)
    const sql = 'select public.' + fn + '(' + params.map((_, i) => '$' + (i + 1)).join(',') + ') as value'
    return (
      await db.query<{ value: unknown }>(
        sql,
        params.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))),
      )
    ).rows[0].value
  }
  return { db, rpc, read: async () => (await rpc('shop_data')) as Data }
}

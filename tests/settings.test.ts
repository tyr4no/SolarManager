import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { database } from './db'

for (const upgrade of [true, false])
  test(
    upgrade
      ? 'preserve a populated 001 shop when upgrading settings'
      : 'fresh installation targets a single settings record',
    async (t) => {
      const { db, rpc, read } = await database(true, upgrade)
      t.after(() => db.close())
      const old = await read()
      await db.exec('reset role')
      if (upgrade) await db.exec(readFileSync('supabase/migrations/002_settings_where.sql', 'utf8'))
      const version = await db.query<{ v: number }>(
        'select max(version) as v from shop_private.schema_versions',
      )
      assert.equal(version.rows[0].v, 2)
      // Local PostgreSQL permits unqualified updates. Check the installed function as well as its behavior.
      const definition = await db.query<{ body: string }>(
        "select prosrc as body from pg_proc where oid='public.save_record(text,jsonb)'::regprocedure",
      )
      assert.match(definition.rows[0].body, /update shop_settings set [^;]*where id is true;/i)
      await db.exec('set role authenticated')
      assert.deepEqual(await read(), old)
      const data = {
        ...old.settings,
        id: null,
        name: 'New shop',
        name_ar: 'المتجر',
        prefix: 'TEST',
        paper: '80mm',
        receipt_language: 'ar',
      }
      await rpc('save_record', { kind: 'settings', data })
      const updated = await read()
      assert.equal(updated.settings.name_ar, data.name_ar)
      assert.equal(updated.settings.prefix, data.prefix)
      assert.equal(updated.settings.paper, data.paper)
      assert.deepEqual(updated.sales, old.sales)
      assert.deepEqual(updated.stock_movements, old.stock_movements)
      await db.exec('reset role;set role anon')
      await assert.rejects(rpc('save_record', { kind: 'settings', data }), /permission denied/)
    },
  )

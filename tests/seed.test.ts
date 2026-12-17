import { test } from 'node:test'
import assert from 'node:assert/strict'
import en from '../messages/en.json'
import ar from '../messages/ar.json'
import { database } from './db'
test('matching localization keys and nonempty translations', () => {
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort())
  assert.ok(Object.values(ar).every((s) => s.trim()))
})
test('setup and optional seed', async () => {
  const { db, read } = await database(true)
  const data = await read()
  assert.equal(data.products.length, 21)
  assert.equal(data.sales.length, 10)
  await db.close()
})

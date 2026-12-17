import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database } from './db'
import { ledger, quote, report, range, today, round } from '../lib/model'
const uuid = () => crypto.randomUUID()
test('transaction and accounting scenarios', async (t) => {
  const { db, rpc, read } = await database()
  t.after(() => db.close())
  const save = async (kind: string, data: object) => (await rpc('save_record', { kind, data })) as string
  const correct = (kind: string, data: object) =>
    rpc('correct_sale', { kind, data: { id: uuid(), confirmed: true, ...data } })
  const sell = (data: object) => rpc('complete_sale', { data })
  const category_id = await save('category', { name: 'Storage' })
  const product_id = await save('product', {
    name: 'Battery',
    unit: 'piece',
    cost: 700,
    price: 900,
    minimum: 2,
    category_id,
  })
  const customer_id = await save('customer', { name: 'Test', phone: '01' })
  const purchase = (qty: number, cost: number) => save('purchase', { product_id, qty, cost })
  await purchase(10, 700)
  const yesterday = range('yesterday')
  const order = {
    id: uuid(),
    items: [{ product_id, qty: 2, price: 850 }],
    date: yesterday.from,
    method: 'cash',
    paid: 1700,
    discount: 0,
  }
  const summary = async () => report(await read(), yesterday).metrics
  await t.test('1. sale uses historical cost', async () => {
    await sell(order)
    assert.equal((await read()).products[0].stock, 8)
    const { revenue, cogs, gross } = await summary()
    assert.deepEqual([revenue, cogs, gross], [1700, 1400, 300])
  })
  await t.test('cancellation restores stock, refunds and prevents repeat', async () => {
    const data = { sale_id: order.id, notes: 'duplicate', refund: true, method: 'cash' }
    await assert.rejects(correct('cancel', { ...data, refund: false }), /refundConfirm/)
    await correct('cancel', data)
    await assert.rejects(correct('cancel', data), /closed/)
    const d = await read()
    assert.equal(d.products[0].stock, 10)
    assert.equal(ledger(d)[0].received, 0)
    assert.equal(report(d, { from: yesterday.from, to: today() }).metrics.gross, 0)
  })
  const sale = { ...order, id: uuid(), customer_id, discount: 100, paid: 1000 }
  await t.test('2–4. discount, credit sale and expense', async () => {
    await sell(sale)
    await save('expense', { date: yesterday.from, name: 'Delivery', category: 'transport', amount: 50 })
    const d = await read(),
      r = report(d, { from: yesterday.from, to: today() }).metrics
    assert.deepEqual([r.revenue, r.cogs, r.gross, r.collected, r.net], [1600, 1400, 200, 1000, 150])
    assert.equal(ledger(d).find((s) => s.id === sale.id)?.due, 600)
  })
  await t.test('5. subsequent payment only changes cash and balance', async () => {
    const before = report(await read(), range('today')).metrics
    await correct('payment', { sale_id: sale.id, amount: 600, method: 'bank' })
    const d = await read(),
      after = report(d, range('today')).metrics
    assert.deepEqual(after, { ...before, collected: before.collected + 600 })
    assert.equal(ledger(d).find((s) => s.id === sale.id)?.due, 0)
    await assert.rejects(correct('payment', { sale_id: sale.id, amount: 1, method: 'cash' }), /paymentError/)
  })
  await t.test('6. weighted average and historical profit', async () => {
    const old = await summary()
    await purchase(2, 850)
    assert.equal((await read()).products[0].cost, 730)
    assert.deepEqual(await summary(), old)
  })
  await t.test('7. excess and fractional piece stock roll back', async () => {
    const before = await read()
    for (const qty of [11, 1.5])
      await assert.rejects(sell({ ...order, id: uuid(), items: [{ product_id, qty, price: 850 }] }))
    assert.deepEqual(await read(), before)
  })
  await t.test('8. preview is pure', async () => {
    const before = await read()
    const draft = quote([{ product_id, qty: '2', price: '850' }], before.products, 100, 'fixed')
    assert.equal(draft.total, 1600)
    assert.deepEqual(await read(), before)
  })
  await t.test('9. posting retry is idempotent', async () => {
    const before = await read()
    await sell(sale)
    assert.deepEqual(await read(), before)
  })
  await t.test('partial return and cancellation reverse only remaining items', async () => {
    const item_id = (await read()).sale_items.find((i) => i.sale_id === sale.id)!.id
    const data = { sale_id: sale.id, item_id, qty: 1, method: 'cash', notes: 'return', refund: true }
    await correct('return', data)
    const d = await read(),
      s = ledger(d).find((x) => x.id === sale.id)!
    assert.deepEqual([s.profit, s.amount, s.received, d.products[0].stock], [100, 800, 800, 11])
    await assert.rejects(correct('return', { ...data, qty: 2 }), /quantityError/)
    await correct('cancel', data)
    const final = await read()
    assert.equal(final.products[0].stock, 12)
    const r = report(final, { from: yesterday.from, to: today() }).metrics
    assert.deepEqual([r.gross, r.collected, r.revenue], [0, 0, 0])
  })
  await t.test('weighted cost example, percentage discount, damaged return and balance credit', async () => {
    const pid = await save('product', {
      name: 'Cable',
      category_id,
      unit: 'm',
      cost: 100,
      price: 180,
      minimum: 2,
      qty: 10,
    })
    await save('purchase', { product_id: pid, qty: 5, cost: 130 })
    assert.equal((await read()).products.find((x) => x.id === pid)?.cost, 110)
    const id = uuid()
    await sell({
      ...sale,
      id,
      items: [{ product_id: pid, price: 180, qty: 1.5 }],
      discount_type: 'percent',
      discount: 10,
      paid: 0,
    })
    const item = (await read()).sale_items.find((i) => i.sale_id === id)!
    await correct('return', { sale_id: id, item_id: item.id, qty: 0.5, resellable: false, notes: 'damaged' })
    const d = await read(),
      s = ledger(d).find((s) => s.id === id)!
    assert.deepEqual(
      [s.amount, s.due, s.profit, round(d.products.find((x) => x.id === pid)!.stock)],
      [162, 162, 52, 13.5],
    )
  })
  await t.test('walk-in debt, discounts, prices and below-cost confirmation', async () => {
    const before = await read()
    await assert.rejects(sell({ ...order, id: uuid(), paid: 100 }), /customerRequired/)
    await assert.rejects(
      sell({ ...order, id: uuid(), discount: 101, discount_type: 'percent' }),
      /discountError/,
    )
    await assert.rejects(sell({ ...order, id: uuid(), discount: 1800 }), /discountError/)
    await assert.rejects(
      sell({ ...order, id: uuid(), items: [{ product_id, qty: 1, price: 1 }] }),
      /belowCost/,
    )
    await assert.rejects(purchase(1, Number.NaN))
    assert.deepEqual(await read(), before)
  })
  await t.test('stored names, prices, branding and original payments survive subsequent edits', async () => {
    const original = await read()
    const posted = original.sales.find((s) => s.id === sale.id)!
    await save('customer', { id: customer_id, name: 'Updated', phone: '99' })
    await save('settings', { ...original.settings, id: null, name: 'New name', currency: 'LBP' })
    await save('product', {
      ...original.products.find((p) => p.id === product_id),
      name: 'Renamed',
      price: 10,
    })
    const current = await read()
    assert.deepEqual(
      current.sales.find((s) => s.id === sale.id),
      posted,
    )
    assert.equal(posted.customer?.name, 'Test')
    assert.equal(posted.paid, 1000)
    const frozen = current.sale_items.find((i) => i.sale_id === sale.id)!
    assert.deepEqual([frozen.name, frozen.price, frozen.unit_cost], ['Battery', 850, 700])
  })
  await t.test('explicit grants and admin checks', async () => {
    await assert.rejects(db.exec('delete from products'), /permission denied/)
    await db.exec(
      'reset role; set "request.jwt.claim.sub"=\'00000000-0000-4000-9000-000000000002\';set role authenticated',
    )
    assert.equal(await read(), null)
    assert.equal((await db.query('select * from sales')).rows.length, 0)
    await assert.rejects(save('category', { name: 'Other' }), /unauthorized/)
    await db.exec('reset role;set role anon')
    await assert.rejects(read(), /permission denied/)
    await assert.rejects(db.query('select * from customers'), /permission denied/)
  })
})

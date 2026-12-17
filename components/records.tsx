'use client'
import { useState } from 'react'
import { Archive, ArchiveRestore, Eye, Pencil } from 'lucide-react'
import {
  type Product,
  type Customer,
  type Category,
  type Entry,
  sum,
  expenseTypes,
  within,
  iso,
  zone,
} from '@/lib/model'
import { TZDate } from '@date-fns/tz'
import { usePrefs } from './preferences'
import { Filter, IconAction, Period, SearchBox, Table, allTime, matches, useShop } from './shared'
export function Controls({ kind, row }: { kind: string; row: Category }) {
  const { open } = useShop()
  return (
    <div className="nowrap">
      {['product', 'customer'].includes(kind) && (
        <IconAction
          name="details"
          click={() => open({ kind: kind === 'product' ? 'info' : 'profile', record: { id: row.id } })}
        >
          <Eye />
        </IconAction>
      )}
      <IconAction name="edit" click={() => open({ kind, record: { ...row } })}>
        <Pencil />
      </IconAction>
      <IconAction
        name={row.active ? 'archive' : 'restore'}
        click={() => open({ kind: 'toggle', record: { ...row, entity: kind } })}
      >
        {row.active ? <Archive /> : <ArchiveRestore />}
      </IconAction>
    </div>
  )
}
export const productMatch = (term: string, p: Product) =>
  matches(term, p.name, p.name_ar, p.model, p.sku, p.brand)
export function useFilters() {
  const [term, search] = useState(''),
    [state, filter] = useState('active')
  const visible = (row: Category) => !state || row.active === (state === 'active')
  const controls = (key = 'search') => (
    <>
      <SearchBox value={term} change={search} placeholder={key} />
      <Filter name="status" options={['active', 'archived']} value={state} change={filter} />
    </>
  )
  return { term, visible, controls }
}
export function totals(c: Customer, entries: Entry[]) {
  const rows = entries.filter((s) => s.customer_id === c.id)
  return {
    rows,
    purchases: sum(rows, (s) => s.amount),
    paidTotal: sum(rows, (s) => s.received),
    balance: sum(rows, (s) => s.due),
  }
}
export function Customers() {
  const { db, entries, money, open } = useShop(),
    { t } = usePrefs(),
    { term, visible, controls } = useFilters()
  const rows = db.customers
    .filter((c) => visible(c) && matches(term, c.name, c.phone))
    .map((c) => ({ ...c, ...totals(c, entries) }))
  return (
    <section>
      <div className="toolbar">{controls('customerSearch')}</div>
      <Table
        rows={rows}
        columns={[
          [
            'customer',
            (c) => (
              <button className="link" onClick={() => open({ kind: 'profile', record: { id: c.id } })}>
                <bdi>{c.name}</bdi>
              </button>
            ),
            (c) => c.name,
          ],
          ['phone', (c) => <bdi dir="ltr">{c.phone}</bdi>, (c) => c.phone],
          ['created', (c) => iso(new TZDate(c.created_at, zone)), (c) => c.created_at],
          ['purchases', (c) => money(c.purchases), (c) => c.purchases],
          ['paidTotal', (c) => money(c.paidTotal), (c) => c.paidTotal],
          [
            'balance',
            (c) => <strong className={c.balance ? 'negative' : ''}>{money(c.balance)}</strong>,
            (c) => c.balance,
          ],
          [
            'actions',
            (c) => (
              <div className="nowrap">
                <Controls kind="customer" row={db.customers.find((x) => x.id === c.id)!} />
                {c.balance > 0 && (
                  <button
                    className="link"
                    onClick={() => open({ kind: 'payment', record: { customer_id: c.id } })}
                  >
                    {t('payment')}
                  </button>
                )}
              </div>
            ),
          ],
        ]}
      />
    </section>
  )
}
export function Expenses() {
  const { db, money } = useShop(),
    { t } = usePrefs(),
    { term, visible, controls } = useFilters()
  const [range, set] = useState(allTime),
    [category, setCat] = useState('')
  const rows = db.expenses.filter(
    (e) =>
      visible(e) &&
      within(e.date, range) &&
      (!category || e.category === category) &&
      matches(term, e.name, e.notes),
  )
  return (
    <section>
      <div className="between">
        <h2>{t('spent')}</h2>
        <strong>
          {money(
            sum(
              rows.filter((e) => e.active),
              (e) => e.amount,
            ),
          )}
        </strong>
      </div>
      <div className="toolbar">
        {controls()}
        <Filter name="category" options={expenseTypes} change={setCat} value={category} />
        <Period all value={range} change={set} />
      </div>
      <Table
        rows={rows}
        columns={[
          ['name', (e) => e.name, (e) => e.name],
          ['category', (e) => t(e.category), (e) => e.category],
          ['amount', (e) => money(e.amount), (e) => e.amount],
          ['date', (e) => e.date, (e) => e.date],
          ['notes', (e) => e.notes],
          ['actions', (e) => <Controls kind="expense" row={e} />],
        ]}
      />
    </section>
  )
}

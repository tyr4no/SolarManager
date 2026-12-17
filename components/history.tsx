'use client'
import { useState } from 'react'
import { Eye, Printer, HandCoins, Undo2, Ban } from 'lucide-react'
import { type Entry, label, line, methods, within, iso, zone } from '@/lib/model'
import { TZDate } from '@date-fns/tz'
import { usePrefs } from './preferences'
import {
  Amount,
  Badge,
  Facts,
  Filter,
  IconAction,
  Modal,
  Period,
  SearchBox,
  Table,
  allTime,
  matches,
  useShop,
  type Edit,
} from './shared'
import { ProductDetail } from './inventory'
import { Receipt } from './receipt'
import { totals } from './records'
import { Button } from './ui/button'
function Actions({ s, detail = false }: { s: Entry; detail?: boolean }) {
  const { open } = useShop()
  const action = (kind: string) => open({ kind, record: { sale_id: s.id } })
  return (
    <div className="nowrap">
      {!detail && (
        <IconAction name="details" click={() => action('entry')}>
          <Eye />
        </IconAction>
      )}
      <IconAction name="preview" click={() => action('receipt')}>
        <Printer />
      </IconAction>
      {s.due > 0 && (
        <IconAction name="payment" click={() => action('payment')}>
          <HandCoins />
        </IconAction>
      )}
      {s.lines.some((i) => i.left > 0) && (
        <>
          <IconAction name="return" click={() => action('return')}>
            <Undo2 />
          </IconAction>
          <IconAction name="cancel" click={() => action('cancel')}>
            <Ban />
          </IconAction>
        </>
      )}
    </div>
  )
}
export function SalesTable({ rows, mini = false }: { rows: Entry[]; mini?: boolean }) {
  const { money, open } = useShop(),
    { t } = usePrefs()
  const customer = (s: Entry) => s.customer?.name || t('walkIn')
  return (
    <Table
      rows={rows}
      columns={[
        [
          'invoice',
          (s) => (
            <button className="link" onClick={() => open({ kind: 'entry', record: { sale_id: s.id } })}>
              <bdi dir="ltr">{s.invoice}</bdi>
            </button>
          ),
          (s) => s.invoice,
        ],
        ['customer', (s) => <bdi>{customer(s)}</bdi>, customer],
        ['date', (s) => s.date, (s) => s.date],
        ['total', (s) => money(s.amount), (s) => s.amount],
        ...(mini ? [] : financialColumns(money)),
        ['paymentStatus', (s) => <Badge value={s.payment} />, (s) => s.payment],
        ['saleStatus', (s) => <Badge value={s.state} />, (s) => s.state],
        ['actions', (s) => <Actions s={s} />],
      ]}
    />
  )
}
function financialColumns(money: (n: number) => string): import('./shared').Column<Entry>[] {
  return [
    ['cogs', (s) => money(s.expense), (s) => s.expense],
    ['gross', (s) => <Amount profit n={s.profit} />, (s) => s.profit],
    ['paid', (s) => money(s.received), (s) => s.received],
    ['balance', (s) => money(s.due), (s) => s.due],
  ]
}
export function History() {
  const { entries, db } = useShop()
  const [term, search] = useState(''),
    [customer, setCustomer] = useState(''),
    [payment, setPayment] = useState(''),
    [state, setState] = useState(''),
    [method, setMethod] = useState(''),
    [range, setRange] = useState(allTime)
  const rows = entries.filter(
    (s) =>
      matches(term, s.invoice, s.customer?.name, s.customer?.phone) &&
      within(s.date, range) &&
      (!customer || s.customer_id === customer) &&
      (!payment || s.payment === payment) &&
      (!state || s.state === state) &&
      (!method || s.method === method || db.payments.some((p) => p.sale_id === s.id && p.method === method)),
  )
  return (
    <section>
      <div className="toolbar">
        <SearchBox value={term} change={search} />
        <Period value={range} all change={setRange} />
        <Filter name="customer" options={db.customers} value={customer} change={setCustomer} />
        <Filter
          name="paymentStatus"
          options={['settled', 'partial', 'unpaid']}
          value={payment}
          change={setPayment}
        />
        <Filter
          name="saleStatus"
          options={['completed', 'partReturned', 'returned', 'cancelled']}
          value={state}
          change={setState}
        />
        <Filter name="method" options={methods} value={method} change={setMethod} />
      </div>
      <SalesTable rows={rows} />
    </section>
  )
}
export function Detail({ edit, close }: { edit: Edit; close: () => void }) {
  const { db, entries, money, open } = useShop(),
    { t, lang } = usePrefs()
  const { kind, record } = edit
  const s = entries.find((s) => s.id === record?.sale_id)
  const customer = db.customers.find((c) => c.id === record?.id)
  const rows = customer ? totals(customer, entries).rows : s ? [s] : []
  if (kind === 'receipt' && s)
    return <Receipt close={close} initial={edit.printSettings} document={{ sale: s, items: s.lines }} />
  if (kind === 'statement' && customer) return <Receipt close={close} document={{ customer, rows }} />
  if (kind === 'info') return <ProductDetail id={String(record?.id)} close={close} />
  return (
    <Modal title={customer ? customer.name : s?.invoice || t('details')} close={close} wide>
      {customer && (
        <>
          <Facts
            values={{
              phone: <bdi dir="ltr">{customer.phone}</bdi>,
              email: customer.email,
              address: customer.address,
              notes: customer.notes,
              created: iso(new TZDate(customer.created_at, zone)),
              ...Object.fromEntries(
                Object.entries(totals(customer, entries))
                  .filter(([k]) => k !== 'rows')
                  .map(([k, v]) => [k, money(Number(v))]),
              ),
            }}
          />
          <div className="row">
            {rows.some((s) => s.due > 0) && (
              <Button onClick={() => open({ kind: 'payment', record: { customer_id: customer.id } })}>
                <HandCoins />
                {t('payment')}
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => open({ kind: 'statement', record: { id: customer.id } })}
            >
              <Printer />
              {t('printStatement')}
            </Button>
          </div>
          <h3>{t('sales')}</h3>
          <SalesTable rows={rows} />
        </>
      )}
      {s && (
        <>
          <div className="between">
            <strong>{s.customer?.name || t('walkIn')}</strong>
            <Actions s={s} detail />
          </div>
          <Facts
            values={{
              date: s.date,
              saleStatus: t(s.state),
              subtotal: money(s.subtotal),
              discount: money(s.discount),
              total: money(s.amount),
              gross: money(s.profit),
              balance: money(s.due),
              notes: s.notes,
            }}
          />
          <Table
            rows={s.lines}
            columns={[
              ['product', (i) => label(i, lang)],
              ['qty', (i) => i.qty],
              ['remaining', (i) => i.left],
              ['price', (i) => money(i.price)],
              ['cost', (i) => money(i.unit_cost)],
              ['subtotal', (i) => money(line(i.qty, i.price))],
              ['revenue', (i) => money(i.revenue)],
            ]}
          />
          {!!s.corrections.length && (
            <>
              <h3>{t('corrections')}</h3>
              {s.corrections.map((c) => (
                <div key={c.id}>
                  <strong>
                    {c.date} · {t(c.kind)}
                  </strong>{' '}
                  · {c.reason}
                  {s.lines.map((i) =>
                    i.rev
                      .filter((r) => r.return_id === c.id)
                      .map((r) => (
                        <div key={r.item_id}>
                          {label(i, lang)} × {r.qty} · {money(r.revenue)} ·{' '}
                          {t(r.resellable ? 'resellable' : 'damage')}
                        </div>
                      )),
                  )}
                </div>
              ))}
            </>
          )}
        </>
      )}
      <h3>{t('payments')}</h3>
      <Table
        rows={db.payments.filter((p) => rows.some((s) => s.id === p.sale_id))}
        columns={[
          ['date', (p) => p.date],
          ['invoice', (p) => rows.find((s) => s.id === p.sale_id)?.invoice],
          ['method', (p) => t(p.method)],
          ['amount', (p) => <Amount n={p.amount} />],
        ]}
      />
    </Modal>
  )
}

'use client'
import { useMemo, useState } from 'react'
import {
  Boxes,
  Shapes,
  PackagePlus,
  SlidersHorizontal,
  PackageX,
  ListOrdered,
  Truck,
  Pencil,
  ReceiptText,
} from 'lucide-react'
import { type Product, type Category, label, margin, round, sum, status, time, within } from '@/lib/model'
import { usePrefs } from './preferences'
import {
  Amount,
  Badge,
  Facts,
  Filter,
  IconAction,
  Modal,
  Period,
  ProductName,
  SearchBox,
  Table,
  allTime,
  matches,
  useShop,
  type Column,
} from './shared'
import { Controls, productMatch, useFilters } from './records'
import { Button } from './ui/button'

const tabs = {
  products: Boxes,
  categories: Shapes,
  stockPurchases: Truck,
  movements: ListOrdered,
  adjustments: SlidersHorizontal,
}
type Tab = keyof typeof tabs
type Activity = Exclude<Tab, 'products' | 'categories'>
export function inventoryTab(value: string | null): Tab {
  return value && Object.hasOwn(tabs, value) ? (value as Tab) : 'products'
}

export function Inventory({ tab, stock }: { tab: Tab; stock: string }) {
  const { t } = usePrefs()
  const { go } = useShop()
  return (
    <div className="stack">
      <div className="inventoryTabs" role="navigation" aria-label={t('inventory')}>
        {Object.entries(tabs).map(([key, Icon]) => {
          const path = key === 'products' ? 'inventory' : 'inventory?tab=' + key
          return (
            <a
              key={key}
              href={'/' + path}
              aria-current={tab === key ? 'page' : undefined}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault()
                  go(path)
                }
              }}
            >
              <Icon />
              {t(key)}
            </a>
          )
        })}
      </div>
      {tab === 'products' ? (
        <Products stock={stock} />
      ) : tab === 'categories' ? (
        <Categories />
      ) : (
        <StockHistory mode={tab} key={tab} />
      )}
    </div>
  )
}

function Categories() {
  const { db } = useShop()
  const { term, visible, controls } = useFilters()
  const counts = useMemo(() => {
    const result = new Map<string, number>()
    for (const p of db.products) result.set(p.category_id, (result.get(p.category_id) || 0) + 1)
    return result
  }, [db.products])
  const count = (c: Category) => counts.get(c.id) || 0
  return (
    <section>
      <div className="toolbar">{controls()}</div>
      <Table
        rows={db.categories.filter((c) => visible(c) && matches(term, c.name))}
        columns={[
          ['category', (c) => <bdi>{c.name}</bdi>, (c) => c.name],
          ['products', count, count],
          ['status', (c) => <Badge value={c.active ? 'active' : 'archived'} />],
          ['actions', (c) => <Controls kind="category" row={c} />],
        ]}
      />
    </section>
  )
}

function ProductLink({ p }: { p: Product }) {
  const { open } = useShop()
  return (
    <button className="productOpen" onClick={() => open({ kind: 'info', record: { id: p.id } })}>
      <ProductName p={p} />
    </button>
  )
}

function Products({ stock }: { stock: string }) {
  const { db, open, money } = useShop(),
    { t, lang } = usePrefs()
  const { term, visible, controls } = useFilters()
  const [category, setCat] = useState('')
  const states = ['inStock', 'low', 'out']
  const filter = states.includes(stock) ? stock : ''
  function setStock(v: string) {
    window.history.replaceState(null, '', v ? '/inventory?stock=' + v : '/inventory')
  }
  const groups = useMemo(() => new Map(db.categories.map((c) => [c.id, c.name])), [db.categories])
  const cat = (p: Product) => groups.get(p.category_id) || ''
  const profit = (p: Product) => round(p.price - p.cost)
  const rows = db.products.filter(
    (p) =>
      visible(p) &&
      productMatch(term, p) &&
      (!category || p.category_id === category) &&
      (!filter || status(p) === filter),
  )
  return (
    <section>
      <div className="between inventoryTotal">
        <div>
          <small>{t('filteredValue')}</small>
          <strong dir="ltr">{money(sum(rows, (p) => p.stock * p.cost))}</strong>
        </div>
        <Button variant="outline" onClick={() => open({ kind: 'purchase' })}>
          <PackagePlus />
          {t('purchase')}
        </Button>
      </div>
      <div className="toolbar">
        {controls('productSearch')}
        <Filter name="category" options={db.categories} value={category} change={setCat} />
        <Filter name="stock" options={states} value={filter} change={setStock} />
      </div>
      <Table
        compact={['product', 'stock', 'price', 'status', 'actions']}
        rows={rows}
        columns={[
          ['product', (p) => <ProductLink p={p} />, (p) => label(p, lang)],
          [
            'stock',
            (p) => (
              <bdi>
                {p.stock} {t(p.unit)}
              </bdi>
            ),
            (p) => p.stock,
          ],
          ['status', (p) => <Badge value={p.active ? status(p) : 'archived'} />, status],
          ['price', (p) => money(p.price), (p) => p.price],
          ['cost', (p) => money(p.cost), (p) => p.cost],
          ['value', (p) => money(p.stock * p.cost), (p) => p.stock * p.cost],
          ['profitUnit', (p) => <Amount n={profit(p)} profit />, profit],
          ['margin', (p) => margin(profit(p), p.price) + '%', (p) => margin(profit(p), p.price)],
          ['category', cat, cat],
          ['brand', (p) => p.brand, (p) => p.brand || ''],
          ['model', (p) => <bdi>{p.model}</bdi>, (p) => p.model || ''],
          [
            'actions',
            (p) => (
              <div className="nowrap">
                {p.active && (
                  <IconAction
                    name="purchase"
                    click={() => open({ kind: 'purchase', record: { product_id: p.id } })}
                  >
                    <PackagePlus />
                  </IconAction>
                )}
                <Controls kind="product" row={p} />
              </div>
            ),
          ],
        ]}
      />
    </section>
  )
}

const movementNames: Record<string, string> = {
  purchase: 'stockArrival',
  adjust: 'stockCorrection',
  return: 'stockReturn',
  cancel: 'stockCancel',
  sale: 'stockIssued',
}
const kinds = ['initial', 'purchase', 'sale', 'return', 'adjust', 'damage', 'cancel']
function StockHistory({ mode, product }: { mode: Activity; product?: Product }) {
  const { db, money, open } = useShop(),
    { t, lang } = usePrefs()
  const [range, setRange] = useState(allTime),
    [term, search] = useState(''),
    [kind, setKind] = useState('')
  const products = useMemo(() => new Map(db.products.map((p) => [p.id, p])), [db.products])
  const purchases = useMemo(() => new Map(db.stock_purchases.map((p) => [p.id, p])), [db.stock_purchases])
  const buying = mode === 'stockPurchases',
    adjusting = mode === 'adjustments'
  const rows = db.stock_movements.filter((m) => {
    if (product && m.product_id !== product.id) return false
    if ((buying && m.kind !== 'purchase') || (adjusting && !['adjust', 'damage'].includes(m.kind)))
      return false
    if ((kind && m.kind !== kind) || !within(m.date, range)) return false
    const p = products.get(m.product_id)
    return (
      p &&
      (!term || productMatch(term, p) || matches(term, m.reference, m.notes, purchases.get(m.id)?.supplier))
    )
  })
  type Move = (typeof rows)[number]
  const columns: Column<Move>[] = [
    [
      'date',
      (m) => (
        <bdi dir="ltr">
          {m.date} · {time(m.created_at)}
        </bdi>
      ),
      (m) => m.date,
    ],
  ]
  if (!product)
    columns.push([
      'product',
      (m) => <ProductLink p={products.get(m.product_id)!} />,
      (m) => label(products.get(m.product_id)!, lang),
    ])
  if (buying)
    columns.push([
      'supplier',
      (m) => purchases.get(m.id)?.supplier || '—',
      (m) => purchases.get(m.id)?.supplier || '',
    ])
  else
    columns.push(
      ['type', (m) => t(movementNames[m.kind] || m.kind), (m) => t(movementNames[m.kind] || m.kind)],
      ['previousQty', (m) => m.previous, (m) => m.previous],
    )
  columns.push(
    [
      'qty',
      (m) => (
        <bdi className={m.qty < 0 ? 'negative' : 'positive'}>
          {m.qty > 0 ? '+' : ''}
          {m.qty} {t(products.get(m.product_id)!.unit)}
        </bdi>
      ),
      (m) => m.qty,
    ],
    ['remaining', (m) => m.remaining, (m) => m.remaining],
    ['cost', (m) => money(m.cost), (m) => m.cost],
  )
  if (buying)
    columns.push([
      'purchaseTotal',
      (m) => money(purchases.get(m.id)!.total),
      (m) => purchases.get(m.id)!.total,
    ])
  columns.push(
    ['reference', (m) => <bdi>{m.reference || '—'}</bdi>],
    [adjusting ? 'reason' : 'notes', (m) => m.notes || '—'],
  )
  return (
    <section className={product ? 'detailHistory' : ''}>
      {buying && (
        <div className="between">
          <h3>{t('purchaseTotal')}</h3>
          <strong dir="ltr">{money(sum(rows, (m) => purchases.get(m.id)!.total))}</strong>
        </div>
      )}
      {adjusting && (
        <div className="between">
          <p>{t('adjustmentsHelp')}</p>
          <Button variant="outline" onClick={() => open({ kind: 'damage' })}>
            <PackageX />
            {t('damage')}
          </Button>
        </div>
      )}
      <div className="toolbar">
        <SearchBox placeholder={buying ? 'purchaseSearch' : 'movementSearch'} value={term} change={search} />
        {!buying && (
          <Filter
            name="type"
            options={(adjusting ? ['adjust', 'damage'] : kinds).map((id) => ({
              id,
              name: t(movementNames[id] || id),
            }))}
            value={kind}
            change={setKind}
          />
        )}
        <Period all value={range} change={setRange} />
      </div>
      <Table
        rows={rows}
        columns={columns}
        compact={['date', 'product', 'qty', 'type', buying ? 'purchaseTotal' : 'remaining']}
      />
    </section>
  )
}

export function ProductDetail({ id, close }: { id: string; close: () => void }) {
  const { db, open, money, entries } = useShop(),
    { t } = usePrefs()
  const [view, setView] = useState('details')
  const p = db.products.find((p) => p.id === id)!
  const action = (kind: string) => open({ kind, record: { product_id: id } })
  return (
    <Modal wide title={t('product')} close={close}>
      <div className="between">
        <ProductName p={p} />
        <div className="row">
          <Button variant="outline" size="sm" onClick={() => open({ kind: 'product', record: { ...p } })}>
            <Pencil />
            {t('edit')}
          </Button>
          {p.active && (
            <Button size="sm" onClick={() => action('purchase')}>
              <PackagePlus />
              {t('purchase')}
            </Button>
          )}
        </div>
      </div>
      <div className="inventoryTabs">
        {['details', 'stockPurchases', 'movements', 'sales'].map((k) => (
          <button type="button" key={k} aria-pressed={view === k} onClick={() => setView(k)}>
            {t(k)}
          </button>
        ))}
      </div>
      {view === 'details' ? (
        <>
          <Facts
            values={{
              stock: p.stock + ' ' + t(p.unit),
              minimum: p.minimum,
              cost: money(p.cost),
              price: money(p.price),
              value: money(p.cost * p.stock),
              profitUnit: <Amount profit n={round(p.price - p.cost)} />,
              margin: margin(p.price - p.cost, p.price) + '%',
              nameEn: p.name || '—',
              name_ar: p.name_ar || '—',
              category: db.categories.find((c) => c.id === p.category_id)?.name,
              brand: p.brand,
              model: p.model,
              description: p.description,
              specs: p.specs,
              warranty: p.warranty,
            }}
          />
          <div className="row">
            <Button variant="outline" onClick={() => action('adjust')}>
              <SlidersHorizontal />
              {t('adjust')}
            </Button>
            <Button variant="outline" onClick={() => action('damage')}>
              <PackageX />
              {t('damage')}
            </Button>
          </div>
        </>
      ) : view === 'sales' ? (
        <Table
          rows={entries.flatMap((s) =>
            s.lines
              .filter((i) => i.product_id === id)
              .map((i) => ({ ...i, invoice: s.invoice, date: s.date, state: s.state })),
          )}
          columns={[
            [
              'invoice',
              (i) => (
                <button
                  className="link"
                  onClick={() => open({ kind: 'entry', record: { sale_id: i.sale_id } })}
                >
                  <ReceiptText />
                  <bdi>{i.invoice}</bdi>
                </button>
              ),
              (i) => i.invoice,
            ],
            ['date', (i) => i.date, (i) => i.date],
            ['qty', (i) => i.qty, (i) => i.qty],
            ['price', (i) => money(i.price), (i) => i.price],
            ['saleStatus', (i) => <Badge value={i.state} />],
          ]}
        />
      ) : (
        <StockHistory
          key={view}
          product={p}
          mode={view === 'stockPurchases' ? 'stockPurchases' : 'movements'}
        />
      )}
    </Modal>
  )
}

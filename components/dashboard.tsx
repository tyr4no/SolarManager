'use client'
import { useState } from 'react'
import { Area, Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Banknote,
  ChartNoAxesCombined,
  Wallet,
  ShoppingBag,
  ReceiptText,
  Package,
  Percent,
  Coins,
  Download,
  PackagePlus,
  UserPlus,
  ShoppingCart,
  Plus,
  ArrowRight,
  TriangleAlert,
  CircleDollarSign,
} from 'lucide-react'
import { label, range, report, status, sum, within } from '@/lib/model'
import { usePrefs } from './preferences'
import { Amount, Empty, Period, ProductName, Table, useShop } from './shared'
import { SalesTable } from './history'
import { totals } from './records'
import { Button } from './ui/button'
const colors: Record<string, string> = {
  revenue: '#3478ee',
  gross: '#0ba97b',
  net: '#7456db',
  spent: '#f19943',
  qty: '#3478ee',
}
function Chart({
  rows,
  series,
  x = 'date',
}: {
  rows: Record<string, string | number>[]
  series: string[]
  x?: string
}) {
  const { t, lang } = usePrefs(),
    { money } = useShop()
  const reverse = lang === 'ar'
  const bar = x !== 'date' || rows.length <= 2
  return (
    <>
      {!!rows.length ? (
        <>
          <div className="legend">
            {series.map((k) => (
              <span key={k}>
                <i style={{ background: colors[k] }} />
                {t(k)}
              </span>
            ))}
          </div>
          <div className="chart" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={{ top: 12, right: 15, bottom: 3, left: 0 }}>
                <CartesianGrid stroke="#e9eef4" vertical={false} strokeDasharray="4 4" />
                <XAxis
                  axisLine={false}
                  tickLine={false}
                  dataKey={x}
                  reversed={reverse}
                  minTickGap={24}
                  tickFormatter={(v) => (x === 'date' ? String(v).slice(5) : String(v).slice(0, 14))}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  orientation={reverse ? 'right' : 'left'}
                  width={58}
                  tickFormatter={(v) => Intl.NumberFormat('en', { notation: 'compact' }).format(v)}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 10, direction: reverse ? 'rtl' : 'ltr' }}
                  formatter={(v, k) => [k === t('qty') ? String(v) : money(Number(v)), String(k)]}
                />
                {series.map((k) =>
                  bar ? (
                    <Bar
                      key={k}
                      name={t(k)}
                      dataKey={k}
                      fill={colors[k]}
                      radius={[5, 5, 0, 0]}
                      maxBarSize={55}
                    />
                  ) : (
                    <Area
                      key={k}
                      type="monotone"
                      name={t(k)}
                      dataKey={k}
                      stroke={colors[k]}
                      fill={colors[k]}
                      fillOpacity={0.055}
                      strokeWidth={2.5}
                    />
                  ),
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </>
      ) : (
        <Empty />
      )}
    </>
  )
}
const icons = [
  Banknote,
  ShoppingBag,
  ChartNoAxesCombined,
  Wallet,
  Coins,
  CircleDollarSign,
  ReceiptText,
  Percent,
]
const quick = [
  ['pos', 'pos', ShoppingCart],
  ['product', 'addProduct', Plus],
  ['purchase', 'purchase', PackagePlus],
  ['customer', 'addCustomer', UserPlus],
  ['expense', 'expense', Wallet],
] as const
export function Dashboard({ reports }: { reports: boolean }) {
  const { db, entries, go, open, money } = useShop(),
    { t, lang } = usePrefs()
  const [r, set] = useState(range('today'))
  const { daily, metrics, best, categories } = report(db, r, entries)
  const products = db.products.filter((p) => p.active)
  const alerts = products.filter((p) => status(p) !== 'inStock').sort((a, b) => a.stock - b.stock)
  const due = db.customers
    .map((c) => ({ ...c, due: totals(c, entries).balance }))
    .filter((c) => c.due > 0)
    .sort((a, b) => b.due - a.due)
  const current = {
    outstanding: money(sum(entries, (s) => s.due)),
    products: products.length,
    value: money(sum(db.products, (p) => p.stock * p.cost)),
    low: alerts.filter((p) => p.stock).length,
    out: alerts.filter((p) => !p.stock).length,
  }
  function download() {
    const headings = ['date', 'revenue', 'cogs', 'gross', 'spent', 'net', 'collected', 'count'] as const
    const content = [
      headings.map(t),
      ...daily.map((d) => headings.map((k) => d[k])),
      [],
      ['product', 'qty', 'revenue', 'gross'].map(t),
      ...best.map((p) => [label(p, lang), p.qty, p.revenue, p.gross]),
      [],
      Object.keys(current).map(t),
      Object.values(current),
    ]
    const csv = content
      .map((row) =>
        row
          .map((cell) => {
            const value = typeof cell === 'string' && /^[=+@\-\t\r]/.test(cell) ? "'" + cell : String(cell)
            return '"' + value.replaceAll('"', '""') + '"'
          })
          .join(','),
      )
      .join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
    link.download = r.from + '_' + r.to + '.csv'
    link.click()
    URL.revokeObjectURL(link.href)
  }
  const ranked = best.map((p) => ({ ...p, name: label(p, lang) }))
  return (
    <div className="stack">
      <div className="between">
        <Period value={r} change={set} />
        {reports ? (
          <Button variant="outline" onClick={download}>
            <Download />
            {t('export')}
          </Button>
        ) : (
          <bdi className="dates">
            {r.from}
            {r.from !== r.to ? ' – ' + r.to : ''}
          </bdi>
        )}
      </div>
      <div className="metrics">
        {Object.entries(metrics).map(([k, n], i) => {
          const Icon = icons[i]
          return (
            <section key={k} className={'metric ' + k}>
              <span>
                <Icon />
              </span>
              <div>
                <small>{t(k)}</small>
                <strong
                  dir="ltr"
                  className={n < 0 ? 'negative' : ['gross', 'net'].includes(k) ? 'positive' : ''}
                >
                  {k === 'count' ? n : k === 'margin' ? n + '%' : money(n)}
                </strong>
              </div>
            </section>
          )
        })}
      </div>
      <div className="split">
        <section>
          <h2>{t('trends')}</h2>
          <Chart rows={daily} series={['revenue', 'gross', 'net']} />
        </section>
        <section>
          <h2>{t('current')}</h2>
          <div className="snapshot">
            {Object.entries(current).map(([k, v], i) => {
              const Icon = [Coins, Package, Wallet, TriangleAlert, TriangleAlert][i]
              return (
                <button
                  className={'between ' + k}
                  key={k}
                  onClick={() =>
                    go(
                      i === 0
                        ? 'customers'
                        : k === 'low' || k === 'out'
                          ? 'inventory?stock=' + k
                          : 'inventory',
                    )
                  }
                >
                  <span>
                    <Icon />
                    {t(k)}
                  </span>
                  <strong dir="ltr">{v}</strong>
                </button>
              )
            })}
          </div>
        </section>
      </div>
      {!reports && (
        <div className="row quick">
          <strong>{t('quick')}</strong>
          {quick.map(([kind, key, Icon]) => (
            <Button key={kind} variant="outline" onClick={() => (kind === 'pos' ? go(kind) : open({ kind }))}>
              <Icon />
              {t(key)}
            </Button>
          ))}
        </div>
      )}
      {reports ? (
        <div className="two">
          <section>
            <h2>{t('spent')}</h2>
            <Chart rows={daily} series={['spent']} />
          </section>
          <section>
            <h2>{t('byCategory')}</h2>
            <Chart rows={categories} x="name" series={['revenue']} />
          </section>
          <section>
            <h2>{t('best')}</h2>
            <Chart rows={ranked.slice(0, 8)} x="name" series={['qty']} />
          </section>
          <section>
            <h2>{t('profitable')}</h2>
            <Chart
              rows={[...ranked].sort((a, b) => b.gross - a.gross).slice(0, 8)}
              x="name"
              series={['gross']}
            />
          </section>
        </div>
      ) : (
        <section>
          <div className="between">
            <h2>{t('recent')}</h2>
            <button className="link" onClick={() => go('sales')}>
              {t('sales')} <ArrowRight className="mirror" />
            </button>
          </div>
          <SalesTable mini rows={entries.filter((s) => within(s.date, r)).slice(0, 5)} />
        </section>
      )}
      <section>
        <h2>{t('best')}</h2>
        <Table
          rows={ranked}
          columns={[
            ['product', (p) => <bdi>{p.name}</bdi>, (p) => p.name],
            ['qty', (p) => p.qty, (p) => p.qty],
            ['revenue', (p) => money(p.revenue), (p) => p.revenue],
            ['gross', (p) => <Amount n={p.gross} profit />, (p) => p.gross],
          ]}
        />
      </section>
      {!reports && (
        <div className="two">
          <section>
            <h2>{t('alerts')}</h2>
            <Table
              rows={alerts}
              limit={5}
              columns={[
                ['product', (p) => <ProductName p={p} />],
                ['stock', (p) => p.stock, (p) => p.stock],
                [
                  'actions',
                  (p) => (
                    <button
                      className="link"
                      onClick={() => open({ kind: 'purchase', record: { product_id: p.id } })}
                    >
                      {t('purchase')}
                    </button>
                  ),
                ],
              ]}
            />
          </section>
          <section>
            <h2>{t('outstanding')}</h2>
            <Table
              rows={due}
              limit={5}
              columns={[
                [
                  'customer',
                  (p) => (
                    <button className="link" onClick={() => open({ kind: 'profile', record: { id: p.id } })}>
                      {p.name}
                    </button>
                  ),
                ],
                ['balance', (p) => money(p.due), (p) => p.due],
              ]}
            />
          </section>
        </div>
      )}
    </div>
  )
}

import Decimal from 'decimal.js'
import { TZDate } from '@date-fns/tz'
import { format, subDays, startOfMonth, endOfMonth, startOfYear, subMonths } from 'date-fns'
export type Lang = 'en' | 'ar'
export type Row = { id: string }
export type Settings = {
  name: string
  name_ar: string
  phone: string
  email: string
  address: string
  logo: string
  color: string
  prefix: string
  currency: string
  footer: string
  footer_ar: string
  language: Lang
  receipt_language: Lang
  paper: string
  minimum: number
}
export type Category = Row & { name: string; active: boolean }
export type Product = Category & {
  name_ar: string
  sku: string
  category_id: string
  brand: string
  model: string
  description: string
  specs: string
  image: string
  warranty: number
  unit: string
  price: number
  cost: number
  stock: number
  minimum: number
}
export type Customer = Category & {
  phone: string
  email: string
  address: string
  notes: string
  created_at: string
}
export type Expense = Category & { category: string; amount: number; date: string; notes: string }
export type Sale = Row & {
  date: string
  created_at: string
  invoice: string
  customer_id: string
  customer: Pick<Customer, 'name' | 'phone'> | null
  shop: Settings
  subtotal: number
  discount: number
  total: number
  paid: number
  tendered: number
  method: string
  notes: string
  cost: number
}
export type Item = Row &
  Pick<Product, 'name' | 'name_ar' | 'unit' | 'price' | 'warranty'> & {
    sale_id: string
    product_id: string
    qty: number
    unit_cost: number
    revenue: number
    cost: number
    category: string
  }
export type Payment = Row & { sale_id: string; date: string; method: string; amount: number }
type Correction = Row & { sale_id: string; date: string; kind: string; reason: string }
type Reversal = {
  return_id: string
  item_id: string
  qty: number
  cost: number
  revenue: number
  resellable: boolean
}
type Movement = Row & {
  product_id: string
  kind: string
  date: string
  created_at: string
  previous: number
  qty: number
  remaining: number
  cost: number
  reference: string
  notes: string
}
export type Data = {
  settings: Settings
  products: Product[]
  categories: Category[]
  customers: Customer[]
  expenses: Expense[]
  sales: Sale[]
  sale_items: Item[]
  payments: Payment[]
  sale_returns: Correction[]
  sale_return_items: Reversal[]
  stock_movements: Movement[]
  stock_purchases: (Row & { supplier: string; total: number })[]
}
export const methods = ['cash', 'bank', 'whish', 'other']
export const units = ['piece', 'box', 'm', 'kg', 'l']
export const expenseTypes = [
  'rent',
  'salaries',
  'transport',
  'electricity',
  'fuel',
  'maintenance',
  'internet',
  'other',
]
export const pages = [
  'dashboard',
  'pos',
  'sales',
  'inventory',
  'customers',
  'expenses',
  'reports',
  'settings',
]
export const zone = 'Asia/Beirut'
export const now = () => TZDate.tz(zone)
export const iso = (date: Date) => format(date, 'yyyy-MM-dd')
export const today = () => iso(now())
export const time = (s: string) => format(new TZDate(s, zone), 'HH:mm')
export const periods = ['today', 'yesterday', 'week', 'month', 'lastMonth', 'year', 'custom']
export function range(key: string) {
  const d = now(),
    last = subMonths(d, 1),
    y = subDays(d, 1)
  const start =
    key === 'week'
      ? subDays(d, 6)
      : key === 'month'
        ? startOfMonth(d)
        : key === 'year'
          ? startOfYear(d)
          : key === 'lastMonth'
            ? startOfMonth(last)
            : key === 'yesterday'
              ? y
              : d
  return { from: iso(start), to: iso(key === 'lastMonth' ? endOfMonth(last) : key === 'yesterday' ? y : d) }
}
export type Range = ReturnType<typeof range>
export const within = (date: string, r: Range) => date >= r.from && date <= r.to
export const label = (p: { name: string; name_ar: string }, lang: Lang) =>
  lang === 'ar' ? p.name_ar || p.name : p.name || p.name_ar
export const status = (p: Product) => (!p.stock ? 'out' : p.stock <= p.minimum ? 'low' : 'inStock')
export const paymentStatus = (total: number, paid: number) =>
  paid >= total ? 'settled' : paid ? 'partial' : 'unpaid'
export const whole = (unit: string) => ['piece', 'box'].includes(unit)
export const dec = (n: Decimal.Value) => new Decimal(n || 0)
export const round = (x: Decimal.Value, places = 2) => dec(x).toDecimalPlaces(places).toNumber()
export const sum = <T>(rows: T[], f: (row: T) => number) =>
  rows.reduce((a, x) => a.plus(f(x)), dec(0)).toNumber()
export const line = (qty: number, price: number) => round(dec(qty).times(price))
export const margin = (profit: number, total: number) =>
  total ? round(dec(profit).times(100).div(total), 1) : 0
const formatters = new Map<string, Intl.NumberFormat>()
export const money = (n: number, currency: string) => {
  if (!formatters.has(currency))
    formatters.set(
      currency,
      new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    )
  return formatters.get(currency)!.format(n)
}
export type CartLine = { product_id: string; price: string; qty: string }
export function quote(rows: CartLine[], products: Product[], input: number, mode: string) {
  const items = rows.map((r) => {
    const p = products.find((p) => p.id === r.product_id)!
    const qty = Number(r.qty),
      price = Number(r.price)
    return {
      ...p,
      product_id: p.id,
      qty,
      price,
      unit_cost: p.cost,
      cost: line(qty, p.cost),
      revenue: line(qty, price),
      sale_id: '',
      category: p.category_id,
    }
  })
  const subtotal = sum(items, (i) => i.revenue),
    cost = sum(items, (i) => i.cost)
  const discount = mode === 'percent' ? round(dec(subtotal).mul(input).div(100)) : input
  const total = round(dec(subtotal).minus(discount)),
    profit = round(total - cost)
  let running = dec(0),
    assigned = dec(0)
  for (const i of items) {
    running = running.plus(i.revenue)
    const net = subtotal ? dec(round(running.mul(total).div(subtotal))) : dec(0)
    i.revenue = net.minus(assigned).toNumber()
    assigned = net
  }
  const below = items.some((i) => i.revenue < i.cost || i.price < i.unit_cost)
  return { items, subtotal, cost, discount, total, profit, below }
}
function groupBy<T>(rows: T[], key: (x: T) => string) {
  const groups = new Map<string, T[]>()
  for (const x of rows) {
    const id = key(x)
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id)!.push(x)
  }
  return groups
}
export function ledger(
  db: Pick<Data, 'sales' | 'sale_items' | 'payments' | 'sale_returns' | 'sale_return_items'>,
) {
  const items = groupBy(db.sale_items, (i) => i.sale_id)
  const returns = groupBy(db.sale_returns, (r) => r.sale_id)
  const reversed = groupBy(db.sale_return_items, (r) => r.item_id)
  const payments = groupBy(db.payments, (p) => p.sale_id)
  return db.sales.map((s) => {
    const lines = (items.get(s.id) || []).map((i) => {
      const rev = reversed.get(i.id) || []
      return { ...i, left: round(i.qty - sum(rev, (r) => r.qty), 3), rev }
    })
    const corrections = returns.get(s.id) || []
    const rev = lines.flatMap((i) => i.rev)
    const amount = round(s.total - sum(rev, (r) => r.revenue)),
      expense = round(s.cost - sum(rev, (r) => r.cost))
    const received = sum(payments.get(s.id) || [], (p) => p.amount)
    const state = corrections.some((c) => c.kind === 'cancel')
      ? 'cancelled'
      : !corrections.length
        ? 'completed'
        : lines.some((i) => i.left)
          ? 'partReturned'
          : 'returned'
    return {
      ...s,
      lines,
      corrections,
      amount,
      expense,
      received,
      due: round(amount - received),
      state,
      payment: paymentStatus(amount, received),
      profit: round(amount - expense),
    }
  })
}
export type Entry = ReturnType<typeof ledger>[number]
export function report(db: Data, r: Range, entries = ledger(db)) {
  const buckets = new Map<
    string,
    { date: string; revenue: number; cogs: number; spent: number; collected: number; count: number }
  >()
  const day = (date: string) => {
    if (!buckets.has(date)) buckets.set(date, { date, revenue: 0, cogs: 0, spent: 0, collected: 0, count: 0 })
    return buckets.get(date)!
  }
  const ranking = new Map<
    string,
    { id: string; name: string; name_ar: string; qty: number; gross: number; revenue: number }
  >()
  const categories = new Map<string, number>()
  function record(i: Item, qty: number, revenue: number, cost: number, date: string) {
    if (!within(date, r)) return
    const d = day(date)
    d.revenue = round(d.revenue + revenue)
    d.cogs = round(d.cogs + cost)
    const p = ranking.get(i.product_id) || {
      id: i.product_id,
      name: i.name,
      name_ar: i.name_ar,
      qty: 0,
      gross: 0,
      revenue: 0,
    }
    p.qty = round(p.qty + qty, 3)
    p.gross = round(p.gross + revenue - cost)
    p.revenue = round(p.revenue + revenue)
    ranking.set(p.id, p)
    categories.set(i.category, round((categories.get(i.category) || 0) + revenue))
  }
  const dates = new Map(db.sale_returns.map((c) => [c.id, c.date]))
  for (const s of entries) {
    if (within(s.date, r)) day(s.date).count++
    for (const i of s.lines) {
      record(i, i.qty, i.revenue, i.cost, s.date)
      for (const rev of i.rev) record(i, -rev.qty, -rev.revenue, -rev.cost, dates.get(rev.return_id)!)
    }
  }
  for (const e of db.expenses)
    if (e.active && within(e.date, r)) day(e.date).spent = round(day(e.date).spent + e.amount)
  for (const p of db.payments)
    if (within(p.date, r)) day(p.date).collected = round(day(p.date).collected + p.amount)
  const daily = [...buckets.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({ ...d, gross: round(d.revenue - d.cogs), net: round(d.revenue - d.cogs - d.spent) }))
  const revenue = sum(daily, (d) => d.revenue),
    gross = sum(daily, (d) => d.gross)
  return {
    daily,
    best: [...ranking.values()].sort((a, b) => b.qty - a.qty),
    categories: [...categories].map(([name, revenue]) => ({ name, revenue })),
    metrics: {
      revenue,
      cogs: sum(daily, (d) => d.cogs),
      gross,
      spent: sum(daily, (d) => d.spent),
      net: sum(daily, (d) => d.net),
      collected: sum(daily, (d) => d.collected),
      count: sum(daily, (d) => d.count),
      margin: margin(gross, revenue),
    },
  }
}

'use client'
import { useEffect, useRef, useState } from 'react'
import { Popover } from 'radix-ui'
import { toast } from 'sonner'
import {
  Plus,
  UserPlus,
  ChevronDown,
  Trash2,
  ShoppingCart,
  Check,
  ReceiptText,
  X,
  Package,
} from 'lucide-react'
import {
  type CartLine,
  type Sale,
  label,
  methods,
  quote,
  today,
  round,
  line,
  margin,
  whole,
  dec,
} from '@/lib/model'
import { usePrefs } from './preferences'
import {
  type PrintSettings,
  Amount,
  Confirm,
  DialogFrame,
  Empty,
  Facts,
  Filter,
  IconAction,
  SearchBox,
  useShop,
  matches,
} from './shared'
import { Button } from './ui/button'
import { productMatch } from './records'
import { Receipt } from './receipt'
function CustomerPicker({ name, select }: { name?: string; select: (id: string) => void }) {
  const { db } = useShop()
  const { t } = usePrefs()
  const [query, find] = useState('')
  const [choosing, choose] = useState(false)
  const customers = choosing ? db.customers.filter((c) => c.active && matches(query, c.name, c.phone)) : []
  function pick(id: string) {
    select(id)
    choose(false)
  }
  return (
    <div className="picker">
      <Popover.Root
        open={choosing}
        onOpenChange={(open) => {
          if (open) find('')
          choose(open)
        }}
      >
        <Popover.Trigger asChild>
          <Button className="w-full" variant="outline">
            <bdi>{name || t('walkIn')}</bdi>
            <ChevronDown />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="choices"
            aria-label={t('customer')}
            sideOffset={5}
            collisionPadding={10}
          >
            <SearchBox placeholder="customerSearch" value={query} change={find} />
            <div className="customerOptions">
              <button onClick={() => pick('')}>{t('walkIn')}</button>
              {customers.map((c) => (
                <button key={c.id} onClick={() => pick(c.id)}>
                  <bdi>{c.name}</bdi>
                  {c.phone && (
                    <>
                      {' '}
                      · <bdi dir="ltr">{c.phone}</bdi>
                    </>
                  )}
                </button>
              ))}
              {!customers.length && <p role="status">{t('noCustomersFound')}</p>}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}

export function Pos({ active }: { active: boolean }) {
  const { db, money, save, open, busy, images } = useShop(),
    { t, lang } = usePrefs()
  const [cart, set] = useState<CartLine[]>([]),
    [term, search] = useState(''),
    [cat, category] = useState(''),
    [available, onlyAvailable] = useState(false),
    [customer, select] = useState('')
  const [discount, reduce] = useState('0'),
    [mode, changeMode] = useState('fixed'),
    [paid, pay] = useState(''),
    [method, changeMethod] = useState('cash'),
    [notes, note] = useState(''),
    [date, changeDate] = useState(today)
  const [dialog, show] = useState<'' | 'draft' | 'clear' | 'belowCost' | 'draftBelowCost'>(''),
    [error, alert] = useState(''),
    [id, setId] = useState(() => crypto.randomUUID())
  const [printSettings, configure] = useState<PrintSettings>()
  const panel = useRef<HTMLElement>(null)
  const [cartVisible, setCartVisible] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setCartVisible(entry.isIntersecting), {
      rootMargin: '0px 0px -80px 0px',
    })
    if (active && panel.current) observer.observe(panel.current)
    return () => observer.disconnect()
  }, [active])
  const buyer = db.customers.find((c) => c.id === customer)
  const products = !active
    ? []
    : db.products.filter(
        (p) =>
          p.active && (!available || p.stock > 0) && (!cat || p.category_id === cat) && productMatch(term, p),
      )
  const q = quote(cart, db.products, Number(discount), mode)
  const amount = paid === '' ? q.total : Number(paid),
    balance = round(q.total - amount)
  function clear() {
    set([])
    configure(undefined)
    search('')
    category('')
    reduce('0')
    changeMode('fixed')
    select('')
    pay('')
    note('')
    changeMethod('cash')
    changeDate(today())
    alert('')
    show('')
    setId(crypto.randomUUID())
  }
  function update(i: number, data: Partial<CartLine>) {
    set(cart.map((r, j) => (i === j ? { ...r, ...data } : r)))
    alert('')
  }
  function add(product_id: string, price: number, stock: number) {
    const idx = cart.findIndex((r) => r.product_id === product_id)
    if (idx >= 0 && Number(cart[idx].qty) >= stock) {
      toast.info(t('maxStock'))
      return
    }
    if (idx < 0) set([...cart, { product_id, price: String(price), qty: String(Math.min(1, stock)) }])
    else update(idx, { qty: String(Math.min(stock, Number(cart[idx].qty) + 1)) })
    alert('')
  }
  function validate() {
    if (!cart.length) return 'emptyCart'
    if (q.items.some((i, k) => !cart[k].price || i.price < 0 || i.price !== round(i.price)))
      return 'cartPrice'
    if (q.items.some((i) => i.qty > i.stock || !i.active)) return 'insufficient'
    if (q.items.some((i) => i.qty <= 0 || i.qty !== round(i.qty, whole(i.unit) ? 0 : 3)))
      return 'quantityError'
    if (
      Number(discount) < 0 ||
      Number(discount) > (mode === 'percent' ? 100 : q.subtotal) ||
      Number(discount) !== round(Number(discount))
    )
      return 'discountError'
    if (amount < 0 || amount !== round(amount)) return 'paymentError'
    if (!date || date > today()) return 'invalidDate'
    if (balance > 0 && !buyer?.active) return 'customerRequired'
    return ''
  }
  const issue = validate()
  const validTotal = !['discountError', 'cartPrice', 'insufficient', 'quantityError'].includes(issue)
  async function finish(preview: boolean, confirmed = false) {
    const msg = validate()
    if (msg) {
      show('')
      alert(msg)
      return
    }
    alert('')
    if (preview) return show('draft')
    if (q.below && !confirmed) return show(dialog === 'draft' ? 'draftBelowCost' : 'belowCost')
    const result = await save('sale', {
      id,
      customer_id: customer,
      items: cart,
      discount: Number(discount),
      discount_type: mode,
      paid: amount,
      method,
      notes,
      date,
      confirmed,
    })
    if (result) {
      clear()
      open({ kind: 'receipt', record: { sale_id: result }, printSettings })
    }
  }
  function dismiss() {
    show(dialog === 'draftBelowCost' ? 'draft' : '')
  }
  function draft(): Sale {
    return {
      id,
      customer_id: customer,
      customer: buyer || null,
      shop: db.settings,
      subtotal: q.subtotal,
      cost: q.cost,
      total: q.total,
      discount: q.discount,
      paid: Math.min(q.total, amount),
      tendered: amount,
      method,
      notes,
      date,
      created_at: new Date().toISOString(),
      invoice: '',
    }
  }
  if (!active) return null
  return (
    <div className="pos">
      <div className="stack catalog">
        <div className="toolbar">
          <SearchBox value={term} change={search} placeholder="productSearch" />
          <Filter
            name="category"
            options={db.categories.filter((c) => c.active)}
            value={cat}
            change={category}
          />
          <label className="row availability">
            <input type="checkbox" checked={available} onChange={(e) => onlyAvailable(e.target.checked)} />
            {t('stockOnly')}
          </label>
        </div>
        <div className="tiles">
          {products.map((p) => (
            <button
              key={p.id}
              disabled={!p.stock}
              className="tile"
              onClick={() => add(p.id, p.price, p.stock)}
            >
              {images[p.image] ? (
                <img alt="" src={images[p.image]} />
              ) : (
                <span className="tileCategory">
                  <Package />
                  {db.categories.find((c) => c.id === p.category_id)?.name}
                </span>
              )}
              <strong dir="auto">{label(p, lang)}</strong>
              <small>
                <bdi dir="ltr">{p.sku}</bdi> ·{' '}
                {p.stock ? (
                  <>
                    {p.stock} {t(p.unit)}
                  </>
                ) : (
                  t('out')
                )}
              </small>
              <span className="between">
                <bdi>{money(p.price)}</bdi>
                {cart.some((i) => i.product_id === p.id) ? (
                  <span className="cartCount">
                    {t('cartItems')} {cart.find((i) => i.product_id === p.id)?.qty}
                  </span>
                ) : (
                  p.stock > 0 && <Plus />
                )}
              </span>
            </button>
          ))}
        </div>
        {!products.length && <Empty />}
      </div>
      {cart.length > 0 && !cartVisible && (
        <Button className="cartJump" onClick={() => panel.current?.scrollIntoView({ behavior: 'smooth' })}>
          <ShoppingCart />
          {t('cart')} ({cart.length}) · <bdi dir="ltr">{validTotal ? money(q.total) : '—'}</bdi>
        </Button>
      )}
      <section ref={panel} className="cart stack" onChange={() => alert('')}>
        <div className="between">
          <h2>
            <ShoppingCart /> {t('cart')} ({cart.length})
          </h2>
          {cart.length > 0 && (
            <IconAction name="clear" click={() => show('clear')}>
              <Trash2 />
            </IconAction>
          )}
        </div>
        <div className="nowrap">
          <CustomerPicker name={buyer?.name} select={select} />
          <IconAction name="addCustomer" click={() => open({ kind: 'customer', done: select })}>
            <UserPlus />
          </IconAction>
        </div>
        {!cart.length && <Empty msg="emptyCart" />}
        {q.items.map((i, k) => (
          <div className="cartLine" key={i.id}>
            <div className="between">
              <strong dir="auto">{label(i, lang)}</strong>
              <IconAction name="remove" click={() => set(cart.filter((r) => r.product_id !== i.id))}>
                <X />
              </IconAction>
            </div>
            <small>
              {t('stock')} {i.stock} {t(i.unit)} · {t('cost')} {money(i.unit_cost)}
            </small>
            <div className="formGrid">
              {(['qty', 'price'] as const).map((f) => (
                <label key={f}>
                  {t(f)}
                  <input
                    dir="ltr"
                    type="number"
                    min={0}
                    max={f === 'qty' ? i.stock : undefined}
                    step={f === 'price' ? 0.01 : whole(i.unit) ? 1 : 0.001}
                    value={cart[k][f]}
                    onChange={(e) => update(k, { [f]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            {validTotal && (
              <div className="between">
                <small>
                  {t('gross')} <Amount profit n={round(dec(i.revenue).minus(i.cost))} />
                </small>
                <strong>{money(line(i.qty, i.price))}</strong>
              </div>
            )}
          </div>
        ))}
        {cart.length > 0 && (
          <>
            <h3>{t('summary')}</h3>
            <div className="formGrid">
              <label>
                {t('discount')}
                <input
                  type="number"
                  min="0"
                  step=".01"
                  value={discount}
                  onChange={(e) => reduce(e.target.value)}
                />
              </label>
              <label>
                {t('type')}
                <Filter
                  name="type"
                  options={['fixed', 'percent']}
                  value={mode}
                  change={changeMode}
                  all={false}
                />
              </label>
            </div>
            {validTotal && (
              <Facts
                values={{
                  subtotal: money(q.subtotal),
                  ...(q.discount ? { discount: money(-q.discount) } : {}),
                  cogs: money(q.cost),
                  gross: <Amount n={q.profit} profit />,
                  margin: margin(q.profit, q.total) + '%',
                }}
              />
            )}
            <div className="between">
              <h3>{t('paymentSummary')}</h3>
              <bdi dir="ltr" className="checkoutTotal">
                {validTotal ? money(q.total) : '—'}
              </bdi>
            </div>
            <div className="formGrid">
              <label>
                {t('paid')}
                <input
                  type="number"
                  min="0"
                  step=".01"
                  placeholder={validTotal ? String(q.total) : ''}
                  value={paid}
                  onChange={(e) => pay(e.target.value)}
                />
              </label>
              <label>
                {t('method')}
                <Filter name="method" all={false} options={methods} value={method} change={changeMethod} />
              </label>
              <label>
                {t('date')}
                <input type="date" max={today()} value={date} onChange={(e) => changeDate(e.target.value)} />
              </label>
              <label>
                {t('receiptNotes')}
                <input dir="auto" value={notes} onChange={(e) => note(e.target.value)} />
              </label>
            </div>
            {date < today() && <small>{t('saleDateHelp')}</small>}
            {paid === '' && <small>{t('paidHelp')}</small>}
            {validTotal && issue !== 'paymentError' && balance !== 0 && (
              <Facts values={balance > 0 ? { balance: money(balance) } : { change: money(-balance) }} />
            )}
            {validTotal && q.below && <p className="negative">{t('belowCost')}</p>}
            {(error || !validTotal) && issue && (
              <p role="alert" className="negative">
                {t(issue)}
              </p>
            )}
            <Button variant="outline" disabled={busy || !cart.length} onClick={() => finish(true)}>
              <ReceiptText />
              {t('preview')}
            </Button>
            <Button disabled={busy || !cart.length} onClick={() => finish(false)}>
              <Check />
              {t('complete')}
            </Button>
          </>
        )}
      </section>
      {dialog && (
        <DialogFrame close={dismiss}>
          {(dialog === 'draft' || dialog === 'draftBelowCost') && (
            <Receipt
              document={{ sale: draft(), items: q.items, draft: true }}
              close={dismiss}
              complete={() => finish(false)}
              initial={printSettings}
              onSelection={configure}
            />
          )}
          {dialog === 'clear' && (
            <Confirm message={t('clearCartConfirm')} destructive close={dismiss} onConfirm={clear} />
          )}
          {(dialog === 'belowCost' || dialog === 'draftBelowCost') && (
            <Confirm message={t('belowCost')} close={dismiss} onConfirm={() => finish(false, true)} />
          )}
        </DialogFrame>
      )}
    </div>
  )
}

'use client'
import { Children, useContext, createContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Dialog } from 'radix-ui'
import {
  ArrowUpDown,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Search,
  X,
  CalendarDays,
  Package,
} from 'lucide-react'
import { type Data, type Entry, type Product, type Range, periods, range, label, today } from '@/lib/model'
import { usePrefs, Switcher } from './preferences'
import { Button } from './ui/button'
export type Payload = Record<string, unknown>
export type PrintSettings = { language: 'en' | 'ar'; paper: string }
export type Edit = {
  printSettings?: PrintSettings
  kind: string
  record?: Payload
  done?: (id: string) => void
}
export type Shop = {
  db: Data
  entries: Entry[]
  money: (n: number) => string
  images: Record<string, string>
  go: (p: string) => void
  open: (edit: Edit) => void
  save: (kind: string, data: Payload) => Promise<string>
  busy: boolean
  reload: () => Promise<void>
}
export const ShopContext = createContext<Shop>(null!)
export const useShop = () => useContext(ShopContext)
const DialogStep = createContext<'hidden' | 'first' | 'nested' | null>(null)

// One portal and focus trap per workflow. Keep earlier steps mounted for draft fields and scroll position.
export function DialogFrame({ children, close }: { children: ReactNode; close: () => void }) {
  const { lang } = usePrefs()
  const { busy } = useShop()
  const frame = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const focus = useRef<HTMLElement[]>([])
  const steps = Children.toArray(children)
  const depth = steps.length
  useLayoutEffect(() => {
    focus.current.length = depth
    const previous = focus.current[depth - 1]
    const target = previous?.isConnected
      ? previous
      : frame.current?.querySelector<HTMLElement>('[data-title]')
    target?.focus({ preventScroll: true })
  }, [depth])
  function dismiss() {
    if (!busy && !frame.current?.querySelector('form[aria-busy="true"]')) close()
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) dismiss()
      }}
    >
      <Dialog.Portal>
        {/* Wait for a full click so dragging out of the form doesn't discard it. */}
        <Dialog.Overlay className="overlay" onClick={dismiss} />
        <Dialog.Content
          ref={frame}
          className="dialogFrame"
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          aria-describedby={undefined}
          onInteractOutside={(e) => e.preventDefault()}
          onFocusCapture={(e) => {
            focus.current[depth - 1] = e.target
          }}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
            frame.current?.querySelector<HTMLElement>('[data-title]')?.focus({ preventScroll: true })
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            if (!document.querySelector('.dialogFrame')) opener.current?.focus({ preventScroll: true })
          }}
        >
          {steps.map((child, i) => (
            <DialogStep.Provider key={i} value={i < depth - 1 ? 'hidden' : i ? 'nested' : 'first'}>
              {child}
            </DialogStep.Provider>
          ))}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function Modal({
  title,
  close,
  children,
  wide = false,
  showLanguage = true,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
  showLanguage?: boolean
}) {
  const { t } = usePrefs()
  const { busy } = useShop()
  const step = useContext(DialogStep)
  const panel = (
    <div hidden={step === 'hidden'} className={wide ? 'modal wide' : 'modal'}>
      <header>
        {step === 'nested' && (
          <Dialog.Close asChild>
            <Button disabled={busy} aria-label={t('back')} title={t('back')} variant="ghost" size="icon">
              <ChevronLeft className="mirror" />
            </Button>
          </Dialog.Close>
        )}
        {step !== 'hidden' && (
          <Dialog.Title tabIndex={-1} data-title>
            <bdi>{title}</bdi>
          </Dialog.Title>
        )}
        {showLanguage && <Switcher />}
        <Dialog.Close asChild>
          <Button disabled={busy} aria-label={t('close')} title={t('close')} variant="ghost" size="icon">
            <X />
          </Button>
        </Dialog.Close>
      </header>
      {children}
    </div>
  )
  return step ? panel : <DialogFrame close={close}>{panel}</DialogFrame>
}
export function Confirm({
  onConfirm,
  close,
  message,
  destructive = false,
}: {
  onConfirm: () => void
  close: () => void
  message?: string
  destructive?: boolean
}) {
  const { t } = usePrefs(),
    { busy } = useShop()
  return (
    <Modal title={t('confirm')} close={close}>
      <p>{message || t('areSure')}</p>
      <div className="end">
        <Button disabled={busy} variant="outline" onClick={close}>
          {t('close')}
        </Button>
        <Button disabled={busy} variant={destructive ? 'destructive' : 'default'} onClick={onConfirm}>
          {t('confirm')}
        </Button>
      </div>
    </Modal>
  )
}
export function Empty({ msg = 'empty' }: { msg?: string }) {
  const { t } = usePrefs()
  return (
    <div className="empty">
      <Inbox />
      {t(msg)}
    </div>
  )
}
export function Badge({ value }: { value: string }) {
  const { t } = usePrefs()
  return <span className={'badge ' + value}>{t(value)}</span>
}
export function Amount({ n, profit = false }: { n: number; profit?: boolean }) {
  const { money } = useShop()
  return (
    <bdi dir="ltr" className={n < 0 ? 'negative' : profit ? 'positive' : ''}>
      {money(n)}
    </bdi>
  )
}
export function ProductName({ p }: { p: Product }) {
  const { lang } = usePrefs(),
    { images } = useShop()
  return (
    <div className="productName">
      {images[p.image] ? (
        <img alt="" src={images[p.image]} />
      ) : (
        <span>
          <Package />
        </span>
      )}
      <div>
        <bdi>{label(p, lang)}</bdi>
        <small dir="ltr">{p.sku}</small>
      </div>
    </div>
  )
}
export function SearchBox({
  value,
  change,
  placeholder = 'search',
}: {
  value: string
  change: (s: string) => void
  placeholder?: string
}) {
  const { t } = usePrefs()
  return (
    <div className="search inputIcon">
      <Search />
      <input
        type="search"
        aria-label={t(placeholder)}
        placeholder={t(placeholder)}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </div>
  )
}
export type Option = string | { id: string; name: string }
export function Options({ options }: { options: Option[] }) {
  const { t } = usePrefs()
  return options.map((o) =>
    typeof o === 'string' ? (
      <option key={o} value={o}>
        {t(o)}
      </option>
    ) : (
      <option key={o.id} value={o.id}>
        {o.name}
      </option>
    ),
  )
}
export function Filter({
  name,
  value,
  options,
  change,
  all = true,
}: {
  name: string
  value: string
  options: Option[]
  change: (v: string) => void
  all?: boolean
}) {
  const { t } = usePrefs()
  return (
    <select aria-label={t(name)} value={value} onChange={(e) => change(e.target.value)}>
      {all && (
        <option value="">
          {t(name)} · {t('all')}
        </option>
      )}
      <Options options={options} />
    </select>
  )
}
export function Period({
  value,
  change,
  all = false,
}: {
  value: Range
  change: (r: Range) => void
  all?: boolean
}) {
  const { t } = usePrefs()
  const [key, set] = useState(all ? 'all' : 'today')
  return (
    <div className="row period">
      <CalendarDays size={17} />
      <Filter
        name="period"
        value={key}
        change={(k) => {
          set(k)
          change(k === 'all' ? allTime : range(k))
        }}
        all={false}
        options={all ? ['all', ...periods] : periods}
      />
      {key === 'custom' &&
        (['from', 'to'] as const).map((k) => (
          <label key={k}>
            {t(k)}
            <input
              type="date"
              value={value[k]}
              max={k === 'from' ? value.to : today()}
              min={k === 'to' ? value.from : undefined}
              onChange={(e) => change({ ...value, [k]: e.target.value })}
            />
          </label>
        ))}
    </div>
  )
}
export const allTime = { from: '0001-01-01', to: '9999-12-31' }
export function matches(term: string, ...fields: (string | null | undefined)[]) {
  return fields.join(' ').toLowerCase().includes(term.trim().toLowerCase())
}
export type Column<T> = [string, (item: T) => ReactNode, ((item: T) => string | number)?]
export function Table<T extends { id: string }>({
  rows,
  columns,
  limit = 10,
  compact,
}: {
  rows: T[]
  columns: Column<T>[]
  limit?: number
  compact?: string[]
}) {
  const { t, lang } = usePrefs()
  const [sort, setSort] = useState({ idx: -1, dir: 1 }),
    [index, set] = useState(0)
  const [expanded, expand] = useState('')
  const pages = Math.ceil(rows.length / limit),
    page = Math.max(0, Math.min(pages - 1, index))
  const by = columns[sort.idx]?.[2]
  const ordered = by
    ? [...rows].sort(
        (a, b) =>
          sort.dir *
          (typeof by(a) === 'number' && typeof by(b) === 'number'
            ? Number(by(a)) - Number(by(b))
            : String(by(a)).localeCompare(String(by(b)), lang, { numeric: true })),
      )
    : rows
  if (!rows.length) return <Empty />
  return (
    <>
      {compact && (
        <div className="compactOrder">
          <select
            aria-label={t('sortBy')}
            value={sort.idx}
            onChange={(e) => {
              set(0)
              setSort({ idx: Number(e.target.value), dir: 1 })
            }}
          >
            <option value={-1}>{t('sortBy')}</option>
            {columns.map(
              ([name, , getter], idx) =>
                getter && (
                  <option key={name} value={idx}>
                    {t(name)}
                  </option>
                ),
            )}
          </select>
          <Button
            variant="ghost"
            size="icon"
            disabled={sort.idx < 0}
            aria-label={t('reverseSort')}
            onClick={() => {
              set(0)
              setSort({ ...sort, dir: -sort.dir })
            }}
          >
            {sort.dir === 1 ? <ArrowUp /> : <ArrowDown />}
          </Button>
        </div>
      )}
      <div className={compact ? 'scroll compactTable' : 'scroll'}>
        <table>
          <thead>
            <tr>
              {columns.map(([name, , getter], i) => (
                <th
                  key={name}
                  aria-sort={sort.idx === i ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
                >
                  {getter ? (
                    <button
                      onClick={() => {
                        set(0)
                        setSort({ idx: i, dir: sort.idx === i ? -sort.dir : 1 })
                      }}
                    >
                      {t(name)}
                      {sort.idx !== i ? (
                        <ArrowUpDown size={13} />
                      ) : sort.dir === 1 ? (
                        <ArrowUp size={13} />
                      ) : (
                        <ArrowDown size={13} />
                      )}
                    </button>
                  ) : (
                    t(name)
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordered.slice(page * limit, (page + 1) * limit).map((row) => (
              <tr key={row.id} data-expanded={expanded === row.id}>
                {columns.map(([name, cell]) => {
                  const content = cell(row)
                  return (
                    <td
                      key={name}
                      data-field={name}
                      data-label={compact ? t(name) : undefined}
                      data-primary={compact?.includes(name)}
                    >
                      {typeof content === 'string' ? <bdi dir="auto">{content}</bdi> : content}
                    </td>
                  )
                })}
                {compact && (
                  <td className="compactMore">
                    <button
                      aria-expanded={expanded === row.id}
                      onClick={() => expand(expanded === row.id ? '' : row.id)}
                    >
                      {t(expanded === row.id ? 'lessDetails' : 'moreDetails')}
                      <ChevronDown />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="end pager">
          <Button
            variant="outline"
            size="icon"
            disabled={!page}
            aria-label={t('previous')}
            onClick={() => set(page - 1)}
          >
            <ChevronLeft className="mirror" />
          </Button>
          <bdi>
            {page + 1} / {pages}
          </bdi>
          <Button
            variant="outline"
            size="icon"
            aria-label={t('next')}
            disabled={page + 1 >= pages}
            onClick={() => set(page + 1)}
          >
            <ChevronRight className="mirror" />
          </Button>
        </div>
      )}
    </>
  )
}
export function Facts({ values }: { values: Record<string, ReactNode> }) {
  const { t } = usePrefs()
  return (
    <dl>
      {Object.entries(values).map(([k, v]) => (
        <div className="between" key={k}>
          <dt>{t(k)}</dt>
          <dd>{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}
export function IconAction({
  name,
  click,
  children,
}: {
  name: string
  click: () => void
  children: ReactNode
}) {
  const { t } = usePrefs()
  return (
    <Button type="button" size="icon" variant="ghost" aria-label={t(name)} title={t(name)} onClick={click}>
      {children}
    </Button>
  )
}

'use client'
import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import {
  LayoutDashboard,
  ShoppingCart,
  ReceiptText,
  Warehouse,
  Users,
  Wallet,
  ChartNoAxesCombined,
  Settings,
  LogOut,
  PanelLeft,
  RefreshCw,
  Menu,
  X,
  Plus,
} from 'lucide-react'
import { toast } from 'sonner'
import { type Data, pages, ledger, label, money } from '@/lib/model'
import { refreshRecord } from '@/lib/refresh'
import { messages } from '@/lib/i18n'
import Loading from '@/app/loading'
import { Logo, Switcher, usePrefs } from './preferences'
import { DialogFrame, ShopContext, IconAction, type Edit, type Payload } from './shared'
import { Button } from './ui/button'
import { Editor, SettingsPage } from './forms'
import { Inventory, inventoryTab } from './inventory'
import { Customers, Expenses } from './records'
import { History, Detail } from './history'
import { Pos } from './pos'
import { Dashboard } from './dashboard'
const icons = [
  LayoutDashboard,
  ShoppingCart,
  ReceiptText,
  Warehouse,
  Users,
  Wallet,
  ChartNoAxesCombined,
  Settings,
]
const actions: Record<string, [string, string]> = {
  products: ['addProduct', 'product'],
  categories: ['addCategory', 'category'],
  stockPurchases: ['purchase', 'purchase'],
  movements: ['purchase', 'purchase'],
  adjustments: ['adjust', 'adjust'],
  customers: ['addCustomer', 'customer'],
  expenses: ['expense', 'expense'],
}
export function Workspace({ email }: { email: string }) {
  const { t, lang, client, setLang } = usePrefs()
  const page = usePathname().split('/')[1] || 'dashboard'
  const params = useSearchParams()
  const tab = inventoryTab(params.get('tab'))
  const [db, setDb] = useState<Data>(),
    [images, setImages] = useState<Record<string, string>>({})
  const [error, setError] = useState(false),
    [busy, setBusy] = useState(false),
    saving = useRef(false)
  useEffect(() => {
    if (!db) return
    const color = db.settings.color
    const rgb = [1, 3, 5].map((n) => parseInt(color.slice(n, n + 2), 16))
    const contrast = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 155 ? '#101828' : 'white'
    document.documentElement.style.setProperty('--brand', color)
    document.documentElement.style.setProperty('--onBrand', contrast)
  }, [db])
  const [collapsed, collapse] = useState(false),
    [mobile, menu] = useState(false),
    [dialogs, set] = useState<Edit[]>([])
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeMenu = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!mobile) return
    const trigger = menuButton.current
    const desktop = window.matchMedia('(min-width: 961px)')
    const dismiss = () => menu(false)
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') dismiss()
    }
    closeMenu.current?.focus()
    desktop.addEventListener('change', dismiss)
    document.addEventListener('keydown', onKey)
    return () => {
      desktop.removeEventListener('change', dismiss)
      document.removeEventListener('keydown', onKey)
      trigger?.focus({ preventScroll: true })
    }
  }, [mobile])
  const signImages = useCallback(
    async (db: Data, paths: string[]) => {
      if (paths.length) {
        const { data: links } = await client.storage.from('shop-images').createSignedUrls(paths, 7200)
        const urls = Object.fromEntries(
          (links || []).filter((x) => x.path && x.signedUrl).map((x) => [x.path, x.signedUrl]),
        )
        setImages((previous) => ({ ...previous, ...urls }))
        if (urls[db.settings.logo]) {
          const logo = new Image()
          logo.crossOrigin = 'anonymous'
          logo.onload = () => {
            const canvas = document.createElement('canvas')
            canvas.width = 112
            canvas.height = 112
            const scale = 112 / Math.max(logo.width, logo.height)
            const w = logo.width * scale,
              h = logo.height * scale
            canvas.getContext('2d')?.drawImage(logo, (112 - w) / 2, (112 - h) / 2, w, h)
            try {
              localStorage.setItem('loginLogo', canvas.toDataURL('image/webp'))
            } catch {
              /* Private browsing may disable storage. */
            }
          }
          logo.src = urls[db.settings.logo]
        }
      }
      if (!db.settings.logo) {
        try {
          localStorage.removeItem('loginLogo')
        } catch {
          /* The login mark is optional. */
        }
      }
    },
    [client],
  )
  const generation = useRef(0)
  const reload = useCallback(async () => {
    const request = ++generation.current
    const { data, error } = await client.rpc('shop_data')
    if (request !== generation.current) return
    if (error || !data) {
      setError(true)
      return
    }
    const db = data as Data
    setError(false)
    setDb(db)
    if (!document.cookie.split('; ').some((x) => x.startsWith('language='))) setLang(db.settings.language)
    const paths = Array.from(
      new Set(
        [db.settings.logo, ...db.products.map((p) => p.image), ...db.sales.map((s) => s.shop.logo)].filter(
          Boolean,
        ),
      ),
    )
    await signImages(db, paths)
  }, [client, setLang, signImages])
  useEffect(() => {
    const run = () => void reload().catch(() => setError(true))
    const initial = setTimeout(run, 0),
      timer = setInterval(run, 3600000)
    const { data } = client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') location.replace('/login')
    })
    return () => {
      clearTimeout(initial)
      clearInterval(timer)
      data.subscription.unsubscribe()
    }
  }, [client, reload])
  function go(p: string) {
    window.history.pushState(null, '', p === 'dashboard' ? '/' : '/' + p)
    menu(false)
    window.scrollTo(0, 0)
  }
  function open(edit: Edit) {
    set((d) => [...d, edit])
  }
  function close() {
    if (!saving.current) set((d) => d.slice(0, -1))
  }
  async function save(kind: string, data: Payload) {
    if (saving.current) return ''
    saving.current = true
    setBusy(true)
    try {
      const rpc =
        kind === 'sale'
          ? 'complete_sale'
          : ['return', 'payment', 'cancel'].includes(kind)
            ? 'correct_sale'
            : 'save_record'
      const result = await client.rpc(rpc, rpc === 'complete_sale' ? { data } : { kind, data })
      if (result.error) {
        const { code, message } = result.error
        toast.error(
          t(
            kind === 'settings' && /where clause/i.test(message)
              ? 'settingsUpgrade'
              : Object.hasOwn(messages.en, message)
                ? message
                : code === '23505'
                  ? 'duplicate'
                  : code.startsWith('22') || code.startsWith('23')
                    ? 'invalid'
                    : 'failure',
          ),
        )
        return ''
      }
      async function sync() {
        if (!db || rpc !== 'save_record') return reload()
        const request = ++generation.current
        const next = await refreshRecord(client, db, kind, String(result.data)).catch(() => null)
        if (request !== generation.current) return
        if (!next) return reload()
        setDb(next)
        const path =
          kind === 'settings'
            ? next.settings.logo
            : kind === 'product'
              ? next.products.find((p) => p.id === result.data)?.image
              : undefined
        if (kind === 'settings' || (path && !images[path])) await signImages(next, path ? [path] : [])
      }
      await sync().catch(() => {
        setError(true)
        toast.warning(t('updated'))
      })
      toast.success(t(kind === 'sale' ? 'posted' : kind === 'settings' ? 'shopSaved' : 'saved'))
      return String(result.data)
    } catch {
      toast.error(t('failure'))
      return ''
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  async function logout() {
    const { error } = await client.auth.signOut({ scope: 'local' })
    if (error) toast.error(t('failure'))
    else location.replace('/login')
  }
  const { sales, sale_items, payments, sale_returns, sale_return_items } = db || {}
  const entries = useMemo(
    () =>
      sales && sale_items && payments && sale_returns && sale_return_items
        ? ledger({ sales, sale_items, payments, sale_returns, sale_return_items })
        : [],
    [sales, sale_items, payments, sale_returns, sale_return_items],
  )
  if (!db)
    return error ? (
      <main>
        <p>{t('setup')}</p>
        <Button onClick={reload}>{t('retry')}</Button>
        <Button variant="ghost" onClick={logout}>
          {t('logout')}
        </Button>
      </main>
    ) : (
      <Loading />
    )
  const settings = db.settings
  const action = actions[page === 'inventory' ? tab : page]
  return (
    <ShopContext.Provider
      value={{ db, entries, money: (n) => money(n, settings.currency), images, go, open, save, busy, reload }}
    >
      <div className={'shell ' + (collapsed ? 'collapsed ' : '') + (mobile ? 'mobileOpen' : '')}>
        {mobile && (
          <button tabIndex={-1} className="scrim" aria-label={t('close')} onClick={() => menu(false)} />
        )}
        <aside id="navigation">
          <div className="logoRow">
            <Logo src={images[settings.logo]} />
            <strong dir="auto">{label(settings, lang)}</strong>
            <button
              ref={closeMenu}
              className="mobileOnly"
              aria-label={t('close')}
              onClick={() => menu(false)}
            >
              <X />
            </button>
          </div>
          <nav>
            {pages.map((p, i) => {
              const Icon = icons[i]
              return (
                <div key={p}>
                  {[0, 3, 5].includes(i) && (
                    <small>{t(i === 0 ? 'overview' : i === 3 ? 'manage' : 'business')}</small>
                  )}
                  <a
                    className={p === 'pos' ? 'newSale' : ''}
                    aria-current={page === p ? 'page' : undefined}
                    href={p === 'dashboard' ? '/' : '/' + p}
                    title={t(p)}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey) {
                        e.preventDefault()
                        go(p)
                      }
                    }}
                  >
                    <Icon />
                    <span>{t(p)}</span>
                    {i === 1 && <Plus size={16} />}
                  </a>
                </div>
              )
            })}
          </nav>
          <div className="user">
            <div className="avatar">{email[0]?.toUpperCase()}</div>
            <div>
              <strong>{t('owner')}</strong>
              <small dir="ltr">{email}</small>
            </div>
            <button title={t('logout')} aria-label={t('logout')} onClick={logout}>
              <LogOut className="mirror" />
            </button>
          </div>
        </aside>
        <div className="body" inert={mobile}>
          <header className="top between">
            <div className="row">
              <div className="desktopOnly">
                <IconAction name="menu" click={() => collapse(!collapsed)}>
                  <PanelLeft className="mirror" />
                </IconAction>
              </div>
              <div className="mobileOnly">
                <Button
                  ref={menuButton}
                  size="icon"
                  variant="ghost"
                  aria-label={t('menu')}
                  aria-expanded={mobile}
                  aria-controls="navigation"
                  onClick={() => menu(true)}
                >
                  <Menu />
                </Button>
              </div>
              <h1>{t(page)}</h1>
            </div>
            <div className="row">
              <div className="desktopOnly">
                <IconAction name="refresh" click={reload}>
                  <RefreshCw />
                </IconAction>
              </div>
              <Switcher />
              {action ? (
                <Button
                  className="action"
                  aria-label={t(action[0])}
                  onClick={() => open({ kind: action[1] })}
                >
                  <Plus />
                  <span>{t(action[0])}</span>
                </Button>
              ) : (
                ['dashboard', 'sales'].includes(page) && (
                  <Button aria-label={t('pos')} className="action" onClick={() => go('pos')}>
                    <Plus />
                    <span>{t('pos')}</span>
                  </Button>
                )
              )}
            </div>
          </header>
          <main>
            {error && (
              <p className="negative">
                {t('setup')} <button onClick={reload}>{t('retry')}</button>
              </p>
            )}
            {['dashboard', 'reports'].includes(page) && <Dashboard key={page} reports={page === 'reports'} />}
            <Pos active={page === 'pos'} />
            {page === 'inventory' && <Inventory tab={tab} stock={params.get('stock') || ''} />}
            {page === 'customers' && <Customers />}
            {page === 'expenses' && <Expenses />}
            {page === 'settings' && <SettingsPage />}
            {page === 'sales' && <History />}
          </main>
        </div>
        {dialogs.length > 0 && (
          <DialogFrame close={close}>
            {dialogs.map((d, i) =>
              ['entry', 'profile', 'receipt', 'statement', 'info'].includes(d.kind) ? (
                <Detail edit={d} key={i} close={close} />
              ) : (
                <Editor edit={d} key={i} close={close} />
              ),
            )}
          </DialogFrame>
        )}
      </div>
    </ShopContext.Provider>
  )
}

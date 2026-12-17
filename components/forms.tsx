'use client'
import { Fragment, useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { toast } from 'sonner'
import { Plus, ImagePlus } from 'lucide-react'
import { methods, today, units, expenseTypes, margin, line, round, label, whole, dec } from '@/lib/model'
import { optimize } from '@/lib/images'
import { usePrefs } from './preferences'
import {
  Modal,
  Facts,
  Options,
  Amount,
  useShop,
  type Edit,
  type Option,
  type Payload,
  Confirm,
} from './shared'
import { Button } from './ui/button'
type Props = { edit: Edit; close: () => void }
export function Editor({ edit, close }: Props) {
  const { t } = usePrefs(),
    { save } = useShop()
  const { kind, record } = edit
  if (kind === 'toggle')
    return (
      <Confirm
        close={close}
        message={t(record!.active ? 'archive' : 'restore') + ' · ' + (record!.name || record!.name_ar) + '?'}
        onConfirm={async () => {
          if (await save(String(record!.entity), { ...record, active: !record!.active })) close()
        }}
      />
    )
  const titles: Record<string, string> = {
    product: 'addProduct',
    customer: 'addCustomer',
    category: 'addCategory',
  }
  return (
    <Modal title={t(record?.id ? 'edit' : titles[kind] || kind)} close={close} wide={kind === 'product'}>
      {kind === 'payment' && record?.customer_id ? (
        <CustomerPayment customerId={String(record.customer_id)} close={close} />
      ) : (
        <RecordForm edit={edit} close={close} />
      )}
    </Modal>
  )
}
function CustomerPayment({ customerId, close }: { customerId: string; close: () => void }) {
  const { entries, money } = useShop(),
    { t } = usePrefs()
  const [selected, select] = useState('')
  const unpaid = entries
    .filter((s) => s.customer_id === customerId && s.due > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  const invoice = unpaid.find((s) => s.id === selected) ?? unpaid[0]
  if (!invoice) return <p>{t('settled')}</p>
  return (
    <>
      {unpaid.length > 1 && (
        <label>
          {t('invoice')}
          <select dir="ltr" value={invoice.id} onChange={(e) => select(e.target.value)}>
            {unpaid.map((s) => (
              <option key={s.id} value={s.id}>
                {s.invoice} · {s.date} · {money(s.due)}
              </option>
            ))}
          </select>
        </label>
      )}
      <RecordForm
        key={invoice.id}
        edit={{ kind: 'payment', record: { sale_id: invoice.id } }}
        close={close}
      />
    </>
  )
}
export function SettingsPage() {
  const { t } = usePrefs(),
    { db } = useShop()
  return (
    <div className="stack settings">
      <section>
        <h2>{t('business')}</h2>
        <RecordForm edit={{ kind: 'settings', record: db.settings }} close={() => {}} />
      </section>
      <section>
        <h2>{t('account')}</h2>
        <RecordForm edit={{ kind: 'changePassword' }} close={() => {}} />
      </section>
    </div>
  )
}
const fields: Record<string, string[]> = {
  product: [
    'name',
    'name_ar',
    'sku',
    'category_id',
    'brand',
    'model',
    'cost',
    'price',
    'unit',
    'minimum',
    'qty',
    'warranty',
    'description',
    'specs',
    'image',
    'active',
  ],
  customer: ['name', 'phone', 'email', 'address', 'notes'],
  category: ['name'],
  purchase: ['product_id', 'qty', 'cost', 'new_price', 'supplier', 'date', 'reference', 'notes'],
  adjust: ['product_id', 'qty', 'notes'],
  damage: ['product_id', 'qty', 'notes'],
  expense: ['name', 'category', 'amount', 'date', 'notes'],
  settings: [
    'name',
    'name_ar',
    'phone',
    'email',
    'address',
    'color',
    'logo',
    'language',
    'minimum',
    'currency',
    'prefix',
    'paper',
    'receipt_language',
    'footer',
    'footer_ar',
  ],
  changePassword: ['newPassword'],
  payment: ['amount', 'method', 'date'],
  return: ['item_id', 'qty', 'resellable', 'notes', 'method', 'refund'],
  cancel: ['notes', 'method', 'refund', 'confirmed'],
}
function RecordForm({ edit, close }: Props) {
  const { kind, record = {}, done } = edit
  const { db, save, busy, open, entries, money, images } = useShop(),
    { t, lang, client, setLang } = usePrefs()
  const [file, setFile] = useState<File>(),
    [token] = useState(() => crypto.randomUUID())
  const [preview, showPreview] = useState('')
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )
  const [processing, processFile] = useState(false)
  const sale = entries.find((s) => s.id === record.sale_id)
  const available = sale?.lines.filter((i) => i.left) || []
  const defaults = {
    date: today(),
    unit: 'piece',
    minimum: db.settings.minimum,
    method: 'cash',
    active: true,
    qty: kind === 'product' ? 0 : kind === 'adjust' ? '' : 1,
    amount: sale?.due ?? '',
    item_id: available[0]?.id || '',
    cost: db.products.find((p) => p.id === record.product_id)?.cost ?? '',
    ...record,
  }
  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Record<string, string>>({
    defaultValues: Object.fromEntries(Object.entries(defaults).map(([k, v]) => [k, String(v ?? '')])),
  })
  const v = useWatch({ control })
  const selected = db.products.find((p) => p.id === v.product_id)
  const item = available.find((i) => i.id === v.item_id)
  const qty = Number(v.qty || 0),
    price = Number(v.price || 0),
    cost = Number(v.cost || 0)
  const credit =
    kind === 'return' && item
      ? round(
          dec(item.revenue)
            .times(dec(item.qty).minus(item.left).plus(qty))
            .div(item.qty)
            .toDecimalPlaces(2)
            .minus(item.rev.reduce((a, r) => a.plus(r.revenue), dec(0))),
        )
      : sale?.amount || 0
  const refund = round(Math.max(0, credit - (sale?.due || 0)))
  const both = ['settings', 'product'].includes(kind)
  const reason = ['adjust', 'damage', 'return', 'cancel'].includes(kind)
  const opts: Record<string, Option[]> = {
    active: [
      { id: 'true', name: t('active') },
      { id: 'false', name: t('archived') },
    ],
    category_id: db.categories.filter((c) => c.active || c.id === record.category_id),
    unit: units,
    product_id: db.products
      .filter((p) => p.active || p.id === record.product_id)
      .map((p) => ({ id: p.id, name: label(p, lang) + ' · ' + p.sku })),
    category: expenseTypes,
    method: methods,
    language: ['en', 'ar'],
    receipt_language: ['en', 'ar'],
    paper: ['A4', '80mm'],
    item_id: available.map((i) => ({ id: i.id, name: label(i, lang) + ' × ' + i.left })),
  }
  const names: Record<string, string> = {
    product_id: 'product',
    item_id: 'product',
    category_id: 'category',
    name: both ? 'nameEn' : 'name',
    phone: kind === 'settings' ? 'phones' : 'phone',
    notes: reason ? 'reason' : 'notes',
    qty: kind === 'adjust' ? 'signedQty' : kind === 'product' ? 'initial' : 'qty',
    refund: 'refundConfirm',
    active: 'status',
  }
  const sections: Record<string, string> =
    kind === 'settings'
      ? { language: 'businessDefaults', currency: 'receiptSettings' }
      : kind === 'product'
        ? { cost: 'stockPrices', description: 'extraDetails' }
        : {}
  const help: Record<string, string> = {
    name: both ? 'nameHelp' : '',
    sku: 'skuHelp',
    minimum: kind === 'settings' ? 'defaultThresholdHelp' : 'thresholdHelp',
    unit: 'unitHelp',
    cost: kind === 'product' && record.id ? 'averageHelp' : 'costHelp',
    price: 'priceHelp',
    prefix: 'prefixHelp',
    currency: 'currencyHelp',
    receipt_language: 'separateLanguage',
    reference: 'refHelp',
    qty:
      kind === 'product'
        ? 'initialHelp'
        : kind === 'purchase'
          ? 'receiveHelp'
          : kind === 'adjust'
            ? 'adjustHelp'
            : '',
    logo: 'fileHelp',
    image: 'fileHelp',
  }
  async function submit(values: Record<string, string>) {
    if (processing || busy) return
    processFile(true)
    try {
      if (kind === 'changePassword') {
        const { error } = await client.auth.updateUser({ password: values.newPassword })
        if (error) toast.error(t('failure'))
        else {
          toast.success(t('saved'))
          reset()
        }
        return
      }
      const data: Payload = { ...record }
      for (const k of fields[kind]) data[k] = values[k] ?? ''
      if (record.id && kind === 'product') delete data.qty
      if (kind === 'product' && !record.id) data.id = null
      if (kind === 'settings') delete data.id
      if (['payment', 'return', 'cancel'].includes(kind)) data.id = token
      if (kind === 'return' || kind === 'cancel') data.refund = refund > 0 && Boolean(values.refund)
      if (file) {
        const blob = await optimize(file),
          path = crypto.randomUUID() + '.webp'
        const { error } = await client.storage
          .from('shop-images')
          .upload(path, blob, { contentType: 'image/webp' })
        if (error) throw Error('failure')
        data[kind === 'settings' ? 'logo' : 'image'] = path
      }
      const id = await save(kind, data)
      if (id) {
        if (kind === 'settings') {
          if (values.language !== record.language) setLang(values.language === 'ar' ? 'ar' : 'en')
          setValue('logo', String(data.logo))
          showPreview('')
          setFile(undefined)
        }
        done?.(id)
        close()
      }
    } catch (e) {
      toast.error(t(e instanceof Error && e.message === 'invalidImage' ? 'invalidImage' : 'failure'))
    } finally {
      processFile(false)
    }
  }
  return (
    <form noValidate aria-busy={processing} className="stack" onSubmit={handleSubmit(submit)}>
      {selected && (
        <Facts values={{ stock: selected.stock + ' ' + t(selected.unit), cost: money(selected.cost) }} />
      )}
      {sale && (
        <Facts
          values={{
            customer: sale.customer?.name || t('walkIn'),
            invoice: sale.invoice,
            balance: money(sale.due),
            ...(kind !== 'payment' ? { refund: money(refund) } : {}),
          }}
        />
      )}
      {sale && kind !== 'payment' && (
        <small>{t(!refund && kind === 'return' ? 'noRefund' : 'refundInfo')}</small>
      )}
      <div className="formGrid">
        {fields[kind].map((k) => {
          if (k === 'qty' && record.id && kind === 'product') return null
          if (sale && kind !== 'payment' && !refund && ['refund', 'method'].includes(k)) return null
          const title = t(names[k] || k)
          const numeric = ['cost', 'price', 'qty', 'new_price', 'minimum', 'warranty', 'amount'].includes(k)
          const type = numeric
            ? 'number'
            : k === 'newPassword'
              ? 'password'
              : ['date', 'email', 'color'].includes(k)
                ? k
                : 'text'
          const required =
            [
              'product_id',
              'item_id',
              'category_id',
              'unit',
              'category',
              'price',
              'cost',
              'qty',
              'minimum',
              'amount',
              'date',
              'prefix',
              'currency',
              'newPassword',
            ].includes(k) ||
            (k === 'phone' && kind === 'customer') ||
            (k === 'name' && !both) ||
            (k === 'notes' && reason)
          const step =
            k === 'warranty' || (k === 'qty' && whole(item?.unit || selected?.unit || v.unit || ''))
              ? 1
              : k === 'qty' || k === 'minimum'
                ? 0.001
                : k === 'cost'
                  ? 0.00000001
                  : 0.01
          const reg = register(k, {
            validate: (x, values) => {
              if (k === 'refund') return !refund || Boolean(x) || 'required'
              if (k === 'resellable') return true
              if (k === 'confirmed') return Boolean(x) || 'required'
              if (k === 'name' && both && !x?.trim() && !values.name_ar?.trim()) return 'required'
              if (!x?.trim()) return !required || 'required'
              if (numeric) {
                const n = Number(x)
                if (
                  !Number.isFinite(n) ||
                  (n < 0 && kind !== 'adjust') ||
                  !dec(x).mod(step).isZero() ||
                  (k === 'qty' &&
                    ((kind !== 'product' && !n) ||
                      (item && n > item.left) ||
                      (kind === 'damage' && selected && n > selected.stock)))
                )
                  return 'quantityError'
                if (k === 'amount' && (n <= 0 || (sale && n > sale.due))) return 'paymentError'
              }
              if (k === 'date' && (x > today() || (sale && x < sale.date))) return 'invalidDate'
              if (k === 'newPassword' && x.length < 8) return 'invalidPassword'
              if (
                (k === 'email' && !z.email().safeParse(x).success) ||
                (k === 'prefix' && !/^[a-zA-Z0-9_-]{1,16}$/.test(x)) ||
                (k === 'currency' && !/^[A-Z]{3}$/.test(x))
              )
                return 'invalid'
              return true
            },
            onChange: (e) => {
              if (k === 'currency') setValue(k, e.target.value.toUpperCase())
              if (k === 'product_id')
                setValue('cost', String(db.products.find((p) => p.id === e.target.value)?.cost ?? ''))
            },
          })
          const check = ['resellable', 'refund', 'confirmed'].includes(k)
          const upload = ['logo', 'image'].includes(k)
          return (
            <Fragment key={k}>
              {sections[k] && <h3 className="span groupTitle">{t(sections[k])}</h3>}
              <div className={check || fields[kind].length === 1 || k === 'notes' || upload ? 'span' : ''}>
                {check ? (
                  <label className="row">
                    <input type="checkbox" {...reg} defaultChecked={k === 'resellable'} />
                    {title}
                  </label>
                ) : (
                  <div
                    className="field"
                    role="group"
                    aria-describedby={help[k] ? token + k + 'hint' : undefined}
                  >
                    <label htmlFor={token + k}>
                      {title}
                      {required ? ' *' : ''}
                    </label>
                    <div className="nowrap">
                      {opts[k] ? (
                        <select
                          id={token + k}
                          {...reg}
                          // The new category option can arrive in the same render as its selection.
                          value={k === 'category_id' ? (v[k] ?? '') : undefined}
                        >
                          {['category_id', 'product_id'].includes(k) && <option value="">—</option>}
                          <Options options={opts[k]} />
                        </select>
                      ) : upload ? (
                        <div className="imageField">
                          {(preview || images[v[k] || '']) && (
                            <img alt="" src={preview || images[v[k] || '']} />
                          )}
                          <label className="imagePick">
                            <ImagePlus />
                            {t('pickImage')}
                            <input
                              id={token + k}
                              type="file"
                              className="sr-only"
                              accept="image/webp,image/jpeg,image/png"
                              onChange={(e) => {
                                const f = e.target.files?.[0]
                                if (!f) return
                                e.target.value = ''
                                if (
                                  f.size > 10 * 1024 * 1024 ||
                                  !['image/jpeg', 'image/png', 'image/webp'].includes(f.type)
                                )
                                  return toast.error(t('invalidImage'))
                                setFile(f)
                                showPreview(URL.createObjectURL(f))
                              }}
                            />
                          </label>
                          {file && <bdi>{file.name}</bdi>}
                          {(file || v[k]) && (
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() => {
                                if (!file) setValue(k, '')
                                setFile(undefined)
                                showPreview('')
                              }}
                            >
                              {t('remove')}
                            </Button>
                          )}
                        </div>
                      ) : ['notes', 'specs', 'description', 'footer', 'footer_ar'].includes(k) ? (
                        <textarea id={token + k} dir="auto" {...reg} />
                      ) : (
                        <input
                          id={token + k}
                          {...reg}
                          aria-describedby={help[k] ? token + k + 'hint' : undefined}
                          aria-invalid={!!errors[k]}
                          dir={
                            numeric || ['phone', 'email', 'sku', 'model', 'prefix', 'currency'].includes(k)
                              ? 'ltr'
                              : 'auto'
                          }
                          type={type}
                          step={numeric ? step : undefined}
                          max={k === 'date' ? today() : undefined}
                          placeholder={k === 'sku' ? t('auto') : undefined}
                          readOnly={k === 'cost' && kind === 'product' && !!record.id}
                        />
                      )}
                      {k === 'color' && <bdi className="colorValue">{v.color}</bdi>}
                      {k === 'category_id' && (
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={t('addCategory')}
                          title={t('addCategory')}
                          disabled={processing || busy}
                          type="button"
                          onClick={() =>
                            open({
                              kind: 'category',
                              done: (id) => setValue(k, id, { shouldValidate: true, shouldDirty: true }),
                            })
                          }
                        >
                          <Plus />
                        </Button>
                      )}
                    </div>
                  </div>
                )}
                {help[k] && (
                  <small className="fieldHelp" id={token + k + 'hint'}>
                    {t(help[k])}
                    {k === 'prefix' && (
                      <>
                        {' '}
                        <bdi dir="ltr">
                          {v.prefix || 'INV'}-{today().slice(0, 4)}-000001
                        </bdi>
                      </>
                    )}
                  </small>
                )}
                {errors[k] && (
                  <small role="alert" className="negative">
                    {t(String(errors[k]?.message))}
                  </small>
                )}
              </div>
            </Fragment>
          )
        })}
      </div>
      {kind === 'product' && (
        <Facts
          values={{
            profitUnit: <Amount profit n={round(price - cost)} />,
            margin: margin(price - cost, price) + '%',
          }}
        />
      )}
      {kind === 'purchase' && (
        <Facts
          values={{
            purchaseTotal: money(line(qty, cost)),
            ...(selected && qty > 0
              ? {
                  receivedStock: round(selected.stock + qty, 3) + ' ' + t(selected.unit),
                  averageCost: money((selected.stock * selected.cost + qty * cost) / (selected.stock + qty)),
                }
              : {}),
          }}
        />
      )}
      <div className={kind === 'settings' ? 'end saveBar' : 'end'}>
        <Button disabled={busy || processing} variant={kind === 'cancel' ? 'destructive' : 'default'}>
          {t(['changePassword', 'cancel'].includes(kind) ? kind : 'save')}
        </Button>
      </div>
    </form>
  )
}

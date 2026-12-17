'use client'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { Printer } from 'lucide-react'
import {
  type Sale,
  type Item,
  type Lang,
  type Customer,
  type Entry,
  round,
  line,
  label,
  time,
  money,
  sum,
  paymentStatus,
  today,
} from '@/lib/model'
import { direction, translate } from '@/lib/i18n'
import { Filter, Modal, useShop, type PrintSettings } from './shared'
import { usePrefs } from './preferences'
import { Button } from './ui/button'

type Props = {
  close: () => void
  complete?: () => void
  initial?: PrintSettings
  onSelection?: (choice: PrintSettings) => void
  document: { sale: Sale; items: Item[]; draft?: boolean } | { customer: Customer; rows: Entry[] }
}

function AmountRow({
  title,
  children,
  emphasis = '',
}: {
  title: ReactNode
  children: ReactNode
  emphasis?: string
}) {
  return (
    <div className={'amountRow ' + emphasis}>
      <span>{title}</span>
      <strong>{children}</strong>
    </div>
  )
}

export function Receipt({ close, document: doc, complete, initial, onSelection }: Props) {
  const { db, images, busy } = useShop()
  const { t } = usePrefs()
  const [lang, language] = useState<Lang>(initial?.language ?? db.settings.receipt_language)
  const [paper, size] = useState(initial?.paper ?? db.settings.paper)
  const print = async () => {
    await document.fonts.ready
    await Promise.allSettled(
      Array.from(document.querySelectorAll<HTMLImageElement>('.paper img')).map((i) => i.decode()),
    )
    window.print()
  }
  const r = translate(lang)
  const statement = 'rows' in doc
  const sale = statement ? null : doc.sale
  const shop = sale?.shop ?? db.settings
  const customer = statement ? doc.customer : doc.sale.customer
  const shopName = label(shop, lang)
  const cash = (n: number) => <bdi dir="ltr">{money(n, shop.currency)}</bdi>
  const invoices = new Map(statement ? doc.rows.map((s) => [s.id, s.invoice]) : [])
  const payments = statement ? db.payments.filter((p) => invoices.has(p.sale_id)) : []
  const thermal = paper === '80mm'
  const status = sale ? paymentStatus(sale.total, sale.paid) : ''
  const balance = sale ? round(sale.total - sale.paid) : statement ? sum(doc.rows, (s) => s.due) : 0
  const draft = !statement && doc.draft
  const change = sale ? round(sale.tendered - sale.paid) : 0
  return (
    <Modal wide title={t(statement ? 'statement' : 'preview')} close={close} showLanguage={false}>
      <div className="printControls">
        <label>
          {t('receipt_language')}
          <Filter
            all={false}
            name="receipt_language"
            options={['en', 'ar']}
            value={lang}
            change={(l) => {
              language(l as Lang)
              onSelection?.({ language: l as Lang, paper })
            }}
          />
        </label>
        <label>
          {t('paper')}
          <Filter
            all={false}
            name="paper"
            options={['A4', '80mm']}
            value={paper}
            change={(p) => {
              size(p)
              onSelection?.({ language: lang, paper: p })
            }}
          />
        </label>
        <Button disabled={busy} variant={complete ? 'outline' : 'default'} onClick={print}>
          <Printer />
          {t('printOrSave')}
        </Button>
        {complete && (
          <Button disabled={busy} onClick={complete}>
            {t('complete')}
          </Button>
        )}
      </div>
      <style>{thermal ? '@page { size: auto; margin: 0; }' : '@page { size: A4; margin: 14mm; }'}</style>
      <div className="preview">
        <article
          className={'paper ' + (thermal ? 'thermal' : 'sheet')}
          lang={lang}
          dir={direction(lang)}
          style={{ '--accent': shop.color } as CSSProperties}
        >
          <div className="receiptHead">
            <div className="issuer">
              {images[shop.logo] ? (
                <img src={images[shop.logo]} alt="" />
              ) : (
                !thermal && (
                  <div className="monogram" aria-hidden="true">
                    {Array.from(shopName.trim())[0]?.toUpperCase()}
                  </div>
                )
              )}
              <div>
                <h2>
                  <bdi>{shopName}</bdi>
                </h2>
                {shop.address && (
                  <div>
                    <bdi>{shop.address}</bdi>
                  </div>
                )}
                {shop.phone && (
                  <div>
                    <bdi dir="ltr">{shop.phone}</bdi>
                  </div>
                )}
                {shop.email && (
                  <div>
                    <bdi dir="ltr">{shop.email}</bdi>
                  </div>
                )}
              </div>
            </div>
            <div className="documentTitle">
              <h3>{r(statement ? 'statement' : 'invoice')}</h3>
              {sale?.invoice && (
                <strong>
                  <bdi dir="ltr">{sale.invoice}</bdi>
                </strong>
              )}
              {!statement && (
                <small className={draft ? 'draftLabel' : ''}>{r(draft ? 'draft' : 'original')}</small>
              )}
            </div>
          </div>
          <div className="bill">
            <div>
              <small>{r('customer')}</small>
              <strong>
                <bdi>{customer?.name || r('walkIn')}</bdi>
              </strong>
              {customer?.phone && (
                <div>
                  <bdi dir="ltr">{customer.phone}</bdi>
                </div>
              )}
            </div>
            <div>
              <small>{r('date')}</small>
              <strong>
                <bdi dir="ltr">{sale ? sale.date + ' · ' + time(sale.created_at) : today()}</bdi>
              </strong>
            </div>
          </div>
          {statement ? (
            <>
              <table>
                <thead>
                  <tr>
                    {['invoice', 'total', 'paid', 'balance'].map((k) => (
                      <th key={k}>{r(k)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {doc.rows.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <bdi dir="ltr">{s.invoice}</bdi>
                        <small>
                          <bdi dir="ltr">{s.date}</bdi> · {r(s.state)}
                        </small>
                      </td>
                      <td>{cash(s.amount)}</td>
                      <td>{cash(s.received)}</td>
                      <td>{cash(s.due)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {payments.length > 0 && (
                <div className="paymentList">
                  <h4>{r('payments')}</h4>
                  {payments.map((p) => (
                    <div key={p.id}>
                      <span>
                        <bdi dir="ltr">{p.date}</bdi> · <bdi dir="ltr">{invoices.get(p.sale_id)}</bdi> ·{' '}
                        {r(p.method)}
                      </span>
                      {cash(p.amount)}
                    </div>
                  ))}
                </div>
              )}
              <AmountRow title={r('balance')} emphasis="grand">
                {cash(balance)}
              </AmountRow>
            </>
          ) : (
            <>
              {thermal ? (
                <div className="ticketItems">
                  {doc.items.map((i) => (
                    <div className="ticketItem" key={i.id}>
                      <strong>
                        <bdi>{label(i, lang)}</bdi>
                      </strong>
                      {i.warranty > 0 && (
                        <small>
                          {r('warrantyLabel')} · {i.warranty} {r('months')}
                        </small>
                      )}
                      <AmountRow
                        title={
                          <>
                            {i.qty} {r(i.unit)} × {cash(i.price)}
                          </>
                        }
                      >
                        {cash(line(i.qty, i.price))}
                      </AmountRow>
                    </div>
                  ))}
                </div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      {['product', 'qty', 'unitPrice', 'total'].map((k) => (
                        <th key={k}>{r(k)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {doc.items.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <strong>
                            <bdi>{label(i, lang)}</bdi>
                          </strong>
                          {i.warranty > 0 && (
                            <small>
                              {r('warrantyLabel')} · {i.warranty} {r('months')}
                            </small>
                          )}
                        </td>
                        <td>
                          {i.qty} {r(i.unit)}
                        </td>
                        <td>{cash(i.price)}</td>
                        <td>
                          <strong>{cash(line(i.qty, i.price))}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div className="receiptSummary">
                <div className="settlement">
                  <small>{r('paymentStatus')}</small>
                  <strong className={'stamp ' + status}>{r(status)}</strong>
                  {doc.sale.paid > 0 && (
                    <div>
                      {r('method')} · {r(doc.sale.method)}
                    </div>
                  )}
                </div>
                <div className="receiptTotals">
                  <AmountRow title={r('subtotal')}>{cash(doc.sale.subtotal)}</AmountRow>
                  {doc.sale.discount > 0 && (
                    <AmountRow title={r('discount')}>{cash(-doc.sale.discount)}</AmountRow>
                  )}
                  <AmountRow title={r('total')} emphasis="grand">
                    {cash(doc.sale.total)}
                  </AmountRow>
                  <AmountRow title={r('paid')}>{cash(doc.sale.paid)}</AmountRow>
                  {change > 0 && <AmountRow title={r('change')}>{cash(change)}</AmountRow>}
                  <AmountRow title={r('balance')} emphasis={balance ? 'dueLine' : ''}>
                    {cash(balance)}
                  </AmountRow>
                </div>
              </div>
              {doc.sale.notes && (
                <div className="paperNote">
                  <small>{r('notes')}</small>
                  <bdi>{doc.sale.notes}</bdi>
                </div>
              )}
            </>
          )}
          <div className="receiptFoot">{(lang === 'ar' ? shop.footer_ar : shop.footer) || r('thanks')}</div>
        </article>
      </div>
    </Modal>
  )
}

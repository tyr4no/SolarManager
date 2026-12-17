import type { SupabaseClient } from '@supabase/supabase-js'
import type { Data, Product, Row } from './model'

type Purchase = Data['stock_purchases'][number]
type StockRow = Data['stock_movements'][number] & { stock_purchases: Purchase | null }
type ProductWithActivity = Product & { stock_movements: StockRow[] }

function upsert<T extends Row>(rows: T[], record: T): T[] {
  const index = rows.findIndex((r) => r.id === record.id)
  if (index < 0) return [record, ...rows]
  const next = rows.slice()
  next[index] = record
  return next
}

// Read the authoritative database row after a successful RPC, including server-calculated fields.
// The caller falls back to a full read on a missing row or an unusually large gap in activity.
export async function refreshRecord(
  client: SupabaseClient,
  db: Data,
  kind: string,
  id: string,
): Promise<Data> {
  if (kind === 'settings') {
    const { data, error } = await client.from('shop_settings').select('*').eq('id', true).single()
    if (error || !data) throw error || Error('settings')
    return { ...db, settings: data as Data['settings'] }
  }
  if (kind === 'customer' || kind === 'category' || kind === 'expense') {
    const key = kind === 'customer' ? 'customers' : kind === 'category' ? 'categories' : 'expenses'
    const { data, error } = await client.from(key).select('*').eq('id', id).single()
    if (error || !data) throw error || Error(key)
    return { ...db, [key]: upsert<Row>(db[key], data as Row) }
  }
  const latest = db.stock_movements.find((m) => m.product_id === id)
  let query = client
    .from('products')
    .select('*,stock_movements(*,stock_purchases(*))')
    .eq('id', id)
    .order('created_at', { referencedTable: 'stock_movements', ascending: false })
    .limit(51, { referencedTable: 'stock_movements' })
  if (latest) query = query.gte('stock_movements.created_at', latest.created_at)
  const { data, error } = await query.single()
  if (error || !data) throw error || Error('product')
  const { stock_movements: activity, ...product } = data as unknown as ProductWithActivity
  if (activity.length >= 51) throw Error('activity')
  const products = upsert(db.products, product)
  // Compare by ID because PostgREST and JSON timestamps may format the same instant differently.
  const unseen = new Set(activity.map((m) => m.id))
  for (const row of db.stock_movements) {
    unseen.delete(row.id)
    if (!unseen.size) return { ...db, products }
  }
  const purchases: Purchase[] = []
  const movements = activity
    .filter((m) => unseen.has(m.id))
    .map(({ stock_purchases: purchase, ...movement }) => {
      if (movement.kind === 'purchase' && !purchase) throw Error('purchase')
      if (purchase) purchases.push(purchase)
      return movement
    })
  if (!movements.length) return { ...db, products }
  return {
    ...db,
    products,
    stock_movements: [...movements, ...db.stock_movements],
    stock_purchases: [...purchases, ...db.stock_purchases],
  }
}

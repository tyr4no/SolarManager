// Browser tests only. This loopback server talks exclusively to disposable PGlite.
import { createServer } from 'node:http'
import { database, admin } from './db'
async function start() {
  const { rpc, db } = await database(true)
  const user = {
    id: admin,
    email: 'shop@example.invalid',
    role: 'authenticated',
    aud: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: new Date().toISOString(),
  }
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [
    encode({ alg: 'HS256', typ: 'JWT' }),
    encode({ sub: admin, exp, role: user.role }),
    encode({ test: true }),
  ].join('.')
  createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:3180')
    res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    res.setHeader('Content-Type', 'application/json')
    const send = (value: unknown) => res.end(JSON.stringify(value))
    if (req.method === 'OPTIONS') return send({})
    let body = ''
    for await (const chunk of req) body += chunk
    const url = req.url!.split('?')[0]
    if (url === '/ready') return send({})
    if (url === '/auth/v1/token')
      return send({
        access_token: token,
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: exp,
        refresh_token: 'local-refresh',
        user,
      })
    if (url === '/auth/v1/user') return send(user)
    if (url === '/auth/v1/logout') return send({})
    // Local PostgREST fixture for single-row reads after save_record.
    const tables = ['products', 'customers', 'categories', 'expenses', 'shop_settings']
    const table = url.slice('/rest/v1/'.length)
    if (req.method === 'GET' && url.startsWith('/rest/v1/') && tables.includes(table)) {
      const params = new URL(req.url!, 'http://127.0.0.1').searchParams
      const id = params.get('id')?.replace(/^eq\./, '')
      const since = params.get('stock_movements.created_at')?.replace(/^gte\./, '') || null
      const result =
        table === 'products'
          ? await db.query(
              `select p.*,coalesce((select jsonb_agg(activity) from (
          select m.*,to_jsonb(b) as stock_purchases from stock_movements m
          left join stock_purchases b on b.id=m.id
          where m.product_id=p.id and ($2::timestamptz is null or m.created_at>=$2)
          order by created_at desc limit 51) activity),'[]') as stock_movements
          from products p where p.id=$1`,
              [id, since],
            )
          : await db.query('select * from ' + table + ' where id=$1', [id])
      return send(result.rows[0] || null)
    }
    const name = url.split('/').pop()!
    if (!['is_admin', 'shop_data', 'complete_sale', 'correct_sale', 'save_record'].includes(name)) {
      res.statusCode = 404
      return send({})
    }
    try {
      const data = JSON.parse(body || '{}')
      return send(await rpc(name, data.kind ? { kind: data.kind, data: data.data } : data))
    } catch (e) {
      res.statusCode = 400
      return send({ code: 'P0001', message: (e as Error).message })
    }
  }).listen(54329, '127.0.0.1')
}
void start()

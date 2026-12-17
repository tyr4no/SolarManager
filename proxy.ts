import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { configuration } from './lib/server'
export async function proxy(request: NextRequest) {
  const { url, key } = configuration()
  let res = NextResponse.next({ request })
  if (url && key && request.cookies.getAll().some((c) => c.name.startsWith('sb-'))) {
    const client = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values) {
          values.forEach(({ name, value }) => request.cookies.set(name, value))
          res = NextResponse.next({ request })
          values.forEach(({ name, value, options }) => res.cookies.set(name, value, options))
        },
      },
    })
    await client.auth.getUser()
  }
  res.headers.set('Cache-Control', 'private, no-store')
  return res
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'] }

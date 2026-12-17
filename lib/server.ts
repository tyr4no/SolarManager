import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
export function configuration() {
  const env = process.env
  return {
    url: env.SHOP_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '',
    key: env.SHOP_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '',
  }
}
export async function serverClient() {
  const store = await cookies(),
    { url, key } = configuration()
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(values) {
        try {
          values.forEach(({ name, value, options }) => store.set(name, value, options))
        } catch {
          /* Server component refresh handled by proxy. */
        }
      },
    },
  })
}

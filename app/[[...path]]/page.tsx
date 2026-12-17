import { notFound, redirect } from 'next/navigation'
import { configuration, serverClient } from '@/lib/server'
import { pages } from '@/lib/model'
import { Login } from '@/components/login'
import { Workspace } from '@/components/workspace'
export default async function Page({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params
  const page = path?.[0] || 'dashboard'
  if (path?.length === 1 && (page === 'products' || page === 'categories'))
    redirect(page === 'products' ? '/inventory' : '/inventory?tab=categories')
  if ((path?.length || 0) > 1 || (!pages.includes(page) && page !== 'login')) notFound()
  const { url, key } = configuration()
  if (!url || !key) return <Login error="setup" />
  const db = await serverClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) {
    if (page !== 'login') redirect('/login')
    return <Login />
  }
  const { data: allowed, error } = await db.rpc('is_admin')
  if (!allowed) return <Login error={error ? 'setup' : 'unauthorized'} signed />
  if (page === 'login') redirect('/')
  return <Workspace email={user.email || ''} />
}

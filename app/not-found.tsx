'use client'
import Link from 'next/link'
import { usePrefs } from '@/components/preferences'
export default function Missing() {
  const { t } = usePrefs()
  return (
    <main>
      <h1>{t('notFound')}</h1>
      <Link href="/">{t('dashboard')}</Link>
    </main>
  )
}

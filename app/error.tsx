'use client'
import { usePrefs } from '@/components/preferences'
export default function ErrorPage({ reset }: { reset: () => void }) {
  const { t } = usePrefs()
  return (
    <main>
      <h1>{t('setup')}</h1>
      <button onClick={reset}>{t('retry')}</button>
    </main>
  )
}

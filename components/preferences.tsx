'use client'
import { createContext, useContext, useState, useCallback } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createBrowserClient } from '@supabase/ssr'
import { Toaster } from 'sonner'
import { direction, translate } from '@/lib/i18n'
import type { Lang } from '@/lib/model'
import { Globe2, SunMedium } from 'lucide-react'
type Prefs = {
  lang: Lang
  setLang: (l: Lang) => void
  t: ReturnType<typeof translate>
  client: SupabaseClient
}
const Context = createContext<Prefs>(null!)
export const usePrefs = () => useContext(Context)
export function Preferences({
  initial,
  config,
  children,
}: {
  initial: Lang
  config: { url: string; key: string }
  children: React.ReactNode
}) {
  const [lang, select] = useState(initial)
  const [client] = useState(() =>
    createBrowserClient(config.url || 'http://localhost', config.key || 'missing'),
  )
  const setLang = useCallback((l: Lang) => {
    document.documentElement.dir = direction(l)
    document.documentElement.lang = l
    document.cookie = 'language=' + l + '; Path=/; Max-Age=31536000; SameSite=Lax'
    select(l)
  }, [])
  return (
    <Context.Provider value={{ lang, setLang, t: translate(lang), client }}>
      {children}
      <Toaster dir={direction(lang)} richColors position="top-center" />
    </Context.Provider>
  )
}
export function Switcher() {
  const { lang, setLang, t } = usePrefs()
  return (
    <div className="switch" dir="ltr">
      <Globe2 size={16} />
      {(['en', 'ar'] as const).map((l) => (
        <button type="button" key={l} lang={l} aria-pressed={lang === l} onClick={() => setLang(l)}>
          {t(l)}
        </button>
      ))}
    </div>
  )
}
export function Logo({ src }: { src?: string }) {
  return src ? (
    <img
      className="logo"
      src={src}
      alt=""
      onError={(e) => {
        e.currentTarget.hidden = true
      }}
    />
  ) : (
    <span className="mark">
      <SunMedium size={27} strokeWidth={2.3} />
    </span>
  )
}

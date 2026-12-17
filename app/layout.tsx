import '@fontsource-variable/inter'
import '@fontsource-variable/cairo'
import './globals.css'
import { cookies } from 'next/headers'
import { direction } from '@/lib/i18n'
import { Preferences } from '@/components/preferences'
import { configuration } from '@/lib/server'
import en from '@/messages/en.json'
export const metadata = { title: en.app, robots: { index: false, follow: false } }
export default async function Layout({ children }: { children: React.ReactNode }) {
  const lang = (await cookies()).get('language')?.value === 'ar' ? 'ar' : 'en'
  return (
    <html lang={lang} dir={direction(lang)}>
      <body>
        <Preferences initial={lang} config={configuration()}>
          {children}
        </Preferences>
      </body>
    </html>
  )
}

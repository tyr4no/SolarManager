import en from '@/messages/en.json'
import ar from '@/messages/ar.json'
import type { Lang } from './model'
export const messages: { en: typeof en; ar: typeof en } = { en, ar }
export const translate =
  (lang: Lang) =>
  (key: string): string =>
    Object.hasOwn(messages[lang], key) ? messages[lang][key as keyof typeof en] : key
export const direction = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr')

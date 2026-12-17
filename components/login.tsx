'use client'
import { useState, useEffect } from 'react'
import { Eye, EyeOff, ArrowRight, LockKeyhole, Mail } from 'lucide-react'
import { z } from 'zod'
import { Logo, Switcher, usePrefs } from './preferences'
import { Button } from './ui/button'
export function Login({ error = '', signed = false }: { error?: string; signed?: boolean }) {
  const { client, t } = usePrefs()
  const [src, setSrc] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        setSrc(localStorage.getItem('loginLogo') || '')
      } catch {
        /* Use default mark. */
      }
    }, 0)
    return () => clearTimeout(timer)
  }, [])
  const [visible, show] = useState(false),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(error)
  return (
    <div className="login">
      <div className="loginNav">
        <Switcher />
      </div>
      <div className="loginCard">
        <div className="logoRow">
          <Logo src={src} />
          {t('app')}
        </div>
        <h1>{t('welcome')}</h1>
        <p>{t('intro')}</p>
        {msg && (
          <p role="alert" className="negative">
            {t(msg)}
          </p>
        )}
        {signed ? (
          <Button
            onClick={async () => {
              await client.auth.signOut({ scope: 'local' })
              location.replace('/login')
            }}
          >
            {t('logout')}
          </Button>
        ) : (
          <form
            noValidate
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const values = Object.fromEntries(new FormData(e.currentTarget))
              const result = z.object({ email: z.email(), password: z.string().min(1) }).safeParse(values)
              if (!result.success) return setMsg('credentials')
              setBusy(true)
              try {
                const { error } = await client.auth.signInWithPassword(result.data)
                if (error) setMsg('credentials')
                else location.replace('/')
              } catch {
                setMsg('setup')
              } finally {
                setBusy(false)
              }
            }}
          >
            <label>
              {t('email')}
              <span className="inputIcon">
                <Mail />
                <input type="email" dir="ltr" name="email" autoComplete="username" />
              </span>
            </label>
            <label>
              {t('password')}
              <span className="inputIcon">
                <LockKeyhole />
                <input
                  dir="ltr"
                  type={visible ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  aria-label={t(visible ? 'hide' : 'show')}
                  onClick={() => show(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </button>
              </span>
            </label>
            <Button disabled={busy || error === 'setup'}>
              {t('login')}
              <ArrowRight className="mirror" />
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}

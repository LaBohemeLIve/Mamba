import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { supabase } from './lib/supabase'
import { userAction } from './lib/users'
import { AppFooter } from './AppFooter'

type AccessState = 'checking' | 'active' | 'blocked' | 'password_change' | 'reauthenticate' | 'unavailable' | 'error'

export function AccountGate({ session, children, name }: { session: Session; children: ReactNode; name: string }) {
  const [state, setState] = useState<AccessState>('checking')
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    let requestId = 0
    async function check() {
      const currentRequest = ++requestId
      const { data, error: failure } = await supabase.rpc('account_access_state')
      if (!active || currentRequest !== requestId) return
      if (failure) {
        setError(`No se pudo verificar el acceso: ${failure.message}`)
        setState('error')
      } else if (data === 'active' || data === 'blocked' || data === 'password_change' || data === 'reauthenticate' || data === 'unavailable') {
        setError('')
        setState(data)
      } else {
        setError('El servidor devolvió un estado de cuenta inválido.')
        setState('error')
      }
    }
    void check()
    const timer = window.setInterval(() => void check(), 30000)
    return () => { active = false; window.clearInterval(timer) }
  }, [session.user.id, session.access_token, reload])

  const retry = useCallback(() => setReload((value) => value + 1), [])
  async function signOut() {
    const { error: failure } = await supabase.auth.signOut()
    if (failure) setError(`No se pudo cerrar la sesión: ${failure.message}`)
  }

  if (state === 'active') return children
  if (state === 'password_change') return <InitialPassword onChanged={() => { setState('reauthenticate'); void signOut() }} onSignOut={() => void signOut()} error={error} />

  return <main {...stylex.props(styles.loginPage)}>
    <section {...stylex.props(styles.loginSection)}>
      <h1 {...stylex.props(styles.loginTitle)}>{state === 'checking' ? 'Verificando acceso…' : `Acceso a ${name}`}</h1>
      {state === 'blocked' && <p>Tu cuenta está bloqueada. Contacta a un administrador.</p>}
      {state === 'reauthenticate' && <p>Debes cerrar esta sesión e iniciar sesión nuevamente.</p>}
      {state === 'unavailable' && <p>Tu cuenta no está disponible. Contacta a un administrador.</p>}
      {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
      {state === 'error' && <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={retry}>Reintentar</button>}
      {state !== 'checking' && <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => void signOut()}>Cerrar sesión</button>}
    </section>
    <AppFooter />
  </main>
}

function InitialPassword({ onChanged, onSignOut, error: accessError }: {
  onChanged: () => void; onSignOut: () => void; error: string
}) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password !== confirmation) { setError('Las contraseñas no coinciden.'); return }
    setBusy(true)
    setError('')
    try {
      await userAction({ action: 'change_password', password })
      setPassword('')
      setConfirmation('')
      onChanged()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo cambiar la contraseña.')
    } finally {
      setBusy(false)
    }
  }

  return <main {...stylex.props(styles.loginPage)}>
    <section {...stylex.props(styles.loginSection)}>
      <h1 {...stylex.props(styles.loginTitle)}>Cambia tu contraseña</h1>
      <form {...stylex.props(styles.loginBox, styles.loginCard)} onSubmit={submit}>
        <p>Elige una contraseña distinta de la inicial para acceder.</p>
        <label {...stylex.props(styles.loginLabel)}>Nueva contraseña
          <input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <label {...stylex.props(styles.loginLabel)}>Confirmar contraseña
          <input type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
        </label>
        {(error || accessError) && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error || accessError}</div>}
        <button {...stylex.props(styles.button, styles.primary, styles.loginButton)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Cambiar contraseña'}</button>
        <button {...stylex.props(styles.button, styles.secondary, styles.loginButton)} type="button" disabled={busy} onClick={onSignOut}>Cerrar sesión</button>
      </form>
    </section>
    <AppFooter />
  </main>
}

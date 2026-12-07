import { useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { supabase } from './lib/supabase'
import { lookupPhone, registerArtist, type SignupLookup } from './lib/artistSignup'

export function ArtistSignup({ onBack, onFeedback }: { onBack: () => void; onFeedback: (message: string) => void }) {
  const [phone, setPhone] = useState('')
  const [lookup, setLookup] = useState<SignupLookup | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError('')
    try { setLookup(await lookupPhone(phone.trim())) } catch (failure) { setError(failure instanceof Error ? failure.message : 'No se pudo consultar el teléfono.') }
    setBusy(false)
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const password = String(form.get('password') ?? '')
    if (password !== String(form.get('confirm') ?? '')) { setError('Las contraseñas no coinciden.'); return }
    const email = text('email')
    setBusy(true); setError('')
    try {
      await registerArtist({
        phone: phone.trim(), email, password,
        ...(lookup?.status === 'contact' ? { project_name: text('project_name'), contact_name: text('contact_name'), type_id: Number(text('type_id')), genre_id: Number(text('genre_id')) } : {}),
      })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo crear la cuenta.')
      setBusy(false)
      return
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
    if (signInError) { onFeedback('Tu cuenta fue creada. Inicia sesión con tu correo y contraseña.'); onBack() }
  }

  const reset = () => { setLookup(null); setError('') }
  const message = lookup?.status === 'taken' ? 'Este teléfono ya tiene una cuenta. Inicia sesión con tu correo y contraseña.'
    : lookup?.status === 'none' ? 'No encontramos este teléfono. Contacta a un administrador para que te dé acceso.'
      : lookup?.status === 'invalid' ? 'Ingresa un número de teléfono válido, con código de área.' : ''

  return <>
    <h1 {...stylex.props(styles.loginTitle)}>Primer acceso</h1>
    {(!lookup || message) && <form {...stylex.props(styles.loginBox, styles.loginCard)} onSubmit={(event) => void search(event)}>
      <label {...stylex.props(styles.loginLabel)}>Número de teléfono
        <input name="phone" type="tel" autoComplete="tel" inputMode="tel" required maxLength={50} placeholder="11 5555 1234" value={phone} onChange={(event) => { setPhone(event.target.value); setLookup(null) }} />
      </label>
      {message && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{message}</div>}
      {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
      <button {...stylex.props(styles.button, styles.primary, styles.loginButton)} type="submit" disabled={busy}>{busy ? 'Buscando…' : 'Continuar'}</button>
    </form>}
    {lookup && (lookup.status === 'artist' || lookup.status === 'contact') && <form {...stylex.props(styles.loginBox, styles.loginCard)} onSubmit={(event) => void register(event)}>
      {lookup.status === 'artist'
        ? <div role="status">Encontramos este artista: <strong>{lookup.project_name}</strong>{lookup.contact_name && <>, contacto <strong>{lookup.contact_name}</strong></>}. Si es correcto, completa tu correo y crea una contraseña.</div>
        : <div role="status">Encontramos tu contacto pero todavía no tienes un artista. Completa los datos para crearlo.</div>}
      {lookup.status === 'contact' && <>
        <label {...stylex.props(styles.loginLabel)}>Nombre del artista o banda
          <input name="project_name" required maxLength={120} /></label>
        <label {...stylex.props(styles.loginLabel)}>Tu nombre
          <input name="contact_name" required maxLength={120} defaultValue={lookup.contact_name ?? ''} /></label>
        <label {...stylex.props(styles.loginLabel)}>Tipo
          <select name="type_id" required defaultValue=""><option value="" disabled>Selecciona</option>{lookup.types.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label {...stylex.props(styles.loginLabel)}>Género
          <select name="genre_id" required defaultValue=""><option value="" disabled>Selecciona</option>{lookup.genres.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      </>}
      <label {...stylex.props(styles.loginLabel)}>Correo electrónico
        <input name="email" type="email" autoComplete="username" autoCapitalize="none" required maxLength={254} /></label>
      <label {...stylex.props(styles.loginLabel)}>Contraseña (mínimo 8 caracteres)
        <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
      <label {...stylex.props(styles.loginLabel)}>Repite la contraseña
        <input name="confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
      {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
      <button {...stylex.props(styles.button, styles.primary, styles.loginButton)} type="submit" disabled={busy}>{busy ? 'Creando cuenta…' : 'Crear cuenta'}</button>
      <button {...stylex.props(styles.button, styles.secondary, styles.loginButton)} type="button" disabled={busy} onClick={reset}>No soy yo / cambiar teléfono</button>
    </form>}
    <div {...stylex.props(styles.loginBox, styles.loginNote)}>
      ¿Ya tienes cuenta? <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={onBack}>Volver a iniciar sesión</button>
    </div>
  </>
}

import { useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { supabase } from './lib/supabase'
import { lookupPhone, phoneLoginEmail, registerArtist, type SignupLookup } from './lib/artistSignup'

export function ArtistSignup({ onBack, onFeedback }: { onBack: () => void; onFeedback: (message: string) => void }) {
  const [phone, setPhone] = useState('')
  const [lookup, setLookup] = useState<SignupLookup | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError('')
    try { setLookup(await lookupPhone(phone.trim())) } catch (failure) { setError(failure instanceof Error ? failure.message : 'No pudimos buscar tu número. Inténtalo de nuevo.') }
    setBusy(false)
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const password = String(form.get('password') ?? '')
    setBusy(true); setError('')
    try {
      await registerArtist({
        phone: phone.trim(), password,
        ...(lookup?.status === 'contact' ? { project_name: text('project_name'), contact_name: text('contact_name'), type_id: Number(text('type_id')), genre_id: Number(text('genre_id')) } : {}),
      })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No pudimos crear tu cuenta. Inténtalo de nuevo.')
      setBusy(false)
      return
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: phoneLoginEmail(phone) ?? '', password })
    if (signInError) { onFeedback('Tu cuenta está lista. Entra con tu celular y tu contraseña.'); onBack() }
  }

  const reset = () => { setLookup(null); setError('') }
  const message = lookup?.status === 'taken' ? 'Este número ya tiene una cuenta. Toca «Ya tengo cuenta» para entrar.'
    : lookup?.status === 'none' ? 'No encontramos este número. Escríbenos y te ayudamos a entrar.'
      : lookup?.status === 'invalid' ? 'El número no parece correcto. Escríbelo con el código de área, por ejemplo 11 5555 1234.' : ''
  const ask = !lookup || Boolean(message)
  const sl = stylex.props(styles.signupLabel)
  const primary = stylex.props(styles.button, styles.primary, styles.loginButton, styles.signupButton)
  const secondary = stylex.props(styles.button, styles.loginSecondary, styles.loginButton, styles.signupButton)

  return <>
    <h1 {...stylex.props(styles.loginTitle)}>Crear mi cuenta</h1>
    {ask && <form {...stylex.props(styles.loginBox, styles.loginCard)} onSubmit={(event) => void search(event)}>
      <label {...sl}>¿Cuál es tu número de celular?
        <input {...stylex.props(styles.signupInput)} name="phone" type="tel" autoComplete="tel" inputMode="tel" required maxLength={50} placeholder="11 5555 1234" value={phone} onChange={(event) => { setPhone(event.target.value); setLookup(null) }} />
        <span {...stylex.props(styles.signupHint)}>Con el código de área, sin el 0 ni el 15.</span>
      </label>
      {message && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{message}</div>}
      {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
      <button {...primary} type="submit" disabled={busy}>{busy ? 'Buscando…' : 'Siguiente'}</button>
    </form>}
    {lookup && (lookup.status === 'artist' || lookup.status === 'contact') && <form {...stylex.props(styles.loginBox, styles.loginCard)} onSubmit={(event) => void register(event)}>
      {lookup.status === 'artist'
        ? <p {...stylex.props(styles.signupText)} role="status">¿Eres <strong>{lookup.project_name}</strong>? Si es así, elige una contraseña para entrar.</p>
        : <p {...stylex.props(styles.signupText)} role="status">Todavía no tienes tu banda o proyecto cargado. Cuéntanos sobre él y elige una contraseña.</p>}
      {lookup.status === 'contact' && <>
        <label {...sl}>Nombre de tu banda o proyecto
          <input {...stylex.props(styles.signupInput)} name="project_name" required maxLength={120} /></label>
        <label {...sl}>Tu nombre
          <input {...stylex.props(styles.signupInput)} name="contact_name" required maxLength={120} defaultValue={lookup.contact_name ?? ''} /></label>
        <label {...sl}>¿Qué eres?
          <select {...stylex.props(styles.signupInput)} name="type_id" required defaultValue=""><option value="" disabled>Elige una opción</option>{lookup.types.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label {...sl}>Estilo de música
          <select {...stylex.props(styles.signupInput)} name="genre_id" required defaultValue=""><option value="" disabled>Elige una opción</option>{lookup.genres.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      </>}
      <label {...sl}>Elige una contraseña
        <span {...stylex.props(styles.passwordRow)}>
          <input {...stylex.props(styles.signupInput)} name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required minLength={8} maxLength={72} />
          <button {...stylex.props(styles.button, styles.loginSecondary, styles.signupButton)} type="button" aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? 'Ocultar' : 'Mostrar'}</button>
        </span>
        <span {...stylex.props(styles.signupHint)}>Mínimo 8 letras o números. Anótala para no olvidarla.</span>
      </label>
      {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
      <button {...primary} type="submit" disabled={busy}>{busy ? 'Creando…' : lookup.status === 'artist' ? 'Sí, soy yo. Crear mi cuenta' : 'Crear mi cuenta'}</button>
      <button {...secondary} type="button" disabled={busy} onClick={reset}>{lookup.status === 'artist' ? 'No soy yo' : 'Cambiar el número'}</button>
    </form>}
    <div {...stylex.props(styles.loginBox, styles.loginNote)}>
      ¿Ya tienes cuenta? <button {...stylex.props(styles.button, styles.loginSecondary)} type="button" onClick={onBack}>Ya tengo cuenta</button>
    </div>
  </>
}

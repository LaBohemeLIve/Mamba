import { useEffect, useState, type FormEvent } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'

type Profile = {
  id: string
  username: string
  created_at: string
}

type AuthMode = 'signIn' | 'signUp'

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    let active = true

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) setFeedback(error.message)
      setSession(data.session)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setFeedback('')
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!session) {
      return
    }

    void supabase
      .from('profiles')
      .select('id, username, created_at')
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (error) setFeedback(error.message)
        else setProfiles(data)
      })
  }, [session])

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) setFeedback(error.message)
  }

  if (loading) {
    return (
      <main className="screen">
        <div className="loader" aria-label="Cargando" />
      </main>
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href={import.meta.env.BASE_URL} aria-label="Mamba, inicio">
          <span className="brand-mark">M</span>
          <span>Mamba</span>
        </a>
        {session && (
          <button className="text-button" type="button" onClick={signOut}>
            Cerrar sesión
          </button>
        )}
      </header>

      {session ? (
        <Dashboard
          user={session.user}
          profiles={profiles}
          feedback={feedback}
          onFeedback={setFeedback}
          onProfileUpdated={(updated) =>
            setProfiles((current) =>
              current.map((profile) => (profile.id === updated.id ? updated : profile)),
            )
          }
        />
      ) : (
        <AuthPanel feedback={feedback} onFeedback={setFeedback} />
      )}
    </div>
  )
}

function AuthPanel({
  feedback,
  onFeedback,
}: {
  feedback: string
  onFeedback: (message: string) => void
}) {
  const [mode, setMode] = useState<AuthMode>('signIn')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    onFeedback('')

    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    const username = String(form.get('username') ?? '').trim()

    const result =
      mode === 'signUp'
        ? await supabase.auth.signUp({
            email,
            password,
            options: {
              data: { username },
              emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}`,
            },
          })
        : await supabase.auth.signInWithPassword({ email, password })

    setSubmitting(false)
    if (result.error) {
      onFeedback(result.error.message)
      return
    }

    if (mode === 'signUp' && !result.data.session) {
      onFeedback('Revisa tu correo para confirmar la cuenta.')
    }
  }

  return (
    <main className="auth-layout">
      <section className="hero">
        <p className="eyebrow">ESPACIO COMPARTIDO</p>
        <h1>Tu comunidad,<br />en movimiento.</h1>
        <p className="hero-copy">
          Una base segura para construir una experiencia multiusuario conectada en
          tiempo real.
        </p>
        <div className="status-line">
          <span className="status-dot" />
          Supabase conectado
        </div>
      </section>

      <section className="auth-card">
        <div className="mode-switch" aria-label="Modo de acceso">
          <button
            className={mode === 'signIn' ? 'active' : ''}
            type="button"
            onClick={() => setMode('signIn')}
          >
            Entrar
          </button>
          <button
            className={mode === 'signUp' ? 'active' : ''}
            type="button"
            onClick={() => setMode('signUp')}
          >
            Crear cuenta
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="form-heading">
            <h2>{mode === 'signIn' ? 'Bienvenido de vuelta' : 'Únete a Mamba'}</h2>
            <p>
              {mode === 'signIn'
                ? 'Ingresa para acceder al espacio.'
                : 'Crea tu identidad dentro de la comunidad.'}
            </p>
          </div>

          {mode === 'signUp' && (
            <label>
              Nombre de usuario
              <input
                name="username"
                autoComplete="username"
                minLength={3}
                maxLength={30}
                placeholder="tu_nombre"
                required
              />
            </label>
          )}
          <label>
            Correo electrónico
            <input
              name="email"
              type="email"
              autoComplete="email"
              placeholder="nombre@correo.com"
              required
            />
          </label>
          <label>
            Contraseña
            <input
              name="password"
              type="password"
              autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
              minLength={8}
              placeholder="Mínimo 8 caracteres"
              required
            />
          </label>

          {feedback && <p className="feedback" role="status">{feedback}</p>}

          <button className="primary-button" type="submit" disabled={submitting}>
            {submitting ? 'Procesando…' : mode === 'signIn' ? 'Entrar' : 'Crear cuenta'}
          </button>
        </form>
        <p className="privacy-note">
          Tus credenciales son gestionadas por Supabase Auth.
        </p>
      </section>
    </main>
  )
}

function Dashboard({
  user,
  profiles,
  feedback,
  onFeedback,
  onProfileUpdated,
}: {
  user: User
  profiles: Profile[]
  feedback: string
  onFeedback: (message: string) => void
  onProfileUpdated: (profile: Profile) => void
}) {
  const ownProfile = profiles.find((profile) => profile.id === user.id)
  const [editing, setEditing] = useState(false)
  const [username, setUsername] = useState('')

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextUsername = username.trim()
    const { data, error } = await supabase
      .from('profiles')
      .update({ username: nextUsername })
      .eq('id', user.id)
      .select('id, username, created_at')
      .single()

    if (error) {
      onFeedback(error.message)
      return
    }

    onProfileUpdated(data)
    onFeedback('Perfil actualizado.')
    setEditing(false)
  }

  return (
    <main className="dashboard">
      <section className="welcome">
        <div>
          <p className="eyebrow">PANEL PERSONAL</p>
          <h1>Hola, {ownProfile?.username ?? 'usuario'}.</h1>
          <p>{user.email}</p>
        </div>
        <button
          className="secondary-button"
          type="button"
          onClick={() => {
            if (!editing) setUsername(ownProfile?.username ?? '')
            setEditing(!editing)
          }}
        >
          {editing ? 'Cancelar' : 'Editar perfil'}
        </button>
      </section>

      {editing && (
        <form className="profile-form" onSubmit={saveProfile}>
          <label>
            Nombre de usuario
            <input
              value={username}
              minLength={3}
              maxLength={30}
              pattern="[A-Za-z0-9_]+"
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </label>
          <button className="primary-button compact" type="submit">Guardar</button>
        </form>
      )}

      {feedback && <p className="feedback dashboard-feedback" role="status">{feedback}</p>}

      <section className="community">
        <div className="section-heading">
          <div>
            <p className="eyebrow">COMUNIDAD</p>
            <h2>Personas en Mamba</h2>
          </div>
          <span className="count">{profiles.length}</span>
        </div>
        <div className="profile-grid">
          {profiles.map((profile, index) => (
            <article className="profile-card" key={profile.id}>
              <span className={`avatar avatar-${index % 4}`}>
                {profile.username.slice(0, 2).toUpperCase()}
              </span>
              <div>
                <h3>{profile.username}</h3>
                <p>{profile.id === user.id ? 'Tu perfil' : 'Miembro'}</p>
              </div>
            </article>
          ))}
          {profiles.length === 0 && <p>Aún no hay perfiles disponibles.</p>}
        </div>
      </section>
    </main>
  )
}

export default App

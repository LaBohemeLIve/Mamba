import { useEffect, useState, type FormEvent } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'

const roles = ['admin', 'productor', 'asistente', 'artista'] as const

type Role = (typeof roles)[number]
type Theme = 'dark' | 'light'

type Profile = {
  id: string
  username: string
  role: Role
  theme: Theme
  created_at: string
}

type RoleModule = {
  id: number
  role: Role
  slug: string
  name: string
  description: string
}

const roleLabels: Record<Role, string> = {
  admin: 'Admin',
  productor: 'Productor',
  asistente: 'Asistente',
  artista: 'Artista',
}

function MarkIcon({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 .8a11.2 11.2 0 0 0-3.54 21.82c.56.1.76-.24.76-.53v-2.15c-3.1.67-3.76-1.32-3.76-1.32-.5-1.29-1.24-1.63-1.24-1.63-1.01-.7.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15.99 1.71 2.61 1.22 3.24.93.1-.72.39-1.22.7-1.5-2.48-.28-5.08-1.24-5.08-5.51 0-1.22.43-2.22 1.15-3-.12-.28-.5-1.42.11-2.95 0 0 .94-.3 3.06 1.14a10.6 10.6 0 0 1 5.57 0c2.12-1.44 3.05-1.14 3.05-1.14.61 1.53.23 2.67.12 2.95.71.78 1.14 1.78 1.14 3 0 4.28-2.6 5.22-5.09 5.5.4.35.75 1.02.75 2.06v3.05c0 .3.2.64.77.53A11.2 11.2 0 0 0 12 .8Z"
      />
    </svg>
  )
}

function PeopleIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M5.5 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm5-1a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8 8.9c-1.8-1.1-5-1.1-6.8 0C.46 9.37 0 10.15 0 11v1.5c0 .28.22.5.5.5H10v-2c0-.75.36-1.4 1-1.85A7 7 0 0 0 8 8.9Zm3.2-.9c-.4 0-.79.07-1.16.2.63.52 1 1.24 1 2.05V13h4.46a.5.5 0 0 0 .5-.5v-.98c0-1.94-2.67-3.52-4.8-3.52Z"
      />
    </svg>
  )
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [modules, setModules] = useState<RoleModule[]>([])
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
    if (!session) return

    void supabase
      .from('profiles')
      .select('id, username, role, theme, created_at')
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (error) setFeedback(error.message)
        else setProfiles(data)
      })

    void supabase
      .from('role_modules')
      .select('id, role, slug, name, description')
      .then(({ data, error }) => {
        if (error) setFeedback(error.message)
        else setModules(data)
      })
  }, [session])

  useEffect(() => {
    const ownProfile = profiles.find((profile) => profile.id === session?.user.id)
    document.documentElement.dataset.theme = ownProfile?.theme ?? 'dark'
  }, [profiles, session?.user.id])

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) setFeedback(error.message)
  }

  if (loading) {
    return (
      <main className="loading-screen">
        <MarkIcon className="loading-mark" />
        <span className="sr-only">Cargando</span>
      </main>
    )
  }

  if (!session) {
    return <Login feedback={feedback} onFeedback={setFeedback} />
  }

  return (
    <Dashboard
      user={session.user}
      profiles={profiles}
      modules={modules}
      feedback={feedback}
      onFeedback={setFeedback}
      onSignOut={signOut}
      onProfileUpdated={(updated) =>
        setProfiles((current) =>
          current.map((profile) => (profile.id === updated.id ? updated : profile)),
        )
      }
    />
  )
}

function Login({
  feedback,
  onFeedback,
}: {
  feedback: string
  onFeedback: (message: string) => void
}) {
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    onFeedback('')

    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    const { error } = await supabase.auth.signInWithPassword({ email, password })

    setSubmitting(false)
    if (error) onFeedback('No fue posible iniciar sesión. Verifica tus credenciales.')
  }

  return (
    <main className="login-page">
      <a className="login-logo" href={import.meta.env.BASE_URL} aria-label="Mamba, inicio">
        <MarkIcon />
      </a>
      <section className="login-section">
        <h1>Inicia sesión en Mamba</h1>
        <form className="login-card" onSubmit={submit}>
          <label>
            Correo electrónico
            <input
              name="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              required
            />
          </label>
          <label>
            Contraseña
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          {feedback && <div className="flash flash-error" role="alert">{feedback}</div>}
          <button className="button button-primary login-button" type="submit" disabled={submitting}>
            {submitting ? 'Iniciando sesión…' : 'Iniciar sesión'}
          </button>
        </form>
        <div className="login-note">
          Acceso privado. Si necesitas una cuenta, contacta a un administrador.
        </div>
      </section>
      <footer className="login-footer">
        <span>© {new Date().getFullYear()} Mamba</span>
        <a href="https://supabase.com/privacy">Privacidad</a>
      </footer>
    </main>
  )
}

function Dashboard({
  user,
  profiles,
  modules,
  feedback,
  onFeedback,
  onSignOut,
  onProfileUpdated,
}: {
  user: User
  profiles: Profile[]
  modules: RoleModule[]
  feedback: string
  onFeedback: (message: string) => void
  onSignOut: () => void
  onProfileUpdated: (profile: Profile) => void
}) {
  const ownProfile = profiles.find((profile) => profile.id === user.id)
  const isAdmin = ownProfile?.role === 'admin'
  const [editing, setEditing] = useState(false)
  const [username, setUsername] = useState('')

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextUsername = username.trim()
    const { data, error } = await supabase
      .from('profiles')
      .update({ username: nextUsername })
      .eq('id', user.id)
      .select('id, username, role, theme, created_at')
      .single()

    if (error) {
      onFeedback(error.message)
      return
    }

    onProfileUpdated(data)
    onFeedback('Perfil actualizado.')
    setEditing(false)
  }

  async function updateRole(profile: Profile, role: Role) {
    if (!isAdmin || profile.id === user.id) return

    const { data, error } = await supabase
      .rpc('update_profile_role', { target_id: profile.id, target_role: role })
      .single()

    if (error) {
      onFeedback(error.message)
      return
    }

    if (!isProfile(data)) {
      onFeedback('Supabase devolvió un perfil inesperado.')
      return
    }

    onProfileUpdated(data)
    onFeedback(`Rol de ${data.username} actualizado a ${roleLabels[role]}.`)
  }

  async function updateTheme(theme: Theme) {
    if (!ownProfile || theme === ownProfile.theme) return

    document.documentElement.dataset.theme = theme
    const { data, error } = await supabase
      .from('profiles')
      .update({ theme })
      .eq('id', user.id)
      .select('id, username, role, theme, created_at')
      .single()

    if (error) {
      document.documentElement.dataset.theme = ownProfile.theme
      onFeedback(error.message)
      return
    }

    onProfileUpdated(data)
    onFeedback(`Tema ${theme === 'dark' ? 'oscuro' : 'claro'} activado.`)
  }

  return (
    <div className="dashboard-page">
      <header className="global-header">
        <div className="header-left">
          <a className="github-mark" href={import.meta.env.BASE_URL} aria-label="Mamba, inicio">
            <MarkIcon />
          </a>
          <span className="product-name">Mamba</span>
        </div>
        <nav className="header-actions" aria-label="Menú principal">
          <span className="header-user">@{ownProfile?.username ?? 'usuario'}</span>
          <label className="theme-control">
            <span className="sr-only">Tema</span>
            <select
              value={ownProfile?.theme ?? 'dark'}
              onChange={(event) => void updateTheme(event.target.value as Theme)}
            >
              <option value="dark">Oscuro</option>
              <option value="light">Claro</option>
            </select>
          </label>
          <button className="header-avatar" type="button" aria-label="Cerrar sesión" onClick={onSignOut}>
            {initials(ownProfile?.username)}
          </button>
        </nav>
      </header>

      <main className="dashboard-container">
        <div className="page-heading">
          <div>
            <h1>Panel principal</h1>
            <p>Gestiona tu espacio de trabajo y los integrantes del equipo.</p>
          </div>
          <button
            className="button button-secondary"
            type="button"
            onClick={() => {
              if (!editing) setUsername(ownProfile?.username ?? '')
              setEditing(!editing)
            }}
          >
            {editing ? 'Cancelar' : 'Editar perfil'}
          </button>
        </div>

        {feedback && <div className="flash" role="status">{feedback}</div>}

        <section className="module-section">
          <div className="section-kicker">TU ROL: {roleLabels[ownProfile?.role ?? 'artista']}</div>
          <div className="module-grid">
            {modules.map((module) => (
              <article className="module-card" key={module.id}>
                <div className="module-icon" aria-hidden="true">
                  {roleLabels[module.role].slice(0, 1)}
                </div>
                <div>
                  <h2>{module.name}</h2>
                  <p>{module.description}</p>
                </div>
                <span className="module-private">Privado</span>
              </article>
            ))}
          </div>
        </section>

        {editing && (
          <form className="boxed-group edit-profile" onSubmit={saveProfile}>
            <div className="boxed-group-heading">Perfil</div>
            <div className="boxed-group-content">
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
              <button className="button button-primary" type="submit">Guardar cambios</button>
            </div>
          </form>
        )}

        <section className="dashboard-card">
          <div className="dashboard-card-header">
            <div className="card-title">
              <PeopleIcon />
              <h2>Miembros</h2>
              <span className="counter">{profiles.length}</span>
            </div>
            <span className="card-description">
              {isAdmin ? 'Puedes administrar los roles del equipo.' : 'Integrantes del equipo.'}
            </span>
          </div>

          <div className="member-list">
            {profiles.map((profile) => (
              <article className="member-row" key={profile.id}>
                <div className={`member-avatar avatar-${profile.role}`}>
                  {initials(profile.username)}
                </div>
                <div className="member-identity">
                  <strong>{profile.username}</strong>
                  <span>{profile.id === user.id ? 'Tú' : 'Miembro del equipo'}</span>
                </div>
                {isAdmin && profile.id !== user.id ? (
                  <label className="role-control">
                    <span className="sr-only">Rol de {profile.username}</span>
                    <select
                      value={profile.role}
                      onChange={(event) => void updateRole(profile, event.target.value as Role)}
                    >
                      {roles.map((role) => (
                        <option key={role} value={role}>{roleLabels[role]}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <span className={`role-badge role-${profile.role}`}>
                    {roleLabels[profile.role]}
                  </span>
                )}
              </article>
            ))}
            {profiles.length === 0 && (
              <div className="empty-state">No hay miembros disponibles.</div>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}

function initials(username?: string) {
  return (username ?? 'M').slice(0, 2).toUpperCase()
}

function isProfile(value: unknown): value is Profile {
  if (!value || typeof value !== 'object') return false

  const profile = value as Record<string, unknown>
  return (
    typeof profile.id === 'string' &&
    typeof profile.username === 'string' &&
    roles.includes(profile.role as Role) &&
    (profile.theme === 'dark' || profile.theme === 'light') &&
    typeof profile.created_at === 'string'
  )
}

export default App

import { useEffect, useRef, useState, type FormEvent } from 'react'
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
    <img className={className} src={`${import.meta.env.BASE_URL}mamba.png`} alt="" aria-hidden="true" />
  )
}

type IconName = 'home' | 'members' | 'admin' | 'productor' | 'asistente' | 'artista' | 'settings' | 'logout' | 'panel'

function NavigationIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    home: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5M9 21v-7h6v7',
    members: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM17 4a4 4 0 0 1 0 7m4 10v-2a4 4 0 0 0-3-3.87',
    admin: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11ZM9 12l2 2 4-4',
    productor: 'M4 5h16v14H4zM4 9h16M8 5l2 4m4-4 2 4M8 14h8',
    asistente: 'M9 5H5v16h14V5h-4M9 3h6v4H9zM8 12h8M8 16h6',
    artista: 'M9 18V5l11-2v13M9 9l11-2M9 18c0 1.1-1.34 2-3 2s-3-.9-3-2 1.34-2 3-2 3 .9 3 2Zm11-2c0 1.1-1.34 2-3 2s-3-.9-3-2 1.34-2 3-2 3 .9 3 2Z',
    settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v3m0 14v3M4.93 4.93l2.12 2.12m9.9 9.9 2.12 2.12M2 12h3m14 0h3M4.93 19.07l2.12-2.12m9.9-9.9 2.12-2.12',
    logout: 'M10 17v3H4V4h6v3m4 9 4-4-4-4m4 4H8',
    panel: 'M3 4h18v16H3zM9 4v16',
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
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

  if (loading) {
    return (
      <main className="loading-screen" aria-label="Cargando Mamba">
        <MarkIcon className="loading-mark" />
        <span className="loading-name">MAMBA</span>
      </main>
    )
  }

  if (!session) {
    return <Login feedback={feedback} onFeedback={setFeedback} />
  }

  return <Workspace key={session.user.id} user={session.user} />
}

function Workspace({ user }: { user: User }) {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [modules, setModules] = useState<RoleModule[]>([])
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    let active = true
    void supabase
      .from('profiles')
      .select('id, username, role, theme, created_at')
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (!active) return
        if (error) setFeedback(error.message)
        else setProfiles(data)
      })

    void supabase
      .from('role_modules')
      .select('id, role, slug, name, description')
      .then(({ data, error }) => {
        if (!active) return
        if (error) setFeedback(error.message)
        else setModules(data)
      })
    return () => { active = false }
  }, [user.id])

  useEffect(() => {
    const ownProfile = profiles.find((profile) => profile.id === user.id)
    document.documentElement.dataset.theme = ownProfile?.theme ?? 'dark'
    return () => { document.documentElement.dataset.theme = 'dark' }
  }, [profiles, user.id])

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) setFeedback(error.message)
  }

  return (
    <Dashboard
      user={user}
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
  const [section, setSection] = useState('home')
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 640px)').matches)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    function dismiss(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        menuRef.current?.querySelector<HTMLButtonElement>('.user-menu-trigger')?.focus()
      }
    }
    document.addEventListener('click', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('click', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [menuOpen])

  const navigation = [
    { id: 'members', label: 'Miembros', icon: 'members' as const },
    ...modules.map((module) => ({ id: `module:${module.slug}`, label: module.name, icon: module.role })),
  ].sort((a, b) => a.label.localeCompare(b.label, 'es', { sensitivity: 'base' }))
  const selectedModule = modules.find((module) => `module:${module.slug}` === section)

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

  const members = (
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
            <div className={`member-avatar avatar-${profile.role}`}>{initials(profile.username)}</div>
            <div className="member-identity">
              <strong>{profile.username}</strong>
              <span>{profile.id === user.id ? 'Tú' : 'Miembro del equipo'}</span>
            </div>
            {isAdmin && profile.id !== user.id ? (
              <label className="role-control">
                <span className="sr-only">Rol de {profile.username}</span>
                <select value={profile.role} onChange={(event) => void updateRole(profile, event.target.value as Role)}>
                  {roles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
                </select>
              </label>
            ) : (
              <span className={`role-badge role-${profile.role}`}>{roleLabels[profile.role]}</span>
            )}
          </article>
        ))}
        {profiles.length === 0 && <div className="empty-state">No hay miembros disponibles.</div>}
      </div>
    </section>
  )

  return (
    <div className="dashboard-page">
      <header className="global-header">
        <div className="header-left">
          <button className="icon-button sidebar-toggle" type="button" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'} aria-expanded={!collapsed} aria-controls="sidebar">
            <NavigationIcon name="panel" />
          </button>
          <button className="github-mark" type="button" onClick={() => setSection('home')} aria-label="Mamba, inicio">
            <MarkIcon />
          </button>
          <span className="product-name">Mamba</span>
        </div>
        <nav className="header-actions" aria-label="Menú principal">
          <div className="user-menu" ref={menuRef}>
            <button className="user-menu-trigger" type="button" aria-label="Menú de usuario" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
              <span className="header-avatar">{initials(ownProfile?.username)}</span>
              <span className="header-user">{ownProfile?.username ?? 'Usuario'}</span>
              <span aria-hidden="true">⌄</span>
            </button>
            {menuOpen && (
              <div className="user-dropdown">
                <div className="user-dropdown-heading"><strong>{ownProfile?.username ?? 'Usuario'}</strong><span>{user.email}</span></div>
                <button type="button" onClick={() => { setSection('settings'); setMenuOpen(false) }}><NavigationIcon name="settings" />Configuración</button>
                <button type="button" onClick={() => { setMenuOpen(false); onSignOut() }}><NavigationIcon name="logout" />Cerrar sesión</button>
              </div>
            )}
          </div>
        </nav>
      </header>
      <div className={`app-layout${collapsed ? ' is-collapsed' : ''}`}>
      <aside className="sidebar" id="sidebar" aria-label="Menú lateral">
        <div className="sidebar-label">ESPACIO DE TRABAJO</div>
        <nav className="sidebar-nav" aria-label="Navegación">
          {[{ id: 'home', label: 'Home', icon: 'home' as const }, ...navigation].map((item) => (
            <button key={item.id} type="button" className={`sidebar-link${section === item.id ? ' is-active' : ''}`} onClick={() => { setSection(item.id); if (window.matchMedia('(max-width: 640px)').matches) setCollapsed(true) }} aria-label={item.label} aria-current={section === item.id ? 'page' : undefined} title={collapsed ? item.label : undefined}>
              <NavigationIcon name={item.icon} /><span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom"><span className="sidebar-status" /><span>Espacio privado</span></div>
      </aside>
      <main className="dashboard-container" id="main-content">
        {feedback && <div className="flash" role="status">{feedback}</div>}
        {section === 'home' && <>
        <div className="page-heading">
          <div>
            <div className="section-kicker">ESPACIO DE TRABAJO / HOME</div>
            <h1>Bienvenido a Mamba{ownProfile ? `, ${ownProfile.username}` : ''}.</h1>
            <p>Tu espacio de trabajo, todo en un solo lugar.</p>
          </div>
        </div>
        <section className="module-section">
          <div className="section-kicker">TU ESPACIO {ownProfile && `· ${roleLabels[ownProfile.role].toUpperCase()}`}</div>
          <div className="module-grid">
            {modules.map((module) => (
              <button type="button" className="module-card" key={module.id} onClick={() => setSection(`module:${module.slug}`)}>
                <div className="module-icon" aria-hidden="true">
                  <NavigationIcon name={module.role} />
                </div>
                <div>
                  <h2>{module.name}</h2>
                  <p>{module.description}</p>
                </div>
                <span className="module-private">Privado</span>
              </button>
            ))}
          </div>
        </section>
        </>}
        {section === 'settings' && <>
          <div className="page-heading"><div><div className="section-kicker">CUENTA / CONFIGURACIÓN</div><h1>Configuración</h1><p>Administra tu perfil y preferencias.</p></div></div>
          <section className="boxed-group settings-section">
            <div className="boxed-group-heading">Apariencia</div>
            <div className="settings-content">
              <label htmlFor="theme">Tema <span>Elige cómo se ve Mamba en tus dispositivos.</span></label>
              <select id="theme" value={ownProfile?.theme ?? 'dark'} disabled={!ownProfile} onChange={(event) => void updateTheme(event.target.value as Theme)}>
                <option value="dark">Oscuro</option><option value="light">Claro</option>
              </select>
            </div>
          </section>
          <section className="boxed-group settings-section">
            <div className="boxed-group-heading">Perfil</div>
            <div className="settings-content"><div><strong>{ownProfile?.username ?? 'Usuario'}</strong><p>{user.email}</p></div>
              <button className="button button-secondary" type="button" onClick={() => { if (!editing) setUsername(ownProfile?.username ?? ''); setEditing(!editing) }}>{editing ? 'Cancelar' : 'Editar perfil'}</button>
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
        </>}
        {section === 'members' && <><div className="page-heading"><div><div className="section-kicker">ESPACIO DE TRABAJO</div><h1>Miembros</h1><p>Personas que forman parte de Mamba.</p></div></div>{members}</>}
        {selectedModule && <><div className="page-heading"><div><div className="section-kicker">MÓDULO PRIVADO</div><h1>{selectedModule.name}</h1><p>{selectedModule.description}</p></div></div><div className="dashboard-card empty-state">Este módulo está listo para comenzar su desarrollo.</div></>}
      </main>
      </div>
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

import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { supabase } from './lib/supabase'
import { Venues } from './Venues'
import { Slots } from './Slots'
import { Modal } from './Modal'
import { Artists } from './Artists'
import { Agreements } from './Agreements'
import { HomeCalendar } from './HomeCalendar'
import { AccountGate } from './AccountGate'
import { Users } from './Users'
import { Contacts } from './Contacts'
import { Rooms } from './Rooms'
import { Billing } from './Billing'
import { Bookings } from './Bookings'
import { ArtistSignup } from './ArtistSignup'
import { MyArtist } from './MyArtist'
import { AvailableDates } from './AvailableDates'
import { SlotRequests } from './SlotRequests'
import { Notifications } from './Notifications'
import { AppSettings } from './AppSettings'
import { AppFooter } from './AppFooter'
import { appLogo, appName, isBranding, type Branding } from './lib/branding'
import { logoUrl } from './lib/drive'
import { removeDeviceSubscription } from './lib/push'
import { phoneLoginEmail } from './lib/artistSignup'
import { roleLabels, type Role } from './user'
type Theme = 'dark' | 'light'

function requestIdFromHash() {
  return /^#\/solicitudes\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(window.location.hash)?.[1] ?? null
}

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

function MarkIcon({ size, branding, onError }: { size: 'loading' | 'login'; branding: Branding | null; onError: () => void }) {
  return (
    <img {...stylex.props(size === 'loading' ? styles.loadingMark : styles.loginLogoImage, Boolean(branding?.logo_file_id) && styles.customMark)} src={appLogo(branding, 512)} alt="" aria-hidden="true" referrerPolicy="no-referrer" onError={onError} />
  )
}

type IconName = 'home' | 'members' | 'admin' | 'productor' | 'asistente' | 'artista' | 'settings' | 'logout' | 'panel' | 'venues' | 'slots' | 'artists' | 'agreements' | 'contacts' | 'rooms' | 'billing' | 'bookings'

function NavigationIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    home: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5M9 21v-7h6v7',
    members: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM17 4a4 4 0 0 1 0 7m4 10v-2a4 4 0 0 0-3-3.87',
    bookings: 'M5 5h14v16H5zM5 10h14M9 3v4m6-4v4M9 14h3',
    billing: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6',
    rooms: 'M4 4h16v16H4zM9 9v6m6-6v6M6 12h3m6 0h3',
    contacts: 'M5 3h13v18H5zM8 3v18M12 9a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM10 17a4 4 0 0 1 8 0',
    admin: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11ZM9 12l2 2 4-4',
    productor: 'M4 5h16v14H4zM4 9h16M8 5l2 4m4-4 2 4M8 14h8',
    asistente: 'M9 5H5v16h14V5h-4M9 3h6v4H9zM8 12h8M8 16h6',
    artista: 'M9 18V5l11-2v13M9 9l11-2M9 18c0 1.1-1.34 2-3 2s-3-.9-3-2 1.34-2 3-2 3 .9 3 2Zm11-2c0 1.1-1.34 2-3 2s-3-.9-3-2 1.34-2 3-2 3 .9 3 2Z',
    settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v3m0 14v3M4.93 4.93l2.12 2.12m9.9 9.9 2.12 2.12M2 12h3m14 0h3M4.93 19.07l2.12-2.12m9.9-9.9 2.12-2.12',
    logout: 'M10 17v3H4V4h6v3m4 9 4-4-4-4m4 4H8',
    panel: 'M3 4h18v16H3zM9 4v16',
    venues: 'M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
    slots: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 4h2',
    artists: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM5 21v-2a7 7 0 0 1 14 0v2M19 4v5m-2.5-2.5h5',
    agreements: 'M7 3h10l3 3v15H4V3h3Zm9 0v4h4M8 11h8M8 15h8M8 19h5',
  }
  return (
    <svg {...stylex.props(styles.navIcon)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState('')
  const [branding, setBranding] = useState<Branding | null>(null)
  const [brandingError, setBrandingError] = useState('')
  const [logoError, setLogoError] = useState(false)
  const [brandingReload, setBrandingReload] = useState(0)

  useEffect(() => {
    let active = true
    void supabase.from('app_branding').select('name, slogan, logo_file_id, revision').single().then(({ data, error }) => {
      if (!active) return
      if (error) setBrandingError(`No se pudo cargar la identidad de la aplicación: ${error.message}`)
      else if (!isBranding(data)) setBrandingError('El servidor devolvió una identidad inválida.')
      else { setBranding((current) => !current || data.revision >= current.revision ? data : current); setBrandingError('') }
    })
    return () => { active = false }
  }, [brandingReload])

  useEffect(() => {
    document.title = appName(branding)
    const base = new URL(import.meta.env.BASE_URL, window.location.origin)
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    const appleIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    if (icon) {
      icon.href = branding?.logo_file_id ? logoUrl(branding.logo_file_id, 192) : new URL('mamba-192.png', base).href
      icon.sizes.value = branding?.logo_file_id ? 'any' : '192x192'
      icon.type = 'image/png'
    }
    if (appleIcon) appleIcon.href = branding?.logo_file_id ? logoUrl(branding.logo_file_id, 180) : new URL('mamba-180.png', base).href
    if (!manifestLink) return
    if (!branding?.name && !branding?.slogan && !branding?.logo_file_id) {
      manifestLink.href = new URL('manifest.webmanifest', base).href
      return
    }
    const icons = [192, 512].map((size) => ({
      src: branding?.logo_file_id ? logoUrl(branding.logo_file_id, size) : new URL(`mamba-${size}.png`, base).href,
      sizes: `${size}x${size}`, type: 'image/png', purpose: 'any',
    }))
    const manifest = {
      id: base.href, name: appName(branding), short_name: appName(branding),
      description: branding?.slogan || 'Espacio privado de trabajo de Mamba',
      start_url: base.href, scope: base.href, display: 'standalone',
      background_color: '#212121', theme_color: '#212121', icons,
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' }))
    manifestLink.href = url
    return () => URL.revokeObjectURL(url)
  }, [branding])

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

  const identityError = brandingError || (logoError ? 'No se pudo cargar la imagen de la aplicación.' : '')
  function retryBranding() {
    setLogoError(false)
    setBrandingReload((value) => value + 1)
  }

  if (loading) {
    return (
      <main {...stylex.props(styles.loadingScreen)} aria-label="Cargando Mamba">
        <MarkIcon key={brandingReload} size="loading" branding={branding} onError={() => setLogoError(true)} />
        <span {...stylex.props(styles.loadingName)}>{appName(branding).toUpperCase()}</span>
      </main>
    )
  }

  if (!session) {
    return <Login branding={branding} brandingError={identityError} logoVersion={brandingReload} onLogoError={() => setLogoError(true)} onRetryBranding={retryBranding} feedback={feedback} onFeedback={setFeedback} />
  }

  return <AccountGate key={session.user.id} session={session} name={appName(branding)}><Workspace user={session.user} branding={branding} brandingError={identityError} onBrandingSaved={(value) => { setBranding(value); setLogoError(false) }} onRetryBranding={retryBranding} /></AccountGate>
}

function Workspace({ user, branding, brandingError, onBrandingSaved, onRetryBranding }: {
  user: User; branding: Branding | null; brandingError: string; onBrandingSaved: (value: Branding) => void; onRetryBranding: () => void
}) {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [modules, setModules] = useState<RoleModule[]>([])
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    let active = true
    void supabase
      .from('profiles')
      .select('id, username, role, theme, created_at')
      .eq('id', user.id)
      .then(({ data, error }) => {
        if (!active) return
        if (error) setFeedback(error.message)
        else setProfiles(data)
      })

    void supabase
      .from('role_modules')
      .select('id, role, slug, name, description')
      .neq('slug', 'administracion')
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
    try {
      await removeDeviceSubscription()
    } catch (failure) {
      setFeedback(failure instanceof Error ? failure.message : 'No se pudieron desactivar las notificaciones de este dispositivo.')
      return
    }
    const { error } = await supabase.auth.signOut()
    if (error) setFeedback(error.message)
  }

  return (
    <Dashboard
      user={user}
      branding={branding}
      brandingError={brandingError}
      onBrandingSaved={onBrandingSaved}
      onRetryBranding={onRetryBranding}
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
  branding,
  brandingError,
  logoVersion,
  onLogoError,
  onRetryBranding,
  feedback,
  onFeedback,
}: {
  branding: Branding | null
  brandingError: string
  logoVersion: number
  onLogoError: () => void
  onRetryBranding: () => void
  feedback: string
  onFeedback: (message: string) => void
}) {
  const [submitting, setSubmitting] = useState(false)
  const [signup, setSignup] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    onFeedback('')

    const form = new FormData(event.currentTarget)
    const identity = String(form.get('email') ?? '').trim()
    const email = identity.includes('@') ? identity : phoneLoginEmail(identity) ?? identity
    const password = String(form.get('password') ?? '')
    const { error } = await supabase.auth.signInWithPassword({ email, password })

    setSubmitting(false)
    if (error) onFeedback('No fue posible iniciar sesión. Verifica tus credenciales.')
  }

  return (
    <main {...stylex.props(styles.loginPage)}>
      <a {...stylex.props(styles.loginLogo)} href={import.meta.env.BASE_URL} aria-label={`${appName(branding)}, inicio`}>
        <MarkIcon key={logoVersion} size="login" branding={branding} onError={onLogoError} />
      </a>
      <section {...stylex.props(styles.loginSection)}>
        {brandingError && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{brandingError}{' '}
          <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={onRetryBranding}>Reintentar</button>
        </div>}
        {signup ? <ArtistSignup onBack={() => { setSignup(false) }} onFeedback={onFeedback} /> : <>
        <h1 {...stylex.props(styles.loginTitle)}>Inicia sesión en {appName(branding)}</h1>
        {branding?.slogan && <p {...stylex.props(styles.loginSlogan)}>{branding.slogan}</p>}
        <form {...stylex.props(styles.loginBox, styles.loginCard)} onSubmit={submit}>
          <label {...stylex.props(styles.loginLabel)}>
            Tu celular o correo
            <input
              name="email"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              required
            />
          </label>
          <label {...stylex.props(styles.loginLabel)}>
            Contraseña
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          {feedback && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{feedback}</div>}
          <button {...stylex.props(styles.button, styles.primary, styles.loginButton)} type="submit" disabled={submitting}>
            {submitting ? 'Iniciando sesión…' : 'Iniciar sesión'}
          </button>
        </form>
        <div {...stylex.props(styles.loginBox, styles.loginNote)}>
          ¿Es tu primera vez? <button {...stylex.props(styles.button, styles.loginSecondary)} type="button" onClick={() => { onFeedback(''); setSignup(true) }}>Crear mi cuenta</button>
        </div>
        </>}
      </section>
      <AppFooter />
    </main>
  )
}

function Dashboard({
  user,
  branding,
  brandingError,
  onBrandingSaved,
  onRetryBranding,
  profiles,
  modules,
  feedback,
  onFeedback,
  onSignOut,
  onProfileUpdated,
}: {
  user: User
  branding: Branding | null
  brandingError: string
  onBrandingSaved: (value: Branding) => void
  onRetryBranding: () => void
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
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [section, setSection] = useState('home')
  const [requestId, setRequestId] = useState(requestIdFromHash)
  const [notificationBannerTarget, setNotificationBannerTarget] = useState<HTMLDivElement | null>(null)
  const [artistToOpen, setArtistToOpen] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 640px)').matches)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    function syncRequest() { setRequestId(requestIdFromHash()) }
    window.addEventListener('popstate', syncRequest)
    window.addEventListener('hashchange', syncRequest)
    return () => { window.removeEventListener('popstate', syncRequest); window.removeEventListener('hashchange', syncRequest) }
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    function dismiss(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        menuButtonRef.current?.focus()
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
    ...(isAdmin ? [{ id: 'app-settings', label: 'Configuración', icon: 'settings' as const }] : []),
    ...(ownProfile?.role === 'artista' ? [{ id: 'myartist', label: 'Mis proyectos', icon: 'artista' as const }, { id: 'dates', label: 'Fechas disponibles', icon: 'slots' as const }] : []),
    ...(isAdmin ? [{ id: 'users', label: 'Usuarios', icon: 'members' as const }] : []),
    ...(isAdmin ? [{ id: 'contacts', label: 'Contactos', icon: 'contacts' as const }] : []),
    ...(isAdmin ? [{ id: 'rooms', label: 'Salas de ensayo', icon: 'rooms' as const }] : []),
    ...(isAdmin ? [{ id: 'bookings', label: 'Reservas', icon: 'bookings' as const }] : []),
    ...(isAdmin ? [{ id: 'billing', label: 'Facturación', icon: 'billing' as const }] : []),
    ...(isAdmin ? [{ id: 'agreements', label: 'Acuerdos', icon: 'agreements' as const }] : []),
    ...(isAdmin ? [{ id: 'artists', label: 'Artistas', icon: 'artists' as const }] : []),
    ...(isAdmin ? [{ id: 'slots', label: 'Slots', icon: 'slots' as const }] : []),
    ...(isAdmin ? [{ id: 'slotrequests', label: 'Solicitudes de fechas', icon: 'slots' as const }] : []),
    ...(isAdmin ? [{ id: 'venues', label: 'Venues', icon: 'venues' as const }] : []),
    ...modules.map((module) => ({ id: `module:${module.slug}`, label: module.name, icon: module.role })),
  ].sort((a, b) => a.label.localeCompare(b.label, 'es', { sensitivity: 'base' }))
  const visibleSection = requestId && ownProfile?.role === 'admin' ? 'slotrequests'
    : requestId && ownProfile?.role === 'artista' ? 'dates' : section
  const selectedModule = modules.find((module) => `module:${module.slug}` === visibleSection)

  function navigate(next: string) {
    if (requestId) {
      window.history.pushState(null, '', `${window.location.pathname}${window.location.search}`)
      setRequestId(null)
    }
    setSection(next)
  }

  function openRequest(id: string) {
    window.history.pushState({ mambaRequest: true }, '', `${window.location.pathname}${window.location.search}#/solicitudes/${id}`)
    setRequestId(id)
  }

  function closeRequest() {
    setSection(isAdmin ? 'slotrequests' : 'dates')
    if (window.history.state?.mambaRequest) window.history.back()
    else {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
      setRequestId(null)
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setProfileSaving(true)
    setProfileError('')
    const nextUsername = username.trim()
    const { data, error } = await supabase
      .from('profiles')
      .update({ username: nextUsername })
      .eq('id', user.id)
      .select('id, username, role, theme, created_at')
      .single()

    if (error) {
      setProfileError(error.message)
      setProfileSaving(false)
      return
    }

    onProfileUpdated(data)
    onFeedback('Perfil actualizado.')
    setProfileSaving(false)
    setEditing(false)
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
    <div {...stylex.props(styles.dashboardPage)}>
      <header {...stylex.props(styles.globalHeader)}>
        <div {...stylex.props(styles.headerLeft)}>
          <button {...stylex.props(styles.iconButton)} type="button" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'} aria-expanded={!collapsed} aria-controls="sidebar">
            <NavigationIcon name="panel" />
          </button>
          <span {...stylex.props(styles.productName)}>{appName(branding)}</span>
        </div>
        <nav {...stylex.props(styles.headerActions)} aria-label="Menú principal">
          {ownProfile && <Notifications userId={user.id} bannerTarget={notificationBannerTarget} onOpen={(id) => {
            navigate(isAdmin ? 'slotrequests' : 'dates')
            if (id) openRequest(id)
          }} />}
          <div {...stylex.props(styles.userMenu)} ref={menuRef}>
            <button {...stylex.props(styles.userMenuTrigger)} ref={menuButtonRef} type="button" aria-label="Menú de usuario" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
              <span {...stylex.props(styles.avatarBase, styles.headerAvatar)}>{initials(ownProfile?.username)}</span>
              <span {...stylex.props(styles.headerUser)}>{ownProfile?.username ?? 'Usuario'}</span>
              <span aria-hidden="true">⌄</span>
            </button>
            {menuOpen && (
              <div {...stylex.props(styles.userDropdown)}>
                <div {...stylex.props(styles.dropdownHeading)}><strong>{ownProfile?.username ?? 'Usuario'}</strong><span {...stylex.props(styles.dropdownEmail)}>{user.email}</span></div>
                <button {...stylex.props(styles.dropdownButton)} type="button" onClick={() => { navigate('settings'); setMenuOpen(false) }}><NavigationIcon name="settings" />Perfil y preferencias</button>
                <button {...stylex.props(styles.dropdownButton)} type="button" onClick={() => { setMenuOpen(false); onSignOut() }}><NavigationIcon name="logout" />Cerrar sesión</button>
              </div>
            )}
          </div>
        </nav>
      </header>
      <div {...stylex.props(styles.appLayout, collapsed && styles.appLayoutCollapsed)}>
      <aside {...stylex.props(styles.sidebar, collapsed && styles.sidebarCollapsed)} id="sidebar" aria-label="Menú lateral">
        <div {...stylex.props(styles.sidebarLabel, collapsed && styles.hiddenLabel)}>ESPACIO DE TRABAJO</div>
        <nav {...stylex.props(styles.sidebarNav)} aria-label="Navegación">
          {[{ id: 'home', label: 'Home', icon: 'home' as const }, ...navigation].map((item) => (
            <button key={item.id} type="button" {...stylex.props(styles.sidebarLink, visibleSection === item.id && styles.sidebarLinkActive)} onClick={() => {
              if (item.id === 'artists') setArtistToOpen(null)
              navigate(item.id)
              if (window.matchMedia('(max-width: 640px)').matches) setCollapsed(true)
            }} aria-label={item.label} aria-current={visibleSection === item.id ? 'page' : undefined} title={collapsed ? item.label : undefined}>
              <NavigationIcon name={item.icon} /><span {...stylex.props(collapsed && styles.hidden)}>{item.label}</span>
            </button>
          ))}
        </nav>
        <div {...stylex.props(styles.sidebarBottom)}><span {...stylex.props(styles.sidebarStatus)} /><span {...stylex.props(collapsed && styles.hidden)}>Espacio privado</span></div>
      </aside>
      <main {...stylex.props(styles.dashboardContainer)} id="main-content">
        <div ref={setNotificationBannerTarget} />
        {brandingError && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{brandingError}{' '}
          <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={onRetryBranding}>Reintentar</button>
        </div>}
        {feedback && <div {...stylex.props(styles.flash)} role="status">{feedback}</div>}
        {visibleSection === 'home' && <>
        <div {...stylex.props(styles.pageHeading)}>
          <div>
            <div {...stylex.props(styles.sectionKicker)}>ESPACIO DE TRABAJO / HOME</div>
            <h1 {...stylex.props(styles.pageTitle)}>Bienvenido a {appName(branding)}{ownProfile ? `, ${ownProfile.username}` : ''}.</h1>
            <p {...stylex.props(styles.pageDescription)}>Tu espacio de trabajo, todo en un solo lugar.</p>
          </div>
        </div>
        {isAdmin && <HomeCalendar />}
        {modules.length > 0 && <section {...stylex.props(styles.moduleSection)}>
          <div {...stylex.props(styles.sectionKicker)}>TU ESPACIO {ownProfile && `· ${roleLabels[ownProfile.role].toUpperCase()}`}</div>
          <div {...stylex.props(styles.moduleGrid)}>
            {modules.map((module) => (
              <button type="button" {...stylex.props(styles.moduleCard)} key={module.id} onClick={() => navigate(`module:${module.slug}`)}>
                <div {...stylex.props(styles.moduleIcon)} aria-hidden="true">
                  <NavigationIcon name={module.role} />
                </div>
                <div {...stylex.props(styles.moduleText)}>
                  <h2 {...stylex.props(styles.moduleTitle)}>{module.name}</h2>
                  <p {...stylex.props(styles.moduleDescription)}>{module.description}</p>
                </div>
                <span {...stylex.props(styles.modulePrivate)}>Privado</span>
              </button>
            ))}
          </div>
        </section>}
        </>}
        {visibleSection === 'settings' && <>
          <div {...stylex.props(styles.pageHeading)}><div><div {...stylex.props(styles.sectionKicker)}>CUENTA / PERFIL Y PREFERENCIAS</div><h1 {...stylex.props(styles.pageTitle)}>Perfil y preferencias</h1><p {...stylex.props(styles.pageDescription)}>Administra tu perfil y preferencias.</p></div></div>
          <section {...stylex.props(styles.boxed, styles.settingsSection)}>
            <div {...stylex.props(styles.boxedHeading, styles.boxedGroupHeading)}>Apariencia</div>
            <div {...stylex.props(styles.settingsContent)}>
              <label {...stylex.props(styles.settingsLabel)} htmlFor="theme">Tema <span {...stylex.props(styles.settingsDescription)}>Elige cómo se ve Mamba en tus dispositivos.</span></label>
              <select {...stylex.props(styles.settingsSelect)} id="theme" value={ownProfile?.theme ?? 'dark'} disabled={!ownProfile} onChange={(event) => void updateTheme(event.target.value as Theme)}>
                <option value="dark">Oscuro</option><option value="light">Claro</option>
              </select>
            </div>
          </section>
          <section {...stylex.props(styles.boxed, styles.settingsSection)}>
            <div {...stylex.props(styles.boxedHeading, styles.boxedGroupHeading)}>Perfil</div>
            <div {...stylex.props(styles.settingsContent)}><div><strong>{ownProfile?.username ?? 'Usuario'}</strong><p {...stylex.props(styles.settingsDescription)}>{user.email}</p></div>
              <button {...stylex.props(styles.button, styles.secondary, styles.settingsButton)} type="button" onClick={() => { setUsername(ownProfile?.username ?? ''); setProfileError(''); setEditing(true) }}>Editar perfil</button>
            </div>
          </section>
          {editing && (
          <Modal title="Editar perfil" onClose={() => setEditing(false)} busy={profileSaving}>
          <form onSubmit={saveProfile}>
            <div {...stylex.props(styles.boxedContent)}>
              <label {...stylex.props(styles.boxedLabel)}>
                Nombre de usuario
                <input
                  value={username}
                  minLength={3}
                  maxLength={30}
                  pattern="[A-Za-z0-9_]+"
                  onChange={(event) => setUsername(event.target.value)}
                  autoFocus
                  required
                />
              </label>
            </div>
            {profileError && <div {...stylex.props(styles.modalError)} role="alert">{profileError}</div>}
            <div {...stylex.props(styles.modalActions)}>
              <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={profileSaving} onClick={() => setEditing(false)}>Cancelar</button>
              <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={profileSaving}>{profileSaving ? 'Guardando…' : 'Guardar cambios'}</button>
            </div>
          </form>
          </Modal>
          )}
        </>}
        {visibleSection === 'dates' && ownProfile?.role === 'artista' && <AvailableDates requestId={requestId} onOpenRequest={openRequest} onCloseRequest={closeRequest} />}
        {visibleSection === 'app-settings' && isAdmin && (branding
          ? <AppSettings branding={branding} onSaved={onBrandingSaved} />
          : !brandingError && <div role="status">Cargando configuración…</div>)}
        {visibleSection === 'myartist' && ownProfile?.role === 'artista' && <MyArtist />}
        {visibleSection === 'users' && isAdmin && <Users ownId={user.id} onOwnChanged={(username) => {
          if (ownProfile) onProfileUpdated({ ...ownProfile, username })
          void supabase.auth.refreshSession().then(({ error }) => { if (error) onFeedback(`No se pudo actualizar la sesión: ${error.message}`) })
        }} />}
        {visibleSection === 'artists' && isAdmin && <Artists initialArtistId={artistToOpen} />}
        {visibleSection === 'contacts' && isAdmin && <Contacts onOpenArtist={(id) => { setArtistToOpen(id); navigate('artists') }} />}
        {visibleSection === 'rooms' && isAdmin && <Rooms />}
        {visibleSection === 'billing' && isAdmin && <Billing />}
        {visibleSection === 'bookings' && isAdmin && <Bookings />}
        {visibleSection === 'agreements' && isAdmin && <Agreements />}
        {visibleSection === 'slots' && isAdmin && <Slots />}
        {visibleSection === 'slotrequests' && isAdmin && <SlotRequests requestId={requestId} onOpenRequest={openRequest} onCloseRequest={closeRequest} />}
        {visibleSection === 'venues' && isAdmin && <Venues onFeedback={onFeedback} />}
        {selectedModule && <><div {...stylex.props(styles.pageHeading)}><div><div {...stylex.props(styles.sectionKicker)}>MÓDULO PRIVADO</div><h1 {...stylex.props(styles.pageTitle)}>{selectedModule.name}</h1><p {...stylex.props(styles.pageDescription)}>{selectedModule.description}</p></div></div><div {...stylex.props(styles.boxed, styles.emptyState)}>Este módulo está listo para comenzar su desarrollo.</div></>}
      </main>
      </div>
      <AppFooter />
    </div>
  )
}

function initials(username?: string) {
  return (username ?? 'M').slice(0, 2).toUpperCase()
}

export default App

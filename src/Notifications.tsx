import { useEffect, useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { supabase } from './lib/supabase'
import { isSupportedPushEndpoint } from './lib/push'

type Notice = {
  id: string
  kind: 'request' | 'message' | 'agreement' | 'approved' | 'rejected'
  request_id: string | null
  created_at: string
  read_at: string | null
}
const labels: Record<Notice['kind'], string> = {
  request: 'Nueva solicitud de fecha',
  message: 'Nuevo mensaje en una solicitud',
  agreement: 'Te enviaron un acuerdo',
  approved: 'Confirmaron tu solicitud',
  rejected: 'Rechazaron tu solicitud',
}
type PushState = 'checking' | 'active' | 'inactive' | 'denied' | 'unsupported' | 'unconfigured'

function applicationKey(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
}

export function Notifications({ userId, onOpen }: { userId: string; onOpen: (requestId: string | null) => void }) {
  const [state, setState] = useState<PushState>('checking')
  const [notices, setNotices] = useState<Notice[]>([])
  const [unread, setUnread] = useState(0)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    async function check() {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        if (active) setState('unsupported')
        return
      }
      if (!import.meta.env.VITE_PUSH_VAPID_PUBLIC_KEY) { if (active) setState('unconfigured'); return }
      if (Notification.permission === 'denied') { if (active) setState('denied'); return }
      try {
        const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}push-worker.js`, { scope: import.meta.env.BASE_URL })
        const subscription = await registration.pushManager.getSubscription()
        if (!subscription || Notification.permission !== 'granted') { if (active) setState('inactive'); return }
        const { data, error: failure } = await supabase.rpc('push_subscription_registered', { p_endpoint: subscription.endpoint })
        if (failure) throw new Error(failure.message)
        if (active) setState(data === true ? 'active' : 'inactive')
      } catch (failure) {
        if (active) {
          setState('inactive')
          setError(`No se pudo comprobar el estado de las notificaciones: ${failure instanceof Error ? failure.message : 'error desconocido'}`)
        }
      }
    }
    void check()
    const timer = window.setInterval(() => void check(), 60000)
    window.addEventListener('focus', check)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', check) }
  }, [userId, reload])

  useEffect(() => {
    let active = true
    async function load() {
      const [list, count] = await Promise.all([
        supabase.from('notifications').select('id, kind, request_id, created_at, read_at', { count: 'exact' })
          .eq('user_id', userId).order('created_at', { ascending: false }).order('id', { ascending: false }).range(page * 20, page * 20 + 19),
        supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('read_at', null),
      ])
      if (!active) return
      if (list.error || count.error) setError(`No se pudieron cargar las notificaciones: ${list.error?.message ?? count.error?.message}`)
      else { setNotices(list.data as Notice[]); setTotal(list.count ?? 0); setUnread(count.count ?? 0) }
    }
    void load()
    const timer = window.setInterval(() => void load(), 30000)
    return () => { active = false; window.clearInterval(timer) }
  }, [userId, reload, page])

  async function activate() {
    setBusy(true); setError('')
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') { setState(permission === 'denied' ? 'denied' : 'inactive'); return }
      await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}push-worker.js`, { scope: import.meta.env.BASE_URL })
      const registration = await navigator.serviceWorker.ready
      const key = import.meta.env.VITE_PUSH_VAPID_PUBLIC_KEY
      if (!key) throw new Error('Las notificaciones todavía no están configuradas.')
      const subscription = await registration.pushManager.getSubscription() ??
        await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationKey(key) })
      if (!isSupportedPushEndpoint(subscription.endpoint)) throw new Error('El servicio de notificaciones de este navegador no es compatible.')
      const details = subscription.toJSON()
      if (!details.keys?.p256dh || !details.keys.auth) throw new Error('El navegador no devolvió las claves de la suscripción.')
      const { error: failure } = await supabase.rpc('register_push_subscription', {
        p_endpoint: subscription.endpoint, p_p256dh: details.keys.p256dh, p_auth: details.keys.auth,
      })
      if (failure) throw new Error(failure.message)
      setState('active')
    } catch (failure) {
      setError(`No se pudieron activar las notificaciones: ${failure instanceof Error ? failure.message : 'error desconocido'}`)
    } finally { setBusy(false) }
  }

  async function open(notice: Notice) {
    if (!notice.read_at) {
      const { error: failure } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', notice.id)
      if (failure) { setError(`No se pudo marcar la notificación como leída: ${failure.message}`); return }
    }
    setReload((value) => value + 1)
    onOpen(notice.request_id)
  }
  return <>
    {state !== 'active' && state !== 'checking' && <div {...stylex.props(styles.flash)} role="status">
      {state === 'inactive' && <>Las notificaciones push no están activas en este dispositivo.{' '}
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => void activate()}>{busy ? 'Activando…' : 'Activar notificaciones'}</button></>}
      {state === 'denied' && 'Las notificaciones están bloqueadas. Actívalas en la configuración de este navegador.'}
      {state === 'unsupported' && 'Este navegador no permite notificaciones push. En iPhone o iPad, agrega Mamba a la pantalla de inicio y ábrela desde allí.'}
      {state === 'unconfigured' && 'Las notificaciones push todavía no están configuradas en el servidor.'}
    </div>}
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
    <details {...stylex.props(styles.boxed, styles.settingsSection)}>
      <summary>Notificaciones{unread ? ` (${unread} sin leer)` : ''}</summary>
      {!notices.length && <p>No tienes notificaciones.</p>}
      {notices.map((notice) => <div key={notice.id}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => void open(notice)}>
          {notice.read_at ? '' : 'Nueva · '}{labels[notice.kind]} · {new Date(notice.created_at).toLocaleString('es-AR')}
        </button>
      </div>)}
      {total > 20 && <div>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Anteriores</button>
        <span> Página {page + 1} de {Math.ceil(total / 20)} </span>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={(page + 1) * 20 >= total} onClick={() => setPage((value) => value + 1)}>Siguientes</button>
      </div>}
    </details>
  </>
}

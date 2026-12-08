import { supabase } from './supabase'

export function isSupportedPushEndpoint(endpoint: string) {
  const url = new URL(endpoint)
  const host = url.hostname.toLowerCase()
  return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
    (host === 'fcm.googleapis.com' || host === 'push.services.mozilla.com' || host.endsWith('.push.services.mozilla.com') ||
      host === 'push.apple.com' || host.endsWith('.push.apple.com') ||
      host === 'notify.windows.com' || host.endsWith('.notify.windows.com'))
}

export async function removeDeviceSubscription() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return
  const registration = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return
  const { error } = await supabase.rpc('unregister_push_subscription', { p_endpoint: subscription.endpoint })
  if (error) throw new Error(`No se pudieron desactivar las notificaciones de este dispositivo: ${error.message}`)
  if (!await subscription.unsubscribe()) throw new Error('El navegador no pudo desactivar las notificaciones de este dispositivo.')
}

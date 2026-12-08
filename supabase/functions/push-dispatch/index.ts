import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

type Delivery = {
  delivery_id: string
  endpoint: string
  p256dh: string
  auth_key: string
  kind: 'request' | 'message' | 'agreement' | 'approved' | 'rejected'
}

const bodies: Record<Delivery['kind'], string> = {
  request: 'Hay una nueva solicitud de fecha.',
  message: 'Tienes un mensaje nuevo sobre una fecha.',
  agreement: 'Te enviaron un acuerdo para una fecha.',
  approved: 'Confirmaron una de tus solicitudes de fecha.',
  rejected: 'Respondieron una de tus solicitudes de fecha.',
}

function validEndpoint(endpoint: string) {
  const url = new URL(endpoint)
  const host = url.hostname.toLowerCase()
  return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
    (host === 'fcm.googleapis.com' || host === 'push.services.mozilla.com' || host.endsWith('.push.services.mozilla.com') ||
      host === 'push.apple.com' || host.endsWith('.push.apple.com') ||
      host === 'notify.windows.com' || host.endsWith('.notify.windows.com'))
}

function sameSecret(actual: string, expected: string) {
  if (actual.length !== expected.length) return false
  let difference = 0
  for (let i = 0; i < actual.length; i++) difference |= actual.charCodeAt(i) ^ expected.charCodeAt(i)
  return difference === 0
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const secret = Deno.env.get('PUSH_DISPATCH_SECRET')
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const publicKey = Deno.env.get('PUSH_VAPID_PUBLIC_KEY')
  const privateKey = Deno.env.get('PUSH_VAPID_PRIVATE_KEY')
  const subject = Deno.env.get('PUSH_VAPID_SUBJECT')
  if (!secret || !url || !key || !publicKey || !privateKey || !subject) {
    console.error('Push dispatcher configuration is incomplete')
    return new Response('Push dispatcher not configured', { status: 500 })
  }
  if (!sameSecret(request.headers.get('x-push-secret') ?? '', secret)) return new Response('Unauthorized', { status: 401 })
  webpush.setVapidDetails(subject, publicKey, privateKey)
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await admin.rpc('claim_push_deliveries')
  if (error) {
    console.error('Cannot claim push deliveries', error.message)
    return new Response('Cannot claim deliveries', { status: 500 })
  }
  const results = await Promise.all(((data ?? []) as Delivery[]).map(async (delivery) => {
    let failed = false
    let result: 'sent' | 'expired' | 'retry' = 'sent'
    let message: string | null = null
    try {
      if (!validEndpoint(delivery.endpoint)) throw new Error('Unsupported push service endpoint')
      await webpush.sendNotification(
        { endpoint: delivery.endpoint, keys: { p256dh: delivery.p256dh, auth: delivery.auth_key } },
        JSON.stringify({ title: 'Mamba', body: bodies[delivery.kind] }),
        { TTL: 86400, timeout: 10000 },
      )
    } catch (failure) {
      const status = typeof failure === 'object' && failure !== null && 'statusCode' in failure ? failure.statusCode : null
      result = status === 404 || status === 410 ? 'expired' : 'retry'
      message = typeof status === 'number' ? `Push service returned ${status}` : 'Push service request failed'
      console.error('Push delivery failed', delivery.delivery_id, result, message)
      failed = true
    }
    const finished = await admin.rpc('finish_push_delivery', { p_delivery: delivery.delivery_id, p_result: result, p_error: message })
    if (finished.error) {
      console.error('Cannot finalize push delivery', delivery.delivery_id, finished.error.message)
      failed = true
    }
    return failed
  }))
  return new Response(JSON.stringify({ processed: data?.length ?? 0, failed: results.some(Boolean) }), {
    status: results.some(Boolean) ? 207 : 200,
    headers: { 'Content-Type': 'application/json' },
  })
})

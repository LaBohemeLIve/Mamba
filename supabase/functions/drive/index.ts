import { createClient } from 'npm:@supabase/supabase-js@2'
import { imageSize } from 'npm:image-size@2.3.0'

const folders: Record<string, string | undefined> = {
  venues: Deno.env.get('DRIVE_VENUES_FOLDER_ID') ?? '1FsSMTL6vHFv2JmW1ahquMCi9YJy2zKbQ',
  artists: Deno.env.get('DRIVE_ARTISTS_FOLDER_ID') ?? '1EyuOvWf1wDjnGpuJZzJJjSMI15jTXW9c',
  branding: Deno.env.get('DRIVE_BRANDING_FOLDER_ID') ?? '1P-NrRM3hysqgNZcMxfjPIKZXJzm5oTRt',
}
const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const maxBytes = 2 * 1024 * 1024
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

async function accessToken() {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('GOOGLE_CLIENT_ID') ?? '',
      client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET') ?? '',
      refresh_token: Deno.env.get('GOOGLE_REFRESH_TOKEN') ?? '',
      grant_type: 'refresh_token',
    }),
  })
  if (!response.ok) throw new Error('No se pudo autenticar con Google Drive.')
  return (await response.json()).access_token as string
}

async function isAdmin(request: Request) {
  const authorization = request.headers.get('Authorization')
  if (!authorization) return false
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SB_PUBLISHABLE_KEY')!, {
    global: { headers: { Authorization: authorization } },
  })
  const { data: user } = await client.auth.getUser()
  if (!user.user) return false
  const { data } = await client.rpc('is_admin')
  return data === true
}

async function upload(token: string, folderId: string, file: File) {
  const boundary = `mamba${crypto.randomUUID()}`
  const metadata = JSON.stringify({ name: `${crypto.randomUUID()}-${file.name}`.slice(0, 120), parents: [folderId] })
  const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${file.type}\r\n\r\n`
  const body = new Blob([head, await file.arrayBuffer(), `\r\n--${boundary}--`])
  const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  })
  if (!response.ok) {
    let reason = ''
    try {
      const body = await response.json()
      const value = body?.error?.errors?.[0]?.reason
      if (typeof value === 'string' && /^[a-zA-Z0-9_]+$/.test(value)) reason = `, ${value}`
    } catch (error) {
      console.error('No se pudo interpretar el error de Google Drive:', error)
    }
    throw new Error(`Google Drive rechazó la subida (HTTP ${response.status}${reason}).`)
  }
  const { id } = await response.json()
  const permission = await fetch(`https://www.googleapis.com/drive/v3/files/${id}/permissions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'reader', type: 'anyone' }),
  })
  if (!permission.ok) {
    const cleanup = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!cleanup.ok && cleanup.status !== 404) throw new Error('No se pudo habilitar la vista ni eliminar el archivo subido de Google Drive.')
    throw new Error('No se pudo habilitar la vista del archivo.')
  }
  return id as string
}

async function remove(token: string, folderId: string, fileId: string) {
  const info = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=parents`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (info.status === 404) return
  if (!info.ok) throw new Error('No se pudo consultar el archivo.')
  const { parents } = await info.json()
  if (!parents?.includes(folderId)) throw new Error('Archivo fuera de la carpeta permitida.')
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok && response.status !== 404) throw new Error('No se pudo eliminar el archivo.')
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)
  if (!(await isAdmin(request))) return json({ error: 'No autorizado.' }, 403)

  try {
    const form = await request.formData()
    const folderId = folders[String(form.get('folder'))]
    if (!folderId) return json({ error: 'Carpeta inválida.' }, 400)
    const action = form.get('action')

    if (action === 'upload') {
      const file = form.get('file')
      if (!(file instanceof File) || !allowedTypes.includes(file.type)) return json({ error: 'Formato de imagen no permitido.' }, 400)
      if (file.size > maxBytes) return json({ error: 'La imagen supera 2 MB.' }, 400)
      if (form.get('folder') === 'branding') {
        if (file.type !== 'image/png') return json({ error: 'La imagen de la aplicación debe estar en formato PNG.' }, 400)
        let dimensions
        try {
          dimensions = imageSize(new Uint8Array(await file.arrayBuffer()))
        } catch {
          return json({ error: 'No se pudo leer la imagen.' }, 400)
        }
        if (dimensions.type !== 'png' || !dimensions.width || dimensions.width < 512 || dimensions.width !== dimensions.height) {
          return json({ error: 'La imagen debe ser cuadrada, de al menos 512 × 512 píxeles y tener un formato válido.' }, 400)
        }
      }
      return json({ fileId: await upload(await accessToken(), folderId, file) })
    }
    if (action === 'delete') {
      await remove(await accessToken(), folderId, String(form.get('fileId')))
      return json({ ok: true })
    }
    return json({ error: 'Acción inválida.' }, 400)
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Error inesperado.' }, 500)
  }
})

import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const blockedPasswords = ['12345678']

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

const text = (value: unknown, max: number) => (typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max ? value.trim() : null)
const id = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null)

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return json({ error: 'El registro no está configurado.' }, 500)
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

  async function allowed(key: string, max: number) {
    const { data, error } = await admin.rpc('signup_rate_limit', { attempt_key: key, max_attempts: max, window_length: '1 hour' })
    return !error && data === true
  }

  try {
    const body = await request.json()
    if (!body || typeof body !== 'object' || typeof body.phone !== 'string' || body.phone.length > 50) return json({ error: 'Solicitud inválida.' }, 400)
    const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
    if (!await allowed(`ip:${ip}`, body.action === 'register' ? 15 : 40)) return json({ error: 'Demasiados intentos. Inténtalo más tarde.' }, 429)

    const { data: lookup, error: lookupError } = await admin.rpc('find_artist_signup', { phone_input: body.phone })
    if (lookupError || !lookup || typeof lookup.status !== 'string') return json({ error: 'No se pudo consultar el teléfono.' }, 500)

    if (body.action === 'lookup') {
      if (lookup.status !== 'contact') return json(lookup)
      const [types, genres] = await Promise.all([
        admin.from('artist_types').select('id, name').order('name'),
        admin.from('music_genres').select('id, name').order('name'),
      ])
      if (types.error || genres.error) return json({ error: 'No se pudieron cargar las opciones.' }, 500)
      return json({ ...lookup, types: types.data, genres: genres.data })
    }

    if (body.action !== 'register') return json({ error: 'Acción inválida.' }, 400)
    if (lookup.status !== 'artist' && lookup.status !== 'contact') return json({ error: 'Este teléfono no puede registrarse.' }, 403)
    if (!await allowed(`phone:${lookup.status}:${body.phone.replace(/\D/g, '')}`, 8)) return json({ error: 'Demasiados intentos. Inténtalo más tarde.' }, 429)

    const { data: normalized } = await admin.rpc('normalize_phone', { input: body.phone })
    if (typeof normalized !== 'string') return json({ error: 'Teléfono inválido.' }, 400)
    const email = `${normalized.slice(1)}@artistas.mamba.app`
    if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 72 || blockedPasswords.includes(body.password)) {
      return json({ error: 'Elige una contraseña de al menos 8 caracteres que no sea "12345678".' }, 400)
    }
    const project = text(body.project_name, 120)
    const contact = text(body.contact_name, 120)
    const type = id(body.type_id)
    const genre = id(body.genre_id)
    if (lookup.status === 'contact' && (!project || !contact || !type || !genre)) return json({ error: 'Completa el proyecto, el contacto, el tipo y el género.' }, 400)

    const username = `artista_${crypto.randomUUID().replaceAll('-', '').slice(0, 10)}`
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, password: body.password, email_confirm: true, user_metadata: { username },
    })
    if (createError || !created.user) {
      const taken = createError?.message.toLowerCase().includes('already')
      return json({ error: taken ? 'Este teléfono ya tiene una cuenta. Inicia sesión.' : 'No se pudo crear la cuenta.' }, taken ? 409 : 400)
    }
    const { error: completeError } = await admin.rpc('complete_artist_signup', {
      user_id: created.user.id, phone_input: body.phone, project: project, contact, type, genre, login_email: null,
    })
    if (completeError) {
      console.error('Registro de artista fallido:', completeError.message)
      await admin.auth.admin.deleteUser(created.user.id)
      return json({ error: 'No se pudo completar el registro. Inténtalo nuevamente o contacta a un administrador.' }, 409)
    }
    return json({ ok: true })
  } catch (error) {
    console.error('Error en el registro de artistas:', error)
    return json({ error: 'No se pudo procesar la solicitud.' }, 500)
  }
})

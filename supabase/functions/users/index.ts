import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const roles = ['admin', 'productor', 'asistente', 'artista']
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const resetPassword = '12345678'
const usernamePattern = /^[A-Za-z0-9_]{3,30}$/

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)
  const authorization = request.headers.get('Authorization')
  if (!authorization) return json({ error: 'No autorizado.' }, 401)

  const url = Deno.env.get('SUPABASE_URL')
  const publicKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SB_PUBLISHABLE_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !publicKey || !serviceKey) return json({ error: 'El servicio de usuarios no está configurado.' }, 500)

  const caller = createClient(url, publicKey, { global: { headers: { Authorization: authorization } } })
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: identity, error: identityError } = await caller.auth.getUser()
  if (identityError || !identity.user) return json({ error: 'Sesión inválida.' }, 401)
  const { data: state, error: stateError } = await caller.rpc('account_access_state')
  if (stateError) return json({ error: 'No se pudo verificar el estado de la cuenta.' }, 500)
  if (state === 'blocked' || state === 'unavailable' || state === 'reauthenticate') return json({ error: 'La cuenta no está disponible. Inicia sesión nuevamente.' }, 403)

  try {
    const body = await request.json()
    if (!body || typeof body !== 'object') return json({ error: 'Solicitud inválida.' }, 400)
    if (body.action === 'change_password') {
      if (state !== 'password_change') return json({ error: 'No hay un cambio de contraseña pendiente.' }, 403)
      const initialPassword = Deno.env.get('INITIAL_USER_PASSWORD')
      if (!initialPassword) return json({ error: 'La contraseña inicial no está configurada.' }, 500)
      if (typeof body.password !== 'string' || body.password.length < 8 || body.password === initialPassword || body.password === resetPassword) {
        return json({ error: 'Elige una contraseña distinta de la inicial, de al menos 8 caracteres.' }, 400)
      }
      const { error } = await admin.auth.admin.updateUserById(identity.user.id, { password: body.password })
      if (error) return json({ error: `No se pudo cambiar la contraseña: ${error.message}` }, 400)
      const { error: profileError } = await admin.rpc('complete_initial_password_change', { target_id: identity.user.id })
      if (profileError) {
        console.error('No se pudo completar el cambio inicial de contraseña:', profileError.message)
        return json({ error: 'La contraseña se cambió, pero no se pudo habilitar la cuenta. Inténtalo nuevamente.' }, 500)
      }
      return json({ ok: true })
    }

    if (state !== 'active') return json({ error: 'Debes cambiar tu contraseña antes de continuar.' }, 403)
    const { data: isAdmin, error: adminError } = await caller.rpc('is_admin')
    if (adminError) return json({ error: 'No se pudo verificar el permiso de administrador.' }, 500)
    if (isAdmin !== true) return json({ error: 'Solo un administrador puede gestionar usuarios.' }, 403)

    if (body.action === 'create' || body.action === 'edit') {
      if (typeof body.username !== 'string' || !usernamePattern.test(body.username)
        || typeof body.email !== 'string' || body.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)
        || typeof body.role !== 'string' || !roles.includes(body.role)) {
        return json({ error: 'Completa un usuario, correo y rol válidos.' }, 400)
      }
      if (body.action === 'create') {
        const password = Deno.env.get('INITIAL_USER_PASSWORD')
        if (!password) return json({ error: 'La contraseña inicial no está configurada.' }, 500)
        const { data, error } = await admin.auth.admin.createUser({
          email: body.email, password, email_confirm: true,
          user_metadata: { username: body.username },
          app_metadata: { mamba_initial_role: body.role, mamba_password_change: true },
        })
        if (error || !data.user) return json({ error: `No se pudo crear el usuario: ${error?.message ?? 'respuesta inválida'}` }, 400)
        return json({ ok: true })
      }
      if (typeof body.id !== 'string' || !uuid.test(body.id)) return json({ error: 'Usuario inválido.' }, 400)
      const { error: profileError } = await caller.rpc('admin_update_user_profile', {
        target_id: body.id, target_username: body.username, target_role: body.role,
      })
      if (profileError) return json({ error: `No se pudo actualizar el perfil: ${profileError.message}` }, 400)
      const { data: target, error: fetchError } = await admin.auth.admin.getUserById(body.id)
      if (fetchError || !target.user) return json({ error: 'El perfil se actualizó, pero no se pudo consultar el correo. Actualiza la lista.' }, 500)
      if (target.user.email !== body.email) {
        const { error } = await admin.auth.admin.updateUserById(body.id, { email: body.email, email_confirm: true })
        if (error) return json({ error: `El perfil se actualizó, pero no el correo: ${error.message}` }, 400)
      }
      return json({ ok: true })
    }

    if (typeof body.id !== 'string' || !uuid.test(body.id)) return json({ error: 'Usuario inválido.' }, 400)
    if (body.id === identity.user.id) return json({ error: 'No puedes bloquear ni eliminar tu propia cuenta.' }, 400)
    if (body.action === 'block' || body.action === 'unblock') {
      const { error } = await admin.auth.admin.updateUserById(body.id, { ban_duration: body.action === 'block' ? '876000h' : 'none' })
      if (error) return json({ error: `No se pudo modificar el bloqueo: ${error.message}` }, 400)
      return json({ ok: true })
    }
    if (body.action === 'reset_password') {
      const { error } = await admin.auth.admin.updateUserById(body.id, { password: resetPassword })
      if (error) return json({ error: `No se pudo restablecer la contraseña: ${error.message}` }, 400)
      const { error: profileError } = await admin.rpc('mark_password_reset', { target_id: body.id })
      if (profileError) return json({ error: 'La contraseña se restableció, pero no se pudo exigir el cambio. Inténtalo nuevamente.' }, 500)
      return json({ ok: true })
    }
    if (body.action === 'delete') {
      const { error } = await admin.auth.admin.deleteUser(body.id)
      if (error) return json({ error: `No se pudo eliminar el usuario: ${error.message}` }, 400)
      return json({ ok: true })
    }
    return json({ error: 'Acción inválida.' }, 400)
  } catch (error) {
    console.error('Error al gestionar usuarios:', error)
    return json({ error: 'No se pudo procesar la solicitud de usuarios.' }, 500)
  }
})

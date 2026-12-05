import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import ts from 'typescript'

test('gestión de usuarios verifica permisos y exige cambiar la contraseña inicial', async () => {
  const source = (await readFile(new URL('../supabase/functions/users/index.ts', import.meta.url), 'utf8'))
    .replace("import { createClient } from 'npm:@supabase/supabase-js@2'", 'const createClient = globalThis.__usersCreateClient')
  const javascript = ts.transpile(source, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext })
  const originalDeno = globalThis.Deno
  const originalCreate = globalThis.__usersCreateClient
  const initialPassword = randomUUID()
  const ownId = randomUUID()
  const otherId = randomUUID()
  let state = 'active'
  let isAdmin = false
  let profileError = null
  let handler
  const calls = []
  globalThis.Deno = {
    env: { get: (name) => ({ SUPABASE_URL: 'https://test.invalid', SUPABASE_ANON_KEY: 'public', SUPABASE_SERVICE_ROLE_KEY: 'service', INITIAL_USER_PASSWORD: initialPassword })[name] },
    serve: (callback) => { handler = callback },
  }
  globalThis.__usersCreateClient = (_url, key) => key === 'public' ? {
    auth: { getUser: async () => ({ data: { user: { id: ownId } }, error: null }) },
    rpc: async (name, args) => {
      calls.push({ name, args })
      if (name === 'account_access_state') return { data: state, error: null }
      if (name === 'is_admin') return { data: isAdmin, error: null }
      if (name === 'admin_update_user_profile') return { error: profileError }
      throw new Error('RPC inesperada')
    },
  } : {
    rpc: async (name, args) => { calls.push({ name, args }); return { error: null } },
    auth: { admin: {
      createUser: async (payload) => { calls.push({ name: 'create', payload }); return { data: { user: { id: otherId } }, error: null } },
      updateUserById: async (id, payload) => { calls.push({ name: 'update', id, payload }); return { error: null } },
      getUserById: async () => ({ data: { user: { email: 'old@example.invalid' } }, error: null }),
      deleteUser: async (id) => { calls.push({ name: 'delete', id }); return { error: null } },
    } },
    from: () => ({ update: () => ({ eq: () => ({ select: () => ({ maybeSingle: async () => ({ data: { id: ownId }, error: null }) }) }) }) }),
  }
  try {
    await import(`data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`)
    const request = (body) => handler(new Request('http://localhost/users', {
      method: 'POST', headers: { Authorization: 'Bearer test', 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }))
    const create = { action: 'create', username: 'test_user', email: 'test@example.invalid', role: 'productor' }
    assert.equal((await request(create)).status, 403)
    assert.equal(calls.some((call) => call.name === 'create'), false)
    isAdmin = true
    state = 'password_change'
    assert.equal((await request(create)).status, 403)
    assert.equal((await request({ action: 'change_password', password: initialPassword })).status, 400)
    assert.equal((await request({ action: 'change_password', password: randomUUID() })).status, 200)
    assert.ok(calls.some((call) => call.name === 'complete_initial_password_change' && call.args.target_id === ownId))
    state = 'blocked'
    assert.equal((await request({ action: 'change_password', password: randomUUID() })).status, 403)
    state = 'reauthenticate'
    assert.equal((await request(create)).status, 403)
    state = 'active'
    assert.equal((await request(create)).status, 200)
    const created = calls.find((call) => call.name === 'create')
    assert.equal(created.payload.password, initialPassword)
    assert.deepEqual(created.payload.app_metadata, { mamba_initial_role: 'productor', mamba_password_change: true })
    assert.equal((await request({ action: 'delete', id: ownId })).status, 400)
    assert.equal((await request({ action: 'block', id: ownId })).status, 400)
    assert.equal((await request({ action: 'block', id: otherId })).status, 200)
    assert.equal((await request({ action: 'unblock', id: otherId })).status, 200)
    assert.equal((await request({ action: 'delete', id: otherId })).status, 200)
    assert.ok(calls.some((call) => call.name === 'update' && call.id === otherId && call.payload.ban_duration === 'none'))
    assert.ok(calls.some((call) => call.name === 'delete' && call.id === otherId))
    calls.length = 0
    profileError = { message: 'Nombre duplicado' }
    const response = await request({ action: 'edit', id: otherId, username: 'test_user', email: 'new@example.invalid', role: 'artista' })
    assert.equal(response.status, 400)
    assert.match((await response.json()).error, /Nombre duplicado/)
    assert.equal(calls.some((call) => call.name === 'update' && call.id === otherId), false)
  } finally {
    globalThis.Deno = originalDeno
    globalThis.__usersCreateClient = originalCreate
  }
})

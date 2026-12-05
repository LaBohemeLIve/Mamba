import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'

test('la función usa la carpeta de artistas y limpia una subida si falla el permiso', async () => {
  const source = (await readFile(new URL('../supabase/functions/drive/index.ts', import.meta.url), 'utf8'))
    .replace("import { createClient } from 'npm:@supabase/supabase-js@2'", `
      const createClient = () => ({
        auth: { getUser: async () => ({ data: { user: {} } }) },
        rpc: async () => ({ data: true }),
      })
    `)
  const javascript = ts.transpile(source, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext })
  const originalFetch = globalThis.fetch
  const originalDeno = globalThis.Deno
  let handler
  const calls = []
  globalThis.Deno = { env: { get: () => undefined }, serve: (callback) => { handler = callback } }
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options })
    if (String(url).includes('oauth2.googleapis.com')) return Response.json({ access_token: 'test-token' })
    if (String(url).includes('/upload/')) return Response.json({ id: 'test-logo' })
    if (String(url).includes('/permissions')) return new Response(null, { status: 403 })
    if (options.method === 'DELETE') return new Response(null, { status: 204 })
    throw new Error('Solicitud inesperada')
  }
  try {
    await import(`data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`)
    const form = new FormData()
    form.set('folder', 'artists')
    form.set('action', 'upload')
    form.set('file', new File(['image'], 'logo.png', { type: 'image/png' }))
    const response = await handler(new Request('http://localhost/drive', { method: 'POST', headers: { Authorization: 'Bearer test' }, body: form }))
    assert.equal(response.status, 500)
    assert.match((await response.json()).error, /No se pudo habilitar la vista/)
    const upload = calls.find(({ url }) => url.includes('/upload/'))
    assert.match(await upload.options.body.text(), /"parents":\["1EyuOvWf1wDjnGpuJZzJJjSMI15jTXW9c"\]/)
    assert.equal(calls.at(-1).options.method, 'DELETE')
    assert.match(calls.at(-1).url, /\/files\/test-logo$/)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.Deno = originalDeno
  }
})

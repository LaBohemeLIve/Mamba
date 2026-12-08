import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'
import { imageSize } from 'image-size'

async function driveSource() {
  return (await readFile(new URL('../supabase/functions/drive/index.ts', import.meta.url), 'utf8'))
    .replace("import { imageSize } from 'npm:image-size@2.3.0'", 'const imageSize = globalThis.__testImageSize')
    .replace("import { createClient } from 'npm:@supabase/supabase-js@2'", `
      const createClient = () => ({
        auth: { getUser: async () => ({ data: { user: {} } }) },
        rpc: async () => ({ data: globalThis.__testAdmin }),
      })
    `)
}

test('la función usa la carpeta de artistas y limpia una subida si falla el permiso', async () => {
  const source = await driveSource()
  const javascript = ts.transpile(source, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext })
  const originalFetch = globalThis.fetch
  const originalDeno = globalThis.Deno
  const originalImageSize = globalThis.__testImageSize
  const originalAdmin = globalThis.__testAdmin
  let handler
  const calls = []
  globalThis.Deno = { env: { get: () => undefined }, serve: (callback) => { handler = callback } }
  globalThis.__testImageSize = imageSize
  globalThis.__testAdmin = true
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
    globalThis.__testImageSize = originalImageSize
    globalThis.__testAdmin = originalAdmin
  }
})

test('la imagen de identidad exige formato válido, proporción cuadrada y al menos 512 píxeles', async () => {
  const javascript = ts.transpile(await driveSource(), { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext })
  const originalFetch = globalThis.fetch
  const originalDeno = globalThis.Deno
  const originalImageSize = globalThis.__testImageSize
  const originalAdmin = globalThis.__testAdmin
  let handler
  const calls = []
  globalThis.Deno = { env: { get: () => undefined }, serve: (callback) => { handler = callback } }
  globalThis.__testImageSize = imageSize
  globalThis.__testAdmin = true
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options })
    if (String(url).includes('oauth2.googleapis.com')) return Response.json({ access_token: 'test-token' })
    if (String(url).includes('/upload/')) return Response.json({ id: 'test-logo' })
    if (String(url).includes('/permissions')) return Response.json({})
    throw new Error('Solicitud inesperada')
  }
  try {
    await import(`data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}#branding`)
    const big = await readFile(new URL('../public/mamba-512.png', import.meta.url))
    const small = await readFile(new URL('../public/mamba-192.png', import.meta.url))
    const rectangular = Buffer.from(big)
    rectangular.writeUInt32BE(600, 16)
    async function upload(bytes, type = 'image/png') {
      const form = new FormData()
      form.set('folder', 'branding')
      form.set('action', 'upload')
      form.set('file', new File([bytes], 'image', { type }))
      return handler(new Request('http://localhost/drive', { method: 'POST', headers: { Authorization: 'Bearer test' }, body: form }))
    }
    for (const [bytes, type] of [[small, 'image/png'], [rectangular, 'image/png'], [big, 'image/jpeg'], [Buffer.from('invalid'), 'image/png']]) {
      assert.equal((await upload(bytes, type)).status, 400)
    }
    assert.equal(calls.length, 0)
    const response = await upload(big)
    assert.equal(response.status, 200)
    assert.equal((await response.json()).fileId, 'test-logo')
    const sent = calls.find(({ url }) => url.includes('/upload/'))
    assert.match(await sent.options.body.text(), /"parents":\["1P-NrRM3hysqgNZcMxfjPIKZXJzm5oTRt"\]/)
    globalThis.__testAdmin = false
    assert.equal((await upload(big)).status, 403)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.Deno = originalDeno
    globalThis.__testImageSize = originalImageSize
    globalThis.__testAdmin = originalAdmin
  }
})

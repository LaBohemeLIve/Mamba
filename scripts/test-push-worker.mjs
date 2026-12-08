import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

function worker(clients = []) {
  const handlers = {}
  const shown = []
  const opened = []
  const self = {
    addEventListener: (type, handler) => { handlers[type] = handler },
    registration: { scope: 'https://example.invalid/Mamba/', showNotification: async (title, options) => { shown.push({ title, options }) } },
    clients: { matchAll: async () => clients, openWindow: async (url) => { opened.push(url) } },
  }
  vm.runInNewContext(readFileSync(new URL('../public/push-worker.js', import.meta.url), 'utf8'), { self, URL })
  return { handlers, shown, opened }
}

test('muestra la notificación recibida con icono de la aplicación', async () => {
  const { handlers, shown } = worker()
  let pending
  handlers.push({ data: { json: () => ({ title: 'Mamba', body: 'Nueva solicitud' }) }, waitUntil: (promise) => { pending = promise } })
  await pending
  assert.equal(shown[0].title, 'Mamba')
  assert.equal(shown[0].options.body, 'Nueva solicitud')
  assert.equal(shown[0].options.icon, 'https://example.invalid/Mamba/mamba-192.png')
})

test('al pulsar enfoca una ventana existente o abre la aplicación', async () => {
  let focused = false
  const existing = worker([{ url: 'https://example.invalid/Mamba/', focus: async () => { focused = true } }])
  let pending
  existing.handlers.notificationclick({ notification: { close() {} }, waitUntil: (promise) => { pending = promise } })
  await pending
  assert.equal(focused, true)
  assert.equal(existing.opened.length, 0)
  const empty = worker()
  empty.handlers.notificationclick({ notification: { close() {} }, waitUntil: (promise) => { pending = promise } })
  await pending
  assert.equal(empty.opened[0], 'https://example.invalid/Mamba/')
})

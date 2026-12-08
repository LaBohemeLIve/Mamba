self.addEventListener('push', (event) => {
  const payload = event.data ? event.data.json() : { title: 'Mamba', body: 'Tienes una nueva notificación.' }
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body,
    icon: new URL('mamba-192.png', self.registration.scope).href,
    badge: new URL('mamba-192.png', self.registration.scope).href,
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const existing = windows.find((client) => client.url.startsWith(self.registration.scope))
    if (existing) return existing.focus()
    return self.clients.openWindow(self.registration.scope)
  })())
})

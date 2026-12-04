// Obtiene el refresh token de Google Drive y lo guarda como secreto de Supabase.
// Uso: GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run google:auth
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'

const clientId = process.env.GOOGLE_CLIENT_ID
const clientSecret = process.env.GOOGLE_CLIENT_SECRET
if (!clientId || !clientSecret) {
  console.error('Define GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET.')
  process.exit(1)
}

const redirectUri = 'http://127.0.0.1:53682/callback'
const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
authUrl.search = new URLSearchParams({
  client_id: clientId,
  redirect_uri: redirectUri,
  response_type: 'code',
  scope: 'https://www.googleapis.com/auth/drive',
  access_type: 'offline',
  prompt: 'consent',
}).toString()

console.log(`Abre esta URL e inicia sesión con la cuenta dueña de la carpeta:\n\n${authUrl}\n`)

const code = await new Promise((resolve, reject) => {
  const server = createServer((request, response) => {
    const url = new URL(request.url, redirectUri)
    if (url.pathname !== '/callback') return response.writeHead(404).end()
    const received = url.searchParams.get('code')
    response.end(received ? 'Listo, puedes cerrar esta pestaña.' : 'Autorización rechazada.')
    server.close()
    received ? resolve(received) : reject(new Error('Autorización rechazada.'))
  }).listen(53682, '127.0.0.1')
})

const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
})
const tokens = await tokenResponse.json()
if (!tokens.refresh_token) {
  console.error('Google no devolvió refresh token:', tokens.error_description ?? tokens.error)
  process.exit(1)
}

execFileSync('./scripts/supabase.sh', ['secrets', 'set', `GOOGLE_CLIENT_ID=${clientId}`, `GOOGLE_CLIENT_SECRET=${clientSecret}`, `GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}`], { stdio: 'inherit' })
console.log('Secretos de Google Drive guardados en Supabase.')

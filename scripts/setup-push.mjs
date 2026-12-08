import { createECDH, randomBytes } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const env = { ...process.env, GH_CONFIG_DIR: join(root, '.gh'), GIT_TERMINAL_PROMPT: '0' }

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, env, encoding: 'utf8', ...options })
  if (result.error || result.status !== 0) throw new Error(`Falló ${command} ${args.slice(0, 2).join(' ')}. No se muestran detalles que puedan contener secretos.`)
  return result.stdout
}

let directory
let sqlFile
let envFile
try {
  const config = readFileSync(join(root, 'supabase/config.toml'), 'utf8')
  const project = /^project_id\s*=\s*"([a-z0-9]+)"\s*$/m.exec(config)?.[1]
  const linked = readFileSync(join(root, 'supabase/.temp/project-ref'), 'utf8').trim()
  if (!project || project !== linked) throw new Error('El proyecto Supabase enlazado no coincide con la configuración de Mamba.')
  const variables = JSON.parse(run('gh', ['variable', 'list', '--repo', 'LaBohemeLIve/Mamba', '--json', 'name']))
  if (variables.some((variable) => variable.name === 'VITE_PUSH_VAPID_PUBLIC_KEY')) {
    throw new Error('La clave push ya está configurada. No se regenerará para evitar invalidar las suscripciones existentes.')
  }
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  const publicKey = ecdh.getPublicKey().toString('base64url')
  const privateKey = Buffer.from(ecdh.getPrivateKey().toString('hex').padStart(64, '0'), 'hex').toString('base64url')
  const dispatchSecret = randomBytes(32).toString('base64url')
  const dispatchUrl = `https://${project}.supabase.co/functions/v1/push-dispatch`
  const secretEnv = [
    `PUSH_VAPID_PUBLIC_KEY=${publicKey}`,
    `PUSH_VAPID_PRIVATE_KEY=${privateKey}`,
    'PUSH_VAPID_SUBJECT=https://labohemelive.github.io/Mamba/',
    `PUSH_DISPATCH_SECRET=${dispatchSecret}`,
    '',
  ].join('\n')
  directory = mkdtempSync(join(tmpdir(), 'mamba-push-'))
  envFile = join(directory, 'secrets.env')
  writeFileSync(envFile, secretEnv, { mode: 0o600 })
  run('./scripts/supabase.sh', ['secrets', 'set', '--env-file', envFile])
  sqlFile = join(directory, 'configure.sql')
  const sql = `
do $$
declare existing uuid;
begin
  select id into existing from vault.secrets where name = 'mamba_push_dispatch_url';
  if existing is null then perform vault.create_secret('${dispatchUrl}', 'mamba_push_dispatch_url');
  else perform vault.update_secret(existing, '${dispatchUrl}'); end if;
  select id into existing from vault.secrets where name = 'mamba_push_dispatch_token';
  if existing is null then perform vault.create_secret('${dispatchSecret}', 'mamba_push_dispatch_token');
  else perform vault.update_secret(existing, '${dispatchSecret}'); end if;
end;
$$;
`
  writeFileSync(sqlFile, sql, { mode: 0o600 })
  run('./scripts/supabase.sh', ['db', 'query', '--linked', '--file', sqlFile])
  run('gh', ['variable', 'set', 'VITE_PUSH_VAPID_PUBLIC_KEY', '--repo', 'LaBohemeLIve/Mamba', '--body', publicKey])
  console.log('Configuración push guardada para Mamba. Falta desplegar la Edge Function y la aplicación.')
} catch (failure) {
  console.error(failure instanceof Error ? failure.message : 'No se pudo configurar push.')
  process.exitCode = 1
} finally {
  for (const file of [envFile, sqlFile]) {
    if (file) try { unlinkSync(file) } catch (failure) {
      if (failure?.code !== 'ENOENT') { console.error('No se pudo eliminar un archivo temporal de configuración push.'); process.exitCode = 1 }
    }
  }
  if (directory) {
    try { rmdirSync(directory) } catch { console.error('No se pudo eliminar la carpeta temporal de configuración push.'); process.exitCode = 1 }
  }
}

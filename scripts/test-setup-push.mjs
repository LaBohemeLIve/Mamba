import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

test('configura solo el proyecto enlazado y no rota una clave existente', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mamba-setup-test-'))
  const paths = ['scripts', 'supabase', 'supabase/.temp', 'bin', '.gh']
  for (const path of paths) mkdirSync(join(dir, path))
  const files = {
    'supabase/config.toml': 'project_id = "testproject"\n',
    'supabase/.temp/project-ref': 'testproject\n',
    'scripts/supabase.sh': `#!/bin/sh
case "$1 $2" in
  "secrets set") test -f "$4" || exit 1; test "$(stat -c %a "$4")" = 600 || exit 1; node -e "let s=''; process.stdin.on('data', x => s += x); process.stdin.on('end', () => { const m = s.match(/^PUSH_VAPID_PRIVATE_KEY=(.+)$/m); if (!m || Buffer.from(m[1], 'base64url').length !== 32) process.exit(1) })" < "$4" || exit 1; echo secrets >> "$TEST_LOG";;
  "db query") test -f "$5" || exit 1; grep -q 'vault.update_secret' "$5" || exit 1; echo vault >> "$TEST_LOG";;
  *) exit 1;;
esac
`,
    'bin/gh': `#!/bin/sh
test "$GH_CONFIG_DIR" = "$TEST_ROOT/.gh" || exit 1
case "$1 $2" in
  "variable list") printf '%s' "$TEST_VARIABLES";;
  "variable set") echo github >> "$TEST_LOG";;
  *) exit 1;;
esac
`,
  }
  const setup = fileURLToPath(new URL('./setup-push.mjs', import.meta.url))
  const setupPath = join(dir, 'scripts/setup-push.mjs')
  const log = join(dir, 'calls')
  try {
    for (const [path, content] of Object.entries(files)) writeFileSync(join(dir, path), content)
    chmodSync(join(dir, 'scripts/supabase.sh'), 0o700)
    chmodSync(join(dir, 'bin/gh'), 0o700)
    copyFileSync(setup, setupPath)
    const env = {
      ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`,
      TEST_ROOT: dir, TEST_LOG: log, TEST_VARIABLES: '[]',
    }
    writeFileSync(join(dir, 'supabase/.temp/project-ref'), 'otherproject\n')
    const mismatch = spawnSync(process.execPath, [setupPath], { env, encoding: 'utf8' })
    assert.equal(mismatch.status, 1)
    assert.match(mismatch.stderr, /no coincide/)
    writeFileSync(join(dir, 'supabase/.temp/project-ref'), 'testproject\n')
    const first = spawnSync(process.execPath, [setupPath], { env, encoding: 'utf8' })
    assert.equal(first.status, 0, first.stderr)
    assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), ['secrets', 'vault', 'github'])
    const second = spawnSync(process.execPath, [setupPath], {
      env: { ...env, TEST_VARIABLES: '[{"name":"VITE_PUSH_VAPID_PUBLIC_KEY"}]' }, encoding: 'utf8',
    })
    assert.equal(second.status, 1)
    assert.match(second.stderr, /no se regenerará/i)
    assert.equal(readFileSync(log, 'utf8').trim().split('\n').length, 3)
  } finally {
    for (const path of [log, setupPath, ...Object.keys(files).map((item) => join(dir, item))]) {
      try { unlinkSync(path) } catch (failure) { if (failure.code !== 'ENOENT') throw failure }
    }
    for (const path of paths.reverse()) rmdirSync(join(dir, path))
    rmdirSync(dir)
  }
})

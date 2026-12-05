import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { artistSearchFilter, literalSearchFilter } from '../src/artistSearch.ts'

test('busca en los cinco campos sin interpretar puntuación como filtros', () => {
  const filter = artistSearchFilter('contacto_a+b@example.com')
  assert.equal(filter, [
    'project_name.imatch."contacto_a\\\\+b@example\\\\.com"',
    'contact_name.imatch."contacto_a\\\\+b@example\\\\.com"',
    'phone.imatch."contacto_a\\\\+b@example\\\\.com"',
    'email.imatch."contacto_a\\\\+b@example\\\\.com"',
    'location.imatch."contacto_a\\\\+b@example\\\\.com"',
  ].join(','))
  assert.match(artistSearchFilter('test"),ranking.eq.5'), /imatch\."test\\"\\\\\),ranking\\\\\.eq\\\\\.5"/)
  assert.match(artistSearchFilter('(011) 1234'), /\\\\\(011\\\\\) 1234/)
  assert.match(artistSearchFilter('100%_*'), /100%_\\\\\*/)
})

test('la búsqueda de acuerdos conserva signos literales en los campos de texto', () => {
  const filter = literalSearchFilter('rock (en vivo), "20%"', ['name', 'included_consumptions', 'description', 'conditions'])
  assert.equal(filter.split('.imatch.').length - 1, 4)
  assert.match(filter, /name\.imatch\."rock \\\\\(en vivo\\\\\), \\"20%\\""/)
  assert.match(filter, /conditions\.imatch\./)
})

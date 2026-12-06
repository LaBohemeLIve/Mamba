import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { splitPhoneEntries, whatsappNumber } from '../src/contactPhone.ts'

test('prepara números para WhatsApp sin duplicar 549', () => {
  assert.equal(whatsappNumber('11 2345-6789'), '5491123456789')
  assert.equal(whatsappNumber('+54 9 (11) 2345-6789'), '5491123456789')
  assert.equal(whatsappNumber('+1 202 555 0123'), '54912025550123')
  assert.equal(whatsappNumber('12345'), null)
  assert.equal(whatsappNumber('1123456789 ext 23'), null)
  assert.equal(whatsappNumber('++5491123456789'), null)
  assert.equal(whatsappNumber('1234567890123456'), null)
})

test('separa números importados sin unirlos ni modificar la fuente', () => {
  const original = ['1234567890 ::: +5491123456789', ' 0987654321; 1111111111 ']
  assert.deepEqual(splitPhoneEntries(original), ['1234567890', '+5491123456789', '0987654321', '1111111111'])
  assert.equal(original[0], '1234567890 ::: +5491123456789')
})

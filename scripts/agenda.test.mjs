import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { addDays, formatTime, groupEvents, inferEnd, inferSlot, minutes, occupiedRange, todayInAgendaZone, weekStart } from '../src/agenda.ts'

test('la semana comienza el lunes, incluso en cambios de mes y año', () => {
  assert.equal(weekStart('2027-01-03'), '2026-12-28')
  assert.equal(addDays('2026-12-28', 7), '2027-01-04')
  assert.equal(todayInAgendaZone(new Date('2026-12-04T02:00:00Z')), '2026-12-03')
})

test('los horarios después de medianoche pertenecen al día siguiente del evento', () => {
  assert.equal(minutes('01:30', true), 1530)
  assert.equal(formatTime(1530), '01:30 (+1)')
  assert.equal(formatTime(1439), '23:59')
  assert.ok(Number.isNaN(minutes('25:00', false)))
})

test('el día siguiente se deduce y los horarios idénticos no son válidos', () => {
  assert.equal(inferEnd(minutes('22:00', false), '02:00'), 1560)
  assert.equal(inferEnd(minutes('20:00', false), '23:00'), 1380)
  assert.ok(Number.isNaN(inferEnd(1320, '22:00')))
  assert.deepEqual(inferSlot('23:30', '00:30', 1320), { start: 1410, end: 1470 })
  assert.deepEqual(inferSlot('00:30', '01:30', 1320), { start: 1470, end: 1530 })
  assert.ok(Number.isNaN(inferSlot('23:00', '23:00', 1320).end))
})

test('los eventos simultáneos se agrupan en paralelo y los consecutivos por separado', () => {
  const event = (id, start, end) => ({
    id, start_minute: start, end_minute: end, start_date: '2026-12-04',
    name: id, venue_id: 'v', venues: { name: 'Venue' }, agenda_slots: [],
  })
  const grouped = groupEvents([event('c', 1560, 1620), event('a', 1320, 1560), event('b', 1380, 1500)])
  assert.deepEqual(grouped.map((group) => group.map((item) => item.id)), [['a', 'b'], ['c']])
  assert.deepEqual(groupEvents([]), [])
})

test('la escala usa solamente shows ocupados y termina al finalizar el último', () => {
  const event = {
    agenda_slots: [
      { start_minute: 1200, end_minute: 1260, show_name: null },
      { start_minute: 1320, end_minute: 1380, show_name: 'Primer show' },
      { start_minute: 1500, end_minute: 1560, show_name: 'Último show' },
    ],
  }
  assert.equal(occupiedRange([]), null)
  assert.equal(occupiedRange([{ agenda_slots: [event.agenda_slots[0]] }]), null)
  assert.deepEqual(occupiedRange([event]), { start: 1320, end: 1560 })
})

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { addDays, formatTime, minutes, positionEvents, todayInAgendaZone, weekStart } from '../src/agenda.ts'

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

test('los eventos simultáneos se ubican en paralelo y los consecutivos reutilizan espacio', () => {
  const event = (id, start, end) => ({
    id, start_minute: start, end_minute: end, start_date: '2026-12-04',
    name: id, venue_id: 'v', venues: { name: 'Venue' }, agenda_slots: [],
  })
  const positioned = positionEvents([event('a', 1320, 1560), event('b', 1380, 1500), event('c', 1560, 1620)])
  assert.deepEqual(positioned.map(({ event: item, lane, lanes }) => [item.id, lane, lanes]), [
    ['a', 0, 2], ['b', 1, 2], ['c', 0, 1],
  ])
})

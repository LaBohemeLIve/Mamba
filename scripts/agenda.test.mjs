import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { addDays, calendarRange, formatTime, groupEvents, inferEnd, inferSlot, minutes, occupiedRange, reorderSlots, shiftCalendarDate, todayInAgendaZone, weekStart } from '../src/agenda.ts'

test('la semana comienza el lunes, incluso en cambios de mes y año', () => {
  assert.equal(weekStart('2027-01-03'), '2026-12-28')
  assert.equal(addDays('2026-12-28', 7), '2027-01-04')
  assert.equal(todayInAgendaZone(new Date('2026-12-04T02:00:00Z')), '2026-12-03')
})

test('el calendario incluye semanas completas y navega correctamente entre meses y años', () => {
  assert.deepEqual(calendarRange('2027-01-15', 'month'), { start: '2026-12-28', end: '2027-02-01' })
  assert.deepEqual(calendarRange('2026-08-15', 'month'), { start: '2026-07-27', end: '2026-09-07' })
  assert.deepEqual(calendarRange('2027-01-03', 'week'), { start: '2026-12-28', end: '2027-01-04' })
  assert.deepEqual(calendarRange('2026-12-31', 'day'), { start: '2026-12-31', end: '2027-01-01' })
  assert.equal(shiftCalendarDate('2028-01-31', 'month', 1), '2028-02-29')
  assert.equal(shiftCalendarDate('2027-01-31', 'month', 1), '2027-02-28')
  assert.equal(shiftCalendarDate('2026-12-31', 'month', 1), '2027-01-31')
  assert.equal(shiftCalendarDate('2027-01-03', 'week', -1), '2026-12-27')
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

test('reordenar conserva cada duración y show, elimina huecos y cruza medianoche', () => {
  const slots = [
    { id: 'a', start_minute: 1380, end_minute: 1410, show_name: 'Primer show' },
    { id: 'b', start_minute: 1440, end_minute: 1500, show_name: null },
    { id: 'c', start_minute: 1530, end_minute: 1575, show_name: 'Último show' },
  ]
  const result = reorderSlots(slots, 'c', 'a')
  assert.deepEqual(result.map((slot) => [slot.id, slot.start_minute, slot.end_minute, slot.show_name]), [
    ['c', 1380, 1425, 'Último show'], ['a', 1425, 1455, 'Primer show'], ['b', 1455, 1515, null],
  ])
  assert.equal(slots[0].start_minute, 1380)
  assert.deepEqual(reorderSlots(slots, 'a', 'a'), slots)
  assert.deepEqual(reorderSlots(slots, 'inexistente', 'a'), slots)
  assert.deepEqual(reorderSlots([], 'a', 'b'), [])
})

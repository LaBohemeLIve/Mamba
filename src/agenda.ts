export const agendaTimeZone = 'America/Argentina/Buenos_Aires'

export type AgendaSlot = {
  id: string
  start_minute: number
  end_minute: number
  show_name: string | null
}

export type AgendaEvent = {
  id: string
  name: string
  venue_id: string
  start_date: string
  start_minute: number
  end_minute: number
  venues: { name: string }
  agenda_slots: AgendaSlot[]
}

export function todayInAgendaZone(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: agendaTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const part = (type: string) => parts.find((item) => item.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function weekStart(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, -((day + 6) % 7))
}

export type CalendarView = 'month' | 'week' | 'day'

export function shiftCalendarDate(date: string, view: CalendarView, direction: number): string {
  if (view === 'day') return addDays(date, direction)
  if (view === 'week') return addDays(date, direction * 7)
  const value = new Date(`${date}T00:00:00Z`)
  const day = value.getUTCDate()
  value.setUTCDate(1)
  value.setUTCMonth(value.getUTCMonth() + direction)
  const lastDay = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + 1, 0)).getUTCDate()
  value.setUTCDate(Math.min(day, lastDay))
  return value.toISOString().slice(0, 10)
}

export function calendarRange(date: string, view: CalendarView): { start: string; end: string } {
  if (view === 'day') return { start: date, end: addDays(date, 1) }
  if (view === 'week') {
    const start = weekStart(date)
    return { start, end: addDays(start, 7) }
  }
  const first = `${date.slice(0, 7)}-01`
  const next = shiftCalendarDate(first, 'month', 1)
  return { start: weekStart(first), end: addDays(weekStart(addDays(next, -1)), 7) }
}

export function formatDate(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('es-AR', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}

export function minutes(time: string, nextDay: boolean): number {
  if (!/^\d{2}:\d{2}$/.test(time)) return NaN
  const [hours, mins] = time.split(':').map(Number)
  if (hours > 23 || mins > 59) return NaN
  return hours * 60 + mins + (nextDay ? 1440 : 0)
}

export function formatTime(value: number): string {
  const time = value % 1440
  return `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}${value >= 1440 ? ' (+1)' : ''}`
}

export function inferEnd(start: number, time: string): number {
  const end = minutes(time, false)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return NaN
  const startTime = start % 1440
  if (end === startTime) return NaN
  return Math.floor(start / 1440) * 1440 + end + (end < startTime ? 1440 : 0)
}

export function inferSlot(start: string, end: string, eventStart: number): { start: number; end: number } {
  let slotStart = minutes(start, false)
  if (slotStart < eventStart) slotStart += 1440
  return { start: slotStart, end: inferEnd(slotStart, end) }
}

export function occupiedRange(events: AgendaEvent[]): { start: number; end: number } | null {
  const occupied = events.flatMap((event) => event.agenda_slots.filter((slot) => slot.show_name !== null))
  if (!occupied.length) return null
  return {
    start: Math.min(...occupied.map((slot) => slot.start_minute)),
    end: Math.max(...occupied.map((slot) => slot.end_minute)),
  }
}

export function reorderSlots(slots: AgendaSlot[], sourceId: string, targetId: string): AgendaSlot[] {
  const sorted = [...slots].sort((a, b) => a.start_minute - b.start_minute)
  const from = sorted.findIndex((slot) => slot.id === sourceId)
  const to = sorted.findIndex((slot) => slot.id === targetId)
  if (from < 0 || to < 0 || from === to) return sorted
  const [moved] = sorted.splice(from, 1)
  sorted.splice(to, 0, moved)
  let start = Math.min(...slots.map((slot) => slot.start_minute))
  return sorted.map((slot) => {
    const end = start + slot.end_minute - slot.start_minute
    const result = { ...slot, start_minute: start, end_minute: end }
    start = end
    return result
  })
}

export function groupEvents(events: AgendaEvent[]): AgendaEvent[][] {
  const sorted = [...events].sort((a, b) => a.start_minute - b.start_minute || a.end_minute - b.end_minute || a.id.localeCompare(b.id))
  const result: AgendaEvent[][] = []
  let group: AgendaEvent[] = []
  let groupEnd = -1

  for (const event of sorted) {
    if (group.length && event.start_minute >= groupEnd) {
      result.push(group)
      group = []
      groupEnd = -1
    }
    groupEnd = Math.max(groupEnd, event.end_minute)
    group.push(event)
  }
  if (group.length) result.push(group)
  return result
}

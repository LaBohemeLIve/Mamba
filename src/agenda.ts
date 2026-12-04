export const agendaTimeZone = 'America/Argentina/Buenos_Aires'
export const pixelsPerHour = 64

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

export type PositionedEvent = { event: AgendaEvent; lane: number; lanes: number }

export function positionEvents(events: AgendaEvent[]): PositionedEvent[] {
  const sorted = [...events].sort((a, b) => a.start_minute - b.start_minute || a.end_minute - b.end_minute || a.id.localeCompare(b.id))
  const result: PositionedEvent[] = []
  let group: PositionedEvent[] = []
  let laneEnds: number[] = []
  let groupEnd = -1

  function finishGroup() {
    for (const item of group) item.lanes = laneEnds.length
    result.push(...group)
    group = []
    laneEnds = []
  }

  for (const event of sorted) {
    if (group.length && event.start_minute >= groupEnd) finishGroup()
    let lane = laneEnds.findIndex((end) => end <= event.start_minute)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = event.end_minute
    groupEnd = Math.max(groupEnd, event.end_minute)
    group.push({ event, lane, lanes: 1 })
  }
  finishGroup()
  return result
}

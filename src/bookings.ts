export type Booking = {
  id: string
  room_id: string
  booking_date: string
  start_minute: number
  end_minute: number
  artist_id: string | null
  artist_name: string
  notes: string | null
  series_id: string | null
}
export type RoomOption = { id: string; name: string; active: boolean }

export const bookingColumns = 'id, room_id, booking_date, start_minute, end_minute, artist_id, artist_name, notes, series_id'

export function isBooking(value: unknown): value is Booking {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return typeof row.id === 'string' && typeof row.room_id === 'string' && typeof row.booking_date === 'string'
    && typeof row.start_minute === 'number' && typeof row.end_minute === 'number'
    && (typeof row.artist_id === 'string' || row.artist_id === null) && typeof row.artist_name === 'string'
    && (typeof row.notes === 'string' || row.notes === null) && (typeof row.series_id === 'string' || row.series_id === null)
}

export function isRoomOption(value: unknown): value is RoomOption {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return typeof row.id === 'string' && typeof row.name === 'string' && typeof row.active === 'boolean'
}

export const roomColors = ['#dbeafe', '#dcfce7', '#fef3c7', '#fce7f3', '#ede9fe', '#ffedd5', '#cffafe', '#e2e8f0']
export const roomColor = (rooms: RoomOption[], id: string) => roomColors[Math.max(0, rooms.findIndex((room) => room.id === id)) % roomColors.length]

export const toTime = (minute: number) => `${String(Math.floor((minute % 1440) / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`

export const durationLabel = (start: number, end: number) => {
  const total = end - start
  const hours = Math.floor(total / 60)
  const mins = total % 60
  return `${hours ? `${hours} h` : ''}${hours && mins ? ' ' : ''}${mins ? `${mins} min` : ''}`
}

export type Placed = { booking: Booking; lane: number; lanes: number }

// Reparte reservas superpuestas del mismo día en carriles lado a lado.
export function layoutDay(bookings: Booking[]): Placed[] {
  const sorted = [...bookings].sort((a, b) => a.start_minute - b.start_minute || a.end_minute - b.end_minute || a.id.localeCompare(b.id))
  const result: Placed[] = []
  let cluster: Placed[] = []
  let clusterEnd = -1
  let laneEnds: number[] = []
  const flush = () => { for (const item of cluster) item.lanes = laneEnds.length; result.push(...cluster); cluster = []; laneEnds = []; clusterEnd = -1 }
  for (const booking of sorted) {
    if (cluster.length && booking.start_minute >= clusterEnd) flush()
    let lane = laneEnds.findIndex((end) => end <= booking.start_minute)
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(booking.end_minute) } else laneEnds[lane] = booking.end_minute
    clusterEnd = Math.max(clusterEnd, booking.end_minute)
    cluster.push({ booking, lane, lanes: 1 })
  }
  flush()
  return result
}

export function overlapMessage(code: string | undefined, fallback: string) {
  return code === '23P01' ? 'La sala ya está reservada en ese horario (o en alguna de las repeticiones).' : fallback
}

export type Room = {
  id: string
  name: string
  capacity: number
  description: string | null
  is_recording: boolean
  active: boolean
}
export type DayHours = { weekday: number; opens: string | null; closes: string | null }

export const weekdays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

export const shortTime = (value: string | null) => value?.slice(0, 5) ?? ''

export const closesNextDay = (opens: string | null, closes: string | null) => Boolean(opens && closes && closes < opens)

export function isRoom(value: unknown): value is Room {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return typeof row.id === 'string' && typeof row.name === 'string' && typeof row.capacity === 'number'
    && (typeof row.description === 'string' || row.description === null)
    && typeof row.is_recording === 'boolean' && typeof row.active === 'boolean'
}

export function isDayHours(value: unknown): value is DayHours {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return typeof row.weekday === 'number' && (typeof row.opens === 'string' || row.opens === null) && (typeof row.closes === 'string' || row.closes === null)
}

export type Promotion = { id: string; name: string; monthly_hours: number; price: number }

export const formatPrice = (value: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(value)

export function isPromotion(value: unknown): value is Promotion {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return typeof row.id === 'string' && typeof row.name === 'string' && typeof row.monthly_hours === 'number' && typeof row.price === 'number'
}

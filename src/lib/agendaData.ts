import { supabase } from './supabase'
import type { AgendaEvent } from '../agenda'

export type AgendaVenue = { id: string; name: string }

export async function loadAgenda(start: string, end: string): Promise<{
  events: AgendaEvent[]
  venues: AgendaVenue[]
  error: string
}> {
  const [eventResult, venueResult] = await Promise.all([
    supabase.from('agenda_events')
      .select('id, name, venue_id, start_date, start_minute, end_minute, agenda_slots(id, start_minute, end_minute, show_name)')
      .gte('start_date', start).lt('start_date', end),
    supabase.from('venues').select('id, name').order('name'),
  ])
  if (eventResult.error || venueResult.error) {
    return { events: [], venues: [], error: `No se pudo cargar la agenda: ${(eventResult.error ?? venueResult.error)?.message}` }
  }
  const venuesById = new Map(venueResult.data.map((item) => [item.id, item]))
  if (eventResult.data.some((item) => !venuesById.has(item.venue_id))) {
    return { events: [], venues: [], error: 'No se pudieron cargar los venues de la agenda.' }
  }
  return {
    events: eventResult.data.map((item) => ({ ...item, venues: { name: venuesById.get(item.venue_id)!.name } })),
    venues: venueResult.data,
    error: '',
  }
}

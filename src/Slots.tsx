import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { slotsStyles as s } from './slotsStyles'
import { supabase } from './lib/supabase'
import {
  addDays, formatDate, formatTime, minutes, pixelsPerHour, positionEvents, todayInAgendaZone, weekStart,
  type AgendaEvent, type AgendaSlot,
} from './agenda'

type Venue = { id: string; name: string }
type Editor = { date: string; event: AgendaEvent | null }

export function Slots() {
  const [week, setWeek] = useState(() => weekStart(todayInAgendaZone()))
  const [events, setEvents] = useState<AgendaEvent[]>([])
  const [venues, setVenues] = useState<Venue[]>([])
  const [editing, setEditing] = useState<Editor | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      const [eventResult, venueResult] = await Promise.all([
        supabase.from('agenda_events')
          .select('id, name, venue_id, start_date, start_minute, end_minute, agenda_slots(id, start_minute, end_minute, show_name)')
          .gte('start_date', week).lt('start_date', addDays(week, 7)),
        supabase.from('venues').select('id, name').order('name'),
      ])
      if (!active) return
      setLoading(false)
      if (eventResult.error || venueResult.error) {
        setEvents([])
        setVenues([])
        setError(`No se pudo cargar la agenda: ${(eventResult.error ?? venueResult.error)?.message}`)
        return
      }
      const venuesById = new Map(venueResult.data.map((item) => [item.id, item]))
      if (eventResult.data.some((item) => !venuesById.has(item.venue_id))) {
        setEvents([])
        setVenues([])
        setError('No se pudieron cargar los venues de la agenda.')
        return
      }
      setEvents(eventResult.data.map((item) => ({ ...item, venues: { name: venuesById.get(item.venue_id)!.name } })))
      setVenues(venueResult.data)
    }
    void load()
    return () => { active = false }
  }, [week, reload])

  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index))
  const maxHour = Math.max(24, Math.ceil(Math.max(1440, ...events.map((event) => event.end_minute)) / 60))
  const height = maxHour * pixelsPerHour
  const refresh = () => setReload((value) => value + 1)

  return (
    <>
      <div {...stylex.props(styles.pageHeading)}>
        <div>
          <div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
          <h1 {...stylex.props(styles.pageTitle)}>Slots</h1>
          <p {...stylex.props(styles.pageDescription)}>Organiza eventos y horarios disponibles para shows.</p>
        </div>
      </div>
      {editing && (
        <EventForm key={`${editing.event?.id ?? 'new'}:${editing.date}`} editor={editing} venues={venues}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); refresh() }} />
      )}
      <div {...stylex.props(s.toolbar)}>
        <div {...stylex.props(s.controls)}>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setWeek(addDays(week, -7))}>Semana anterior</button>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setWeek(weekStart(todayInAgendaZone()))}>Hoy</button>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setWeek(addDays(week, 7))}>Semana siguiente</button>
        </div>
        <span {...stylex.props(s.range)}>{formatDate(week, { day: 'numeric', month: 'short' })} – {formatDate(days[6], { day: 'numeric', month: 'short', year: 'numeric' })}</span>
      </div>
      <p {...stylex.props(s.note)}>Hora de Buenos Aires · Gris: disponible · Verde: ocupado · (+1): día siguiente</p>
      {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
      {loading && <div {...stylex.props(s.loading)} role="status">Cargando agenda…</div>}
      {!loading && !error && (
        <div {...stylex.props(s.scroll)} aria-label="Agenda semanal">
          <div {...stylex.props(s.calendar)}>
            <div {...stylex.props(s.header)}>
              <div />
              {days.map((day) => (
                <div {...stylex.props(s.dayHead)} key={day}>
                  <div {...stylex.props(s.dayName)}>{formatDate(day, { weekday: 'long', day: 'numeric', month: 'short' })}</div>
                  <button {...stylex.props(styles.button, styles.secondary, s.dayAdd)} type="button"
                    aria-label={`Crear evento para ${formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}`}
                    onClick={() => setEditing({ date: day, event: null })}>+ Evento</button>
                </div>
              ))}
            </div>
            <div {...stylex.props(s.body)}>
              <div {...stylex.props(s.times)} style={{ height }}>
                {Array.from({ length: maxHour }, (_, hour) => (
                  <span {...stylex.props(s.hour)} key={hour} style={{ top: hour * pixelsPerHour }}>{formatTime(hour * 60)}</span>
                ))}
              </div>
              {days.map((day) => (
                <div {...stylex.props(s.day)} key={day} style={{ height }}>
                  {positionEvents(events.filter((event) => event.start_date === day)).map(({ event, lane, lanes }) => (
                    <button {...stylex.props(s.event)} type="button" key={event.id}
                      style={{
                        top: event.start_minute * pixelsPerHour / 60,
                        height: (event.end_minute - event.start_minute) * pixelsPerHour / 60,
                        left: `${lane * 100 / lanes}%`, width: `${100 / lanes}%`,
                      }}
                      aria-label={`${event.name}, ${event.venues.name}, ${formatTime(event.start_minute)} a ${formatTime(event.end_minute)}. Editar evento`}
                      title={`${event.name} · ${event.venues.name} · ${formatTime(event.start_minute)}–${formatTime(event.end_minute)}`}
                      onClick={() => setEditing({ date: day, event })}>
                      {event.agenda_slots.map((slot) => (
                        <span {...stylex.props(s.slot, Boolean(slot.show_name) && s.occupied)} key={slot.id}
                          style={{
                            top: (slot.start_minute - event.start_minute) * pixelsPerHour / 60,
                            height: (slot.end_minute - slot.start_minute) * pixelsPerHour / 60,
                          }}
                          title={`${formatTime(slot.start_minute)}–${formatTime(slot.end_minute)} · ${slot.show_name ?? 'Disponible'}`}>
                          {slot.show_name ?? 'Disponible'} · {event.name} · {event.venues.name}
                        </span>
                      ))}
                      {!event.agenda_slots.some((slot) => slot.start_minute === event.start_minute) &&
                        <span {...stylex.props(s.eventTitle)}>{event.name} · {event.venues.name}</span>}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

type SlotDraft = { key: string; id: string | null; start: string; startNext: boolean; end: string; endNext: boolean; showName: string | null }

function draftSlot(slot: AgendaSlot): SlotDraft {
  return {
    key: slot.id, id: slot.id, start: formatTime(slot.start_minute).slice(0, 5), startNext: slot.start_minute >= 1440,
    end: formatTime(slot.end_minute).slice(0, 5), endNext: slot.end_minute >= 1440, showName: slot.show_name,
  }
}

function EventForm({ editor, venues, onClose, onSaved }: {
  editor: Editor; venues: Venue[]; onClose: () => void; onSaved: () => void
}) {
  const event = editor.event
  const [name, setName] = useState(event?.name ?? '')
  const [venue, setVenue] = useState(event?.venue_id ?? '')
  const [date, setDate] = useState(editor.date)
  const [start, setStart] = useState(event ? formatTime(event.start_minute).slice(0, 5) : '20:00')
  const [end, setEnd] = useState(event ? formatTime(event.end_minute).slice(0, 5) : '23:00')
  const [endNext, setEndNext] = useState(event ? event.end_minute >= 1440 : false)
  const [slots, setSlots] = useState<SlotDraft[]>(() => event?.agenda_slots.map(draftSlot) ?? [])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function updateSlot(key: string, changes: Partial<SlotDraft>) {
    setSlots((current) => current.map((slot) => slot.key === key ? { ...slot, ...changes } : slot))
  }

  async function save(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault()
    const startMinute = minutes(start, false)
    const endMinute = minutes(end, endNext)
    const slotValues = slots.map((slot) => ({
      id: slot.id, start_minute: minutes(slot.start, slot.startNext), end_minute: minutes(slot.end, slot.endNext),
    })).sort((a, b) => a.start_minute - b.start_minute)
    if (!name.trim() || !venue || !date || !Number.isFinite(startMinute) || !Number.isFinite(endMinute) ||
      endMinute <= startMinute) {
      setError('Completa los datos y elige un horario válido, que termine como máximo al día siguiente.')
      return
    }
    let previousEnd = startMinute
    for (const slot of slotValues) {
      if (!Number.isFinite(slot.start_minute) || !Number.isFinite(slot.end_minute) ||
        slot.start_minute < previousEnd || slot.end_minute <= slot.start_minute || slot.end_minute > endMinute) {
        setError('Los slots deben estar dentro del evento y no superponerse.')
        return
      }
      previousEnd = slot.end_minute
    }
    setBusy(true)
    setError('')
    const result = await supabase.rpc('save_agenda_event', {
      p_id: event?.id ?? null, p_name: name.trim(), p_venue_id: venue, p_start_date: date,
      p_start_minute: startMinute, p_end_minute: endMinute, p_slots: slotValues,
    })
    if (result.error) {
      setError(`No se pudo guardar el evento: ${result.error.message}`)
      setBusy(false)
      return
    }
    onSaved()
  }

  async function remove() {
    if (!event || !window.confirm(`¿Eliminar el evento "${event.name}" y sus slots?`)) return
    setBusy(true)
    setError('')
    const result = await supabase.rpc('delete_agenda_event', { p_id: event.id })
    if (result.error) {
      setError(`No se pudo eliminar el evento: ${result.error.message}`)
      setBusy(false)
      return
    }
    onSaved()
  }

  return (
    <form {...stylex.props(styles.boxed, s.form)} onSubmit={save}>
      <div {...stylex.props(styles.boxedHeading, styles.boxedGroupHeading)}>{event ? 'Editar evento' : 'Nuevo evento'}</div>
      <div {...stylex.props(s.formBody)}>
        <label {...stylex.props(s.field)}>Nombre del evento
          <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label {...stylex.props(s.field)}>Venue
          <select {...stylex.props(s.select)} required value={venue} onChange={(e) => setVenue(e.target.value)}>
            <option value="">Selecciona un venue</option>
            {venues.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
          {!venues.length && <span {...stylex.props(s.hint)}>Primero crea un venue.</span>}
        </label>
        <label {...stylex.props(s.field)}>Fecha de inicio
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <div />
        <label {...stylex.props(s.field)}>Inicio del evento
          <input type="time" required value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <div {...stylex.props(s.timeFields)}>
          <label {...stylex.props(s.field)}>Fin del evento
            <input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <label {...stylex.props(s.field)}>Día de fin
            <select {...stylex.props(s.select)} value={endNext ? 'next' : 'same'} onChange={(e) => setEndNext(e.target.value === 'next')}>
              <option value="same">Mismo día</option><option value="next">Día siguiente</option>
            </select>
          </label>
        </div>
        <div {...stylex.props(s.full)}>
          <div {...stylex.props(s.slotsHeading)}>
            <strong>Slots</strong>
            <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setSlots((current) => [...current, {
              key: crypto.randomUUID(), id: null, start, startNext: false, end, endNext, showName: null,
            }])}>Agregar slot</button>
          </div>
          <p {...stylex.props(s.hint)}>Define cada horario dentro del evento; no pueden superponerse.</p>
        </div>
        <div {...stylex.props(s.slotList, s.full)}>
          {slots.map((slot, index) => (
            <div {...stylex.props(s.slotRow)} key={slot.key}>
              <div {...stylex.props(s.timeFields)}>
                <label {...stylex.props(s.field)}>Inicio slot {index + 1}
                  <input type="time" required disabled={Boolean(slot.showName)} value={slot.start} onChange={(e) => updateSlot(slot.key, { start: e.target.value })} />
                </label>
                <label {...stylex.props(s.field)}>Día de inicio
                  <select {...stylex.props(s.select)} disabled={Boolean(slot.showName)} value={slot.startNext ? 'next' : 'same'} onChange={(e) => updateSlot(slot.key, { startNext: e.target.value === 'next' })}>
                    <option value="same">Mismo día</option><option value="next">Día siguiente</option>
                  </select>
                </label>
              </div>
              <div {...stylex.props(s.timeFields)}>
                <label {...stylex.props(s.field)}>Fin slot {index + 1}
                  <input type="time" required disabled={Boolean(slot.showName)} value={slot.end} onChange={(e) => updateSlot(slot.key, { end: e.target.value })} />
                </label>
                <label {...stylex.props(s.field)}>Día de fin
                  <select {...stylex.props(s.select)} disabled={Boolean(slot.showName)} value={slot.endNext ? 'next' : 'same'} onChange={(e) => updateSlot(slot.key, { endNext: e.target.value === 'next' })}>
                    <option value="same">Mismo día</option><option value="next">Día siguiente</option>
                  </select>
                </label>
              </div>
              {slot.showName ? <span>Ocupado: {slot.showName}</span> : (
                <button {...stylex.props(styles.button, styles.secondary)} type="button" aria-label={`Eliminar slot ${index + 1}`}
                  onClick={() => setSlots((current) => current.filter((item) => item.key !== slot.key))}>Quitar</button>
              )}
            </div>
          ))}
        </div>
      </div>
      {error && <div {...stylex.props(s.error)} role="alert">{error}</div>}
      <div {...stylex.props(s.formActions)}>
        <div>{event && <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => void remove()}>Eliminar evento</button>}</div>
        <div {...stylex.props(s.controls)}>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
          <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy || !venues.length}>{busy ? 'Guardando…' : 'Guardar evento'}</button>
        </div>
      </div>
    </form>
  )
}

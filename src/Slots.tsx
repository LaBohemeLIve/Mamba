import { useEffect, useRef, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { slotsStyles as s } from './slotsStyles'
import { supabase } from './lib/supabase'
import { Modal } from './Modal'
import { EventActionModal, EventMenu, type EventAction } from './EventActions'
import { SlotActionModal } from './SlotActions'
import { SortableSlots } from './SortableSlots'
import {
  addDays, formatDate, formatTime, groupEvents, inferEnd, inferSlot, minutes, occupiedRange, reorderSlots, todayInAgendaZone, weekStart,
  type AgendaEvent, type AgendaSlot,
} from './agenda'

type Venue = { id: string; name: string }
type Editor = { date: string; event: AgendaEvent | null }

function ShowRuler({ start, end }: { start: number; end: number }) {
  const ticks = [start]
  for (let hour = Math.ceil(start / 60) * 60; hour < end; hour += 60) {
    if (hour - start >= 30 && end - hour >= 30) ticks.push(hour)
  }
  ticks.push(end)
  return (
    <div {...stylex.props(s.rulerScroll)} aria-label={`Horario de shows: ${formatTime(start)} a ${formatTime(end)}`}>
      <div {...stylex.props(s.ruler)} style={{ minWidth: Math.max(320, (end - start) * 80 / 60) }}>
        {ticks.map((tick, index) => (
          <span {...stylex.props(s.tick)} key={tick}
            style={{ left: `${(tick - start) / (end - start) * 100}%`, transform: index === 0 ? 'none' : index === ticks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}>
            {formatTime(tick)}
          </span>
        ))}
      </div>
    </div>
  )
}

export function Slots() {
  const [week, setWeek] = useState(() => weekStart(todayInAgendaZone()))
  const [events, setEvents] = useState<AgendaEvent[]>([])
  const [venues, setVenues] = useState<Venue[]>([])
  const [editing, setEditing] = useState<Editor | null>(null)
  const [action, setAction] = useState<{ event: AgendaEvent; type: EventAction } | null>(null)
  const [slotAction, setSlotAction] = useState<{ slot: AgendaSlot; type: 'add' | 'edit' | 'clear' | 'delete' } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [reordering, setReordering] = useState(false)
  const [reorderError, setReorderError] = useState('')
  const [reorderStatus, setReorderStatus] = useState('')
  const focusSlot = useRef<string | null>(null)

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

  useEffect(() => {
    if (loading || !focusSlot.current) return
    const handle = document.querySelector<HTMLButtonElement>(`[data-slot-id="${CSS.escape(focusSlot.current)}"] button`)
    focusSlot.current = null
    handle?.focus()
  }, [events, loading])

  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index))
  const refresh = () => setReload((value) => value + 1)

  async function reorder(event: AgendaEvent, sourceId: string, targetId: string) {
    if (reordering || sourceId === targetId) return
    const next = reorderSlots(event.agenda_slots, sourceId, targetId)
    if (!next.some((slot) => slot.id === sourceId) || !next.some((slot) => slot.id === targetId)) return
    setReordering(true)
    setReorderError('')
    setReorderStatus('')
    const { error: failure } = await supabase.rpc('reorder_agenda_slots', {
      p_event_id: event.id,
      p_expected: event.agenda_slots.map((slot) => ({ id: slot.id, start_minute: slot.start_minute, end_minute: slot.end_minute })),
      p_order: next.map((slot) => slot.id),
    })
    if (failure) setReorderError(`No se pudieron reordenar los slots: ${failure.message}`)
    else {
      focusSlot.current = sourceId
      setReorderStatus(`Slots de ${event.name} reordenados.`)
    }
    setReordering(false)
    refresh()
  }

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
          onSaved={() => { setEditing(null); refresh() }}
          onDelete={(event) => { setEditing(null); setAction({ event, type: 'delete' }) }} />
      )}
      {action && <EventActionModal event={action.event} action={action.type}
        onClose={() => setAction(null)}
        onDone={(date) => { setAction(null); if (date) setWeek(weekStart(date)); refresh() }} />}
      {slotAction && <SlotActionModal slot={slotAction.slot} action={slotAction.type}
        onClose={() => setSlotAction(null)} onDone={() => { setSlotAction(null); refresh() }} />}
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
      {reorderError && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{reorderError}</div>}
      <div {...stylex.props(styles.srOnly)} role="status">{reordering ? 'Guardando orden de slots…' : reorderStatus}</div>
      {loading && <div {...stylex.props(s.loading)} role="status">Cargando agenda…</div>}
      {!loading && !error && (
        <section {...stylex.props(s.agenda)} aria-label="Agenda semanal">
          {days.map((day) => {
            const dayEvents = events.filter((event) => event.start_date === day)
            const range = occupiedRange(dayEvents)
            return (
              <section {...stylex.props(s.day)} key={day} aria-label={formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}>
                <div {...stylex.props(s.dayHead)}>
                  <div>
                    <h2 {...stylex.props(s.dayName)}>{formatDate(day, { weekday: 'long' })}</h2>
                    <div {...stylex.props(s.dayDate)}>{formatDate(day, { day: 'numeric', month: 'long' })}</div>
                  </div>
                  <button {...stylex.props(styles.button, styles.secondary, s.dayAdd)} type="button"
                    aria-label={`Crear evento para ${formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}`}
                    onClick={() => setEditing({ date: day, event: null })}>+ Evento</button>
                </div>
                <div {...stylex.props(s.dayContent)}>
                  {!dayEvents.length && <div {...stylex.props(s.available)}>Disponible</div>}
                  {range && <>
                    <div {...stylex.props(s.dayRange)}>Horario de shows</div>
                    <ShowRuler start={range.start} end={range.end} />
                  </>}
                  {groupEvents(dayEvents).map((group) => (
                    <div {...stylex.props(s.eventGroup)} key={group[0].id}>
                      {group.map((event) => (
                        <article {...stylex.props(s.event)} key={event.id}>
                          <span {...stylex.props(s.eventHeader)}>
                            <button {...stylex.props(s.eventEdit)} type="button"
                              aria-label={`${event.name}, ${event.venues.name}, ${formatTime(event.start_minute)} a ${formatTime(event.end_minute)}. Editar evento`}
                              onClick={() => setEditing({ date: day, event })}>
                              <span {...stylex.props(s.eventTitle)}>{event.name}</span>
                              <span {...stylex.props(s.eventMeta)}>{event.venues.name} · {formatTime(event.start_minute)} – {formatTime(event.end_minute)}</span>
                            </button>
                            <EventMenu event={event} onSelect={(type) => setAction({ event, type })} />
                          </span>
                          <SortableSlots event={event} busy={reordering} onReorder={(item, source, target) => void reorder(item, source, target)}
                            onAction={(slot, type) => setSlotAction({ slot, type })} />
                        </article>
                      ))}
                    </div>
                  ))}
                </div>
              </section>
            )
          })}
        </section>
      )}
    </>
  )
}

type SlotDraft = { key: string; id: string | null; start: string; end: string; showName: string | null; original: AgendaSlot | null }

function draftSlot(slot: AgendaSlot): SlotDraft {
  return {
    key: slot.id, id: slot.id, start: formatTime(slot.start_minute).slice(0, 5),
    end: formatTime(slot.end_minute).slice(0, 5), showName: slot.show_name, original: slot,
  }
}

function EventForm({ editor, venues, onClose, onSaved, onDelete }: {
  editor: Editor; venues: Venue[]; onClose: () => void; onSaved: () => void; onDelete: (event: AgendaEvent) => void
}) {
  const event = editor.event
  const [name, setName] = useState(event?.name ?? '')
  const [venue, setVenue] = useState(event?.venue_id ?? '')
  const [date, setDate] = useState(editor.date)
  const [start, setStart] = useState(event ? formatTime(event.start_minute).slice(0, 5) : '20:00')
  const [end, setEnd] = useState(event ? formatTime(event.end_minute).slice(0, 5) : '23:00')
  const [slots, setSlots] = useState<SlotDraft[]>(() => event?.agenda_slots.map(draftSlot) ?? [])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function updateSlot(key: string, changes: Partial<SlotDraft>) {
    setSlots((current) => current.map((slot) => slot.key === key ? { ...slot, ...changes } : slot))
  }

  async function save(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault()
    const startMinute = minutes(start, false)
    const sameEventTimes = event && startMinute === event.start_minute && end === formatTime(event.end_minute).slice(0, 5)
    const endMinute = sameEventTimes ? event.end_minute : inferEnd(startMinute, end)
    const slotValues = slots.map((slot) => {
      const unchanged = slot.original && sameEventTimes &&
        slot.start === formatTime(slot.original.start_minute).slice(0, 5) &&
        slot.end === formatTime(slot.original.end_minute).slice(0, 5)
      const time = unchanged ? { start: slot.original!.start_minute, end: slot.original!.end_minute } : inferSlot(slot.start, slot.end, startMinute)
      return { id: slot.id, start_minute: time.start, end_minute: time.end }
    }).sort((a, b) => a.start_minute - b.start_minute)
    if (!name.trim() || !venue || !date || !Number.isFinite(startMinute) || !Number.isFinite(endMinute) ||
      endMinute <= startMinute) {
      setError('Completa los datos y elige horarios de inicio y fin diferentes.')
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

  return (
    <Modal title={event ? 'Editar evento' : 'Nuevo evento'} onClose={onClose} busy={busy}>
    <form onSubmit={save}>
      <div {...stylex.props(s.formBody)}>
        <label {...stylex.props(s.field)}>Nombre del evento
          <input autoFocus required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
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
        <label {...stylex.props(s.field)}>Fin del evento
          <input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <p {...stylex.props(s.hint, s.full)}>Si el fin es anterior al inicio, corresponde al día siguiente.</p>
        <div {...stylex.props(s.full)}>
          <div {...stylex.props(s.slotsHeading)}>
            <strong>Slots</strong>
            <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setSlots((current) => [...current, {
              key: crypto.randomUUID(), id: null, start, end, showName: null, original: null,
            }])}>Agregar slot</button>
          </div>
          <p {...stylex.props(s.hint)}>Define cada horario dentro del evento; no pueden superponerse.</p>
        </div>
        <div {...stylex.props(s.slotList, s.full)}>
          {slots.map((slot, index) => (
            <div {...stylex.props(s.slotRow)} key={slot.key}>
              <label {...stylex.props(s.field)}>Inicio slot {index + 1}
                  <input type="time" required disabled={Boolean(slot.showName)} value={slot.start} onChange={(e) => updateSlot(slot.key, { start: e.target.value })} />
              </label>
              <label {...stylex.props(s.field)}>Fin slot {index + 1}
                  <input type="time" required disabled={Boolean(slot.showName)} value={slot.end} onChange={(e) => updateSlot(slot.key, { end: e.target.value })} />
              </label>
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
        <div>{event && <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => onDelete(event)}>Eliminar evento</button>}</div>
        <div {...stylex.props(s.controls)}>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
          <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy || !venues.length}>{busy ? 'Guardando…' : 'Guardar evento'}</button>
        </div>
      </div>
    </form>
    </Modal>
  )
}

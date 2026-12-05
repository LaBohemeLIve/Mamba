import { useEffect, useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { calendarStyles as c } from './calendarStyles'
import {
  addDays, calendarRange, formatDate, formatTime, shiftCalendarDate, todayInAgendaZone,
  type AgendaEvent, type CalendarView,
} from './agenda'
import { loadAgenda } from './lib/agendaData'

const views: { id: CalendarView; label: string }[] = [
  { id: 'month', label: 'Mensual' },
  { id: 'week', label: 'Semanal' },
  { id: 'day', label: 'Diaria' },
]

function CalendarEvent({ event }: { event: AgendaEvent }) {
  const slots = [...event.agenda_slots].sort((a, b) => a.start_minute - b.start_minute)
  return <article {...stylex.props(c.event)}>
    <h4 {...stylex.props(c.eventTitle)}>{event.name}</h4>
    <div {...stylex.props(c.eventMeta)}>{event.venues.name}</div>
    <div {...stylex.props(c.eventMeta)}>{formatTime(event.start_minute)} – {formatTime(event.end_minute)}</div>
    <div {...stylex.props(c.slots)}>
      {slots.map((slot) => <div {...stylex.props(c.slot, slot.show_name !== null && c.occupied)} key={slot.id}>
        <strong>{slot.show_name ?? 'Disponible'}</strong>
        <span>{formatTime(slot.start_minute)} – {formatTime(slot.end_minute)}</span>
      </div>)}
      {!slots.length && <span {...stylex.props(c.emptySlots)}>Sin slots</span>}
    </div>
  </article>
}

export function HomeCalendar() {
  const [date, setDate] = useState(todayInAgendaZone)
  const [view, setView] = useState<CalendarView>('month')
  const [events, setEvents] = useState<AgendaEvent[]>([])
  const [loadedRange, setLoadedRange] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const { start, end } = calendarRange(date, view)
  const rangeKey = `${start}:${end}`
  const today = todayInAgendaZone()

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      const result = await loadAgenda(start, end)
      if (!active) return
      setLoading(false)
      if (result.error) {
        setError(result.error)
        return
      }
      setEvents(result.events)
      setLoadedRange(`${start}:${end}`)
    }
    void load()
    return () => { active = false }
  }, [start, end, reload])

  const days: string[] = []
  for (let day = start; day < end; day = addDays(day, 1)) days.push(day)
  const title = view === 'month'
    ? formatDate(date, { month: 'long', year: 'numeric' })
    : view === 'week'
      ? `${formatDate(start, { day: 'numeric', month: 'short' })} – ${formatDate(addDays(end, -1), { day: 'numeric', month: 'short', year: 'numeric' })}`
      : formatDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const hasCurrentRange = loadedRange === rangeKey

  return <section {...stylex.props(c.calendar)} aria-labelledby="home-calendar-title">
    <div {...stylex.props(c.heading)}>
      <div>
        <h2 {...stylex.props(c.title)} id="home-calendar-title">Calendario</h2>
        <p {...stylex.props(c.subtitle)}>Eventos y slots · Hora de Buenos Aires</p>
      </div>
      <div {...stylex.props(c.viewControls)} role="group" aria-label="Vista del calendario">
        {views.map((item) => <button {...stylex.props(c.viewButton, view === item.id && c.viewSelected)}
          key={item.id} type="button" aria-pressed={view === item.id} onClick={() => setView(item.id)}>{item.label}</button>)}
      </div>
    </div>
    <div {...stylex.props(c.toolbar)}>
      <div {...stylex.props(c.navigation)}>
        <button {...stylex.props(styles.button, styles.secondary, c.navButton)} type="button" aria-label="Período anterior"
          onClick={() => setDate((current) => shiftCalendarDate(current, view, -1))}>‹</button>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setDate(todayInAgendaZone())}>Hoy</button>
        <button {...stylex.props(styles.button, styles.secondary, c.navButton)} type="button" aria-label="Período siguiente"
          onClick={() => setDate((current) => shiftCalendarDate(current, view, 1))}>›</button>
      </div>
      <h3 {...stylex.props(c.range)} aria-live="polite">{title}</h3>
    </div>
    <p {...stylex.props(c.note)}>Los eventos se muestran en su fecha de inicio. (+1) indica horarios del día siguiente.</p>
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">
      {error} {hasCurrentRange && 'Los datos mostrados pueden estar desactualizados.'}{' '}
      <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setReload((value) => value + 1)}>Reintentar</button>
    </div>}
    {!hasCurrentRange && !error && <div {...stylex.props(c.loading)} role="status">Cargando calendario…</div>}
    {hasCurrentRange && <div {...stylex.props(c.scroll)} aria-busy={loading}>
      <div {...stylex.props(c.grid, view === 'month' && c.monthGrid, view === 'week' && c.weekGrid, view === 'day' && c.dayGrid)}>
        {view === 'month' && days.slice(0, 7).map((day) => <div {...stylex.props(c.weekday)} key={day}>
          {formatDate(day, { weekday: 'short' })}
        </div>)}
        {days.map((day) => {
          const dayEvents = events.filter((event) => event.start_date === day)
            .sort((a, b) => a.start_minute - b.start_minute || a.id.localeCompare(b.id))
          return <section {...stylex.props(c.day, view === 'month' && !day.startsWith(date.slice(0, 7)) && c.outsideMonth)}
            key={day} aria-label={formatDate(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
            <button {...stylex.props(c.dayHeading, day === today && c.today)} type="button"
              aria-label={`Ver ${formatDate(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} en vista diaria`}
              onClick={() => { setDate(day); setView('day') }}>
              {view === 'month' ? formatDate(day, { day: 'numeric' }) : formatDate(day, { weekday: 'short', day: 'numeric', month: 'short' })}
            </button>
            <div {...stylex.props(c.dayEvents)}>
              {dayEvents.map((event) => <CalendarEvent event={event} key={event.id} />)}
              {!dayEvents.length && view !== 'month' && <span {...stylex.props(c.emptyDay)}>Sin eventos</span>}
            </div>
          </section>
        })}
      </div>
    </div>}
  </section>
}

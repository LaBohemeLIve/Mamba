import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { calendarStyles as c } from './calendarStyles'
import { bookingStyles as b } from './bookingsStyles'
import { venueStyles as v } from './venuesStyles'
import { ActionMenu } from './EventActions'
import { BookingForm, CancelBooking, MoveForm, RepeatForm } from './BookingForms'
import { supabase } from './lib/supabase'
import { addDays, calendarRange, formatDate, formatTime, shiftCalendarDate, todayInAgendaZone, type CalendarView } from './agenda'
import { bookingColumns, durationLabel, isBooking, isRoomOption, layoutDay, roomColor, toTime, type Booking, type RoomOption } from './bookings'

const views: { id: CalendarView; label: string }[] = [{ id: 'month', label: 'Mensual' }, { id: 'week', label: 'Semanal' }, { id: 'day', label: 'Diaria' }]
const hourHeight = 48
type Dialog =
  | { kind: 'form'; mode: 'new' | 'edit' | 'duplicate'; booking: Booking | null; date: string; start: number }
  | { kind: 'move' | 'repeat' | 'cancel'; booking: Booking }

type BookingAction = 'edit' | 'move' | 'duplicate' | 'repeat' | 'cancel'
const bookingActions = [
  { value: 'edit' as const, label: 'Editar', icon: 'M4 20h4l11-11-4-4L4 16v4ZM13 7l4 4' },
  { value: 'move' as const, label: 'Mover de día u hora', icon: 'M8 3v4m8-4v4M4 9h16M5 5h14v16H5zM9 15h6m-2-2 2 2-2 2' },
  { value: 'duplicate' as const, label: 'Duplicar', icon: 'M8 8h12v12H8zM4 16V4h12' },
  { value: 'repeat' as const, label: 'Repetir semanalmente', icon: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3' },
  { value: 'cancel' as const, label: 'Cancelar reserva', icon: 'M4 7h16M10 3h4m-8 4 1 13h10l1-13M10 11v5m4-5v5', danger: true, separator: true },
]

export function Bookings() {
  const [date, setDate] = useState(todayInAgendaZone)
  const [view, setView] = useState<CalendarView>('week')
  const [roomFilter, setRoomFilter] = useState('all')
  const [rooms, setRooms] = useState<RoomOption[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loadedRange, setLoadedRange] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [reload, setReload] = useState(0)
  const { start, end } = calendarRange(date, view)
  const rangeKey = `${start}:${end}`
  const today = todayInAgendaZone()

  useEffect(() => {
    let active = true
    void supabase.from('rehearsal_rooms').select('id, name, active').order('name').then(({ data, error: failure }) => {
      if (!active) return
      if (failure) setError(`No se pudieron cargar las salas: ${failure.message}`)
      else if (!data || !data.every(isRoomOption)) setError('El servidor devolvió datos de salas inválidos.')
      else setRooms(data)
    })
    return () => { active = false }
  }, [reload])

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      const { data, error: failure } = await supabase.from('room_bookings').select(bookingColumns).eq('status', 'active')
        .gte('booking_date', start).lt('booking_date', end).order('start_minute').limit(2000)
      if (!active) return
      setLoading(false)
      if (failure) { setError(`No se pudieron cargar las reservas: ${failure.message}`); return }
      if (!data || !data.every(isBooking)) { setError('El servidor devolvió datos de reservas inválidos.'); return }
      setError(''); setBookings(data); setLoadedRange(`${start}:${end}`)
    }
    void load()
    return () => { active = false }
  }, [start, end, reload])

  const visible = useMemo(() => bookings.filter((item) => roomFilter === 'all' || item.room_id === roomFilter), [bookings, roomFilter])
  const roomName = (id: string) => rooms.find((room) => room.id === id)?.name ?? 'Sala'
  const days: string[] = []
  for (let day = start; day < end; day = addDays(day, 1)) days.push(day)
  const gridDays = view === 'month' ? [] : days
  const gridStart = Math.min(600, ...visible.map((item) => Math.floor(item.start_minute / 60) * 60))
  const gridEnd = Math.max(1440, ...visible.map((item) => Math.ceil(item.end_minute / 60) * 60))
  const hoursList = Array.from({ length: (gridEnd - gridStart) / 60 }, (_, index) => gridStart + index * 60)
  const hasCurrentRange = loadedRange === rangeKey
  const title = view === 'month'
    ? formatDate(date, { month: 'long', year: 'numeric' })
    : view === 'week'
      ? `${formatDate(start, { day: 'numeric', month: 'short' })} – ${formatDate(addDays(end, -1), { day: 'numeric', month: 'short', year: 'numeric' })}`
      : formatDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const defaultStart = 1080

  function select(booking: Booking, action: BookingAction) {
    setNotice('')
    if (action === 'edit' || action === 'duplicate') setDialog({ kind: 'form', mode: action, booking, date: booking.booking_date, start: booking.start_minute })
    else setDialog({ kind: action, booking })
  }
  const done = (message: string) => { setDialog(null); setNotice(message); setReload((value) => value + 1) }
  const openNew = (day: string, minute: number) => { setNotice(''); setDialog({ kind: 'form', mode: 'new', booking: null, date: day, start: Math.min(minute, 1439) }) }

  const menu = (booking: Booking) => <div {...stylex.props(b.blockMenu)} onClick={(event) => event.stopPropagation()}>
    <ActionMenu label={`Opciones de la reserva de ${booking.artist_name}`} actions={bookingActions} onSelect={(action) => select(booking, action)} />
  </div>

  const block = ({ booking, lane, lanes }: ReturnType<typeof layoutDay>[number]) => {
    const props = stylex.props(b.block)
    const style: CSSProperties = {
      ...props.style, top: (booking.start_minute - gridStart) / 60 * hourHeight, height: (booking.end_minute - booking.start_minute) / 60 * hourHeight - 2,
      left: `calc(${lane / lanes * 100}% + 1px)`, width: `calc(${100 / lanes}% - 3px)`, backgroundColor: roomColor(rooms, booking.room_id),
    }
    return <div className={props.className} style={style} key={booking.id} role="button" tabIndex={0}
      aria-label={`Reserva de ${booking.artist_name}, ${roomName(booking.room_id)}, ${toTime(booking.start_minute)} a ${toTime(booking.end_minute)}`}
      onClick={(event) => { event.stopPropagation(); select(booking, 'edit') }}
      onKeyDown={(event) => { if (event.key === 'Enter' && event.target === event.currentTarget) select(booking, 'edit') }}>
      <div {...stylex.props(b.blockTitle)}>{booking.artist_name}</div>
      <div {...stylex.props(b.blockMeta)}>{roomName(booking.room_id)}</div>
      <div {...stylex.props(b.blockMeta)}>{formatTime(booking.start_minute)} – {formatTime(booking.end_minute)} · {durationLabel(booking.start_minute, booking.end_minute)}</div>
      {menu(booking)}
    </div>
  }

  const gridVars = { '--days': Math.max(gridDays.length, 1), '--min-width': `${56 + gridDays.length * (view === 'day' ? 240 : 120)}px`, '--hour-height': `${hourHeight}px` } as CSSProperties

  return <>
    <div {...stylex.props(styles.pageHeading)}><div><div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
      <h1 {...stylex.props(styles.pageTitle)}>Reservas</h1>
      <p {...stylex.props(styles.pageDescription)}>Turnos de las salas de ensayo · Hora de Buenos Aires</p></div></div>
    {dialog?.kind === 'form' && <BookingForm mode={dialog.mode} booking={dialog.booking} rooms={rooms} onClose={() => setDialog(null)} onSaved={done}
      defaults={{ date: dialog.date, start: dialog.start, roomId: roomFilter !== 'all' ? roomFilter : rooms.find((room) => room.active)?.id ?? '' }} />}
    {dialog?.kind === 'move' && <MoveForm booking={dialog.booking} rooms={rooms} onClose={() => setDialog(null)} onSaved={done} />}
    {dialog?.kind === 'repeat' && <RepeatForm booking={dialog.booking} onClose={() => setDialog(null)} onSaved={done} />}
    {dialog?.kind === 'cancel' && <CancelBooking booking={dialog.booking} onClose={() => setDialog(null)} onSaved={done} />}
    <section {...stylex.props(c.calendar)} aria-label="Calendario de reservas">
      <div {...stylex.props(c.heading)}>
        <div {...stylex.props(b.filters)}>
          <select {...stylex.props(b.roomSelect)} aria-label="Filtrar por sala" value={roomFilter} onChange={(event) => setRoomFilter(event.target.value)}>
            <option value="all">Todas las salas</option>
            {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}{room.active ? '' : ' (inactiva)'}</option>)}
          </select>
          <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={!rooms.some((room) => room.active)}
            onClick={() => openNew(date < today ? today : date, defaultStart)}>Nueva reserva</button>
        </div>
        <div {...stylex.props(c.viewControls)} role="group" aria-label="Vista del calendario">
          {views.map((item) => <button {...stylex.props(c.viewButton, view === item.id && c.viewSelected)}
            key={item.id} type="button" aria-pressed={view === item.id} onClick={() => setView(item.id)}>{item.label}</button>)}
        </div>
      </div>
      <div {...stylex.props(c.toolbar)}>
        <div {...stylex.props(c.navigation)}>
          <button {...stylex.props(styles.button, styles.secondary, c.navButton)} type="button" aria-label="Período anterior" onClick={() => setDate((current) => shiftCalendarDate(current, view, -1))}>‹</button>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setDate(todayInAgendaZone())}>Hoy</button>
          <button {...stylex.props(styles.button, styles.secondary, c.navButton)} type="button" aria-label="Período siguiente" onClick={() => setDate((current) => shiftCalendarDate(current, view, 1))}>›</button>
        </div>
        <h3 {...stylex.props(c.range)} aria-live="polite">{title}</h3>
      </div>
      <p {...stylex.props(c.note)}>Haz clic en un horario libre para reservar. Las reservas que terminan después de medianoche se muestran en su día de inicio.</p>
      {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}{' '}
        <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setReload((value) => value + 1)}>Reintentar</button></div>}
      {notice && <div {...stylex.props(styles.flash)} role="status">{notice}</div>}
      {!hasCurrentRange && !error && <div {...stylex.props(c.loading)} role="status">Cargando reservas…</div>}
      {hasCurrentRange && <div {...stylex.props(c.scroll)} aria-busy={loading}>
        {view === 'month'
          ? <div {...stylex.props(c.grid, c.monthGrid)}>
            {days.slice(0, 7).map((day) => <div {...stylex.props(c.weekday)} key={day}>{formatDate(day, { weekday: 'short' })}</div>)}
            {days.map((day) => <section {...stylex.props(b.monthDay, !day.startsWith(date.slice(0, 7)) && c.outsideMonth)} key={day}
              aria-label={formatDate(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
              <div {...stylex.props(v.toolbar)} style={{ marginBottom: 0 }}>
                <button {...stylex.props(c.dayHeading, day === today && c.today)} type="button" onClick={() => { setDate(day); setView('day') }}>{formatDate(day, { day: 'numeric' })}</button>
                <button {...stylex.props(c.dayHeading)} type="button" aria-label={`Nueva reserva el ${formatDate(day, { day: 'numeric', month: 'long' })}`} onClick={() => openNew(day, defaultStart)}>+</button>
              </div>
              <div {...stylex.props(b.monthList)}>
                {visible.filter((item) => item.booking_date === day).sort((x, y) => x.start_minute - y.start_minute).map((item) => <div key={item.id} style={{ position: 'relative' }}>
                  <button {...stylex.props(b.monthChip)} type="button" style={{ backgroundColor: roomColor(rooms, item.room_id), paddingRight: 28 }}
                    title={`${item.artist_name} · ${roomName(item.room_id)}`} onClick={() => select(item, 'edit')}>
                    <span {...stylex.props(b.chipText)}>{toTime(item.start_minute)} {item.artist_name}</span>
                  </button>{menu(item)}
                </div>)}
              </div>
            </section>)}
          </div>
          : <div {...stylex.props(b.timeGrid)} style={gridVars}>
            <div {...stylex.props(b.headCell)} />
            {gridDays.map((day) => <div {...stylex.props(b.headCell, day === today && b.headToday)} key={day}>
              <button {...stylex.props(b.headButton)} type="button" onClick={() => { setDate(day); setView('day') }}>{formatDate(day, { weekday: 'short', day: 'numeric', month: 'short' })}</button>
            </div>)}
            <div {...stylex.props(b.hours)} style={{ height: hoursList.length * hourHeight }}>
              {hoursList.map((hour, index) => <span {...stylex.props(b.hourLabel)} key={hour} style={{ top: index * hourHeight }}>{formatTime(hour)}</span>)}
            </div>
            {gridDays.map((day) => <div {...stylex.props(b.column)} key={day} style={{ height: hoursList.length * hourHeight }}
              aria-label={formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}
              onClick={(event) => {
                const offset = event.clientY - event.currentTarget.getBoundingClientRect().top
                openNew(day, gridStart + Math.floor(offset / hourHeight * 2) * 30)
              }}>
              {layoutDay(visible.filter((item) => item.booking_date === day)).map(block)}
            </div>)}
          </div>}
      </div>}
    </section>
  </>
}

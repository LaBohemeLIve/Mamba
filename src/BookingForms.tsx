import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { artistStyles as a } from './artistsStyles'
import { venueStyles as v } from './venuesStyles'
import { rehearsalStyles as r } from './rehearsalStyles'
import { bookingStyles as b } from './bookingsStyles'
import { Modal } from './Modal'
import { supabase } from './lib/supabase'
import { literalSearchFilter } from './artistSearch'
import { addDays, inferEnd, minutes, formatDate } from './agenda'
import { durationLabel, overlapMessage, toTime, type Booking, type RoomOption } from './bookings'

type ArtistChoice = { id: string; project_name: string }
type Mode = 'new' | 'edit' | 'duplicate'
const maxWeeks = 52

function Footer({ busy, error, onClose, submit }: { busy: boolean; error: string; onClose: () => void; submit: string }) {
  return <>
    {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
    <div {...stylex.props(styles.modalActions)}>
      <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
      <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : submit}</button>
    </div>
  </>
}

function parseWeeks(value: string): number | null {
  if (value.trim() === '') return 0
  const weeks = Number(value)
  return Number.isInteger(weeks) && weeks >= 0 && weeks <= maxWeeks ? weeks : null
}

export function BookingForm({ mode, booking, defaults, rooms, onClose, onSaved }: {
  mode: Mode
  booking: Booking | null
  defaults: { date: string; start: number; roomId: string }
  rooms: RoomOption[]
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const activeRooms = rooms.filter((room) => room.active || room.id === booking?.room_id)
  const [roomId, setRoomId] = useState(booking?.room_id ?? defaults.roomId ?? activeRooms[0]?.id ?? '')
  const [date, setDate] = useState(booking?.booking_date ?? defaults.date)
  const [start, setStart] = useState(toTime(booking?.start_minute ?? defaults.start))
  const [end, setEnd] = useState(toTime(booking?.end_minute ?? defaults.start + 60))
  const [manual, setManual] = useState(booking ? booking.artist_id === null : false)
  const [artist, setArtist] = useState<ArtistChoice | null>(booking?.artist_id ? { id: booking.artist_id, project_name: booking.artist_name } : null)
  const [manualName, setManualName] = useState(booking && booking.artist_id === null ? booking.artist_name : '')
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<ArtistChoice[]>([])
  const [searchError, setSearchError] = useState('')
  const [notes, setNotes] = useState(booking?.notes ?? '')
  const [weeks, setWeeks] = useState('0')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (manual) return
    let active = true
    const timer = window.setTimeout(async () => {
      let query = supabase.from('artists').select('id, project_name')
      if (search.trim()) query = query.or(literalSearchFilter(search.trim(), ['project_name']))
      const { data, error: failure } = await query.order('project_name').order('id').limit(30)
      if (!active) return
      if (failure) { setResults([]); setSearchError(`No se pudieron buscar artistas: ${failure.message}`); return }
      setSearchError(''); setResults(data ?? [])
    }, 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [search, manual])

  async function save(event: FormEvent) {
    event.preventDefault()
    const startMinute = minutes(start, false)
    const endMinute = inferEnd(startMinute, end)
    const name = manual ? manualName.trim() : artist?.project_name ?? ''
    const repeat = mode === 'edit' ? 0 : parseWeeks(weeks)
    if (!roomId) { setError('Selecciona una sala.'); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setError('Indica una fecha válida.'); return }
    if (!Number.isFinite(startMinute) || !Number.isFinite(endMinute)) { setError('Indica un horario de inicio y de fin distintos.'); return }
    if (!name || name.length > 120) { setError(manual ? 'Indica el nombre del artista (hasta 120 caracteres).' : 'Selecciona un artista.'); return }
    if (repeat === null) { setError(`Las semanas de repetición deben ser un entero entre 0 y ${maxWeeks}.`); return }
    setBusy(true); setError('')
    const values = {
      room_id: roomId, start_minute: startMinute, end_minute: endMinute, artist_id: manual ? null : artist?.id ?? null,
      artist_name: name, notes: notes.trim() || null,
    }
    let failure
    if (mode === 'edit' && booking) {
      ;({ error: failure } = await supabase.from('room_bookings').update({ ...values, booking_date: date }).eq('id', booking.id))
    } else {
      const series = repeat > 0 ? crypto.randomUUID() : null
      const rows = Array.from({ length: repeat + 1 }, (_, index) => ({ ...values, booking_date: addDays(date, index * 7), series_id: series }))
      ;({ error: failure } = await supabase.from('room_bookings').insert(rows))
    }
    if (failure) { setError(overlapMessage(failure.code, failure.message)); setBusy(false); return }
    onSaved(mode === 'edit' ? 'Reserva guardada.' : repeat ? `Reserva creada con ${repeat} ${repeat === 1 ? 'repetición' : 'repeticiones'}.` : 'Reserva creada.')
  }

  const title = mode === 'edit' ? 'Editar reserva' : mode === 'duplicate' ? 'Duplicar reserva' : 'Nueva reserva'
  return <Modal title={title} busy={busy} onClose={onClose}>
    <form onSubmit={(event) => void save(event)}><div {...stylex.props(v.formBody)}>
      <label {...stylex.props(v.field, v.fullRow)}>Sala
        <select value={roomId} onChange={(event) => setRoomId(event.target.value)}>
          {activeRooms.map((room) => <option key={room.id} value={room.id}>{room.name}{room.active ? '' : ' (inactiva)'}</option>)}
        </select></label>
      <label {...stylex.props(v.field, v.fullRow)}>Fecha<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <label {...stylex.props(v.field)}>Inicio<input type="time" value={start} onChange={(event) => setStart(event.target.value)} /></label>
      <label {...stylex.props(v.field)}>Fin<input type="time" value={end} onChange={(event) => setEnd(event.target.value)} /></label>
      <div {...stylex.props(v.fullRow)}>
        <label {...stylex.props(r.check)}><input {...stylex.props(r.checkbox)} type="checkbox" checked={manual} onChange={(event) => setManual(event.target.checked)} />Ingresar el artista manualmente</label>
      </div>
      {manual
        ? <label {...stylex.props(v.field, v.fullRow)}>Artista<input maxLength={120} value={manualName} onChange={(event) => setManualName(event.target.value)} /></label>
        : <div {...stylex.props(v.fullRow)}>
          <label {...stylex.props(v.field)}>Artista{artist && <>: <strong>{artist.project_name}</strong></>}
            <input type="search" placeholder="Buscar artista…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          {searchError && <div {...stylex.props(styles.modalError)} role="alert">{searchError}</div>}
          <select {...stylex.props(b.results)} size={5} aria-label="Resultados de artistas" value={artist?.id ?? ''}
            onChange={(event) => setArtist(results.find((item) => item.id === event.target.value) ?? artist)}>
            <option value="" disabled>Selecciona un artista</option>
            {artist && !results.some((item) => item.id === artist.id) && <option value={artist.id}>{artist.project_name}</option>}
            {results.map((item) => <option key={item.id} value={item.id}>{item.project_name}</option>)}
          </select>
        </div>}
      <label {...stylex.props(v.field, v.fullRow)}>Notas (opcional)
        <textarea {...stylex.props(a.textarea)} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      {mode !== 'edit' && <label {...stylex.props(v.field, v.fullRow)}>Repetir cada semana durante (semanas adicionales, 0 = no repetir)
        <input type="number" min={0} max={maxWeeks} step={1} inputMode="numeric" value={weeks} onChange={(event) => setWeeks(event.target.value)} /></label>}
    </div>
      <Footer busy={busy} error={error} onClose={onClose} submit="Guardar reserva" />
    </form>
  </Modal>
}

export function MoveForm({ booking, rooms, onClose, onSaved }: { booking: Booking; rooms: RoomOption[]; onClose: () => void; onSaved: (message: string) => void }) {
  const [roomId, setRoomId] = useState(booking.room_id)
  const [date, setDate] = useState(booking.booking_date)
  const [start, setStart] = useState(toTime(booking.start_minute))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const length = booking.end_minute - booking.start_minute

  async function save(event: FormEvent) {
    event.preventDefault()
    const startMinute = minutes(start, false)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(startMinute)) { setError('Indica una fecha y una hora válidas.'); return }
    setBusy(true); setError('')
    const { error: failure } = await supabase.from('room_bookings')
      .update({ room_id: roomId, booking_date: date, start_minute: startMinute, end_minute: startMinute + length }).eq('id', booking.id)
    if (failure) { setError(overlapMessage(failure.code, failure.message)); setBusy(false); return }
    onSaved('Reserva movida.')
  }

  return <Modal title="Mover reserva" busy={busy} onClose={onClose}>
    <form onSubmit={(event) => void save(event)}><div {...stylex.props(v.formBody)}>
      <div {...stylex.props(v.fullRow)}>{booking.artist_name} · duración {durationLabel(booking.start_minute, booking.end_minute)}</div>
      <label {...stylex.props(v.field, v.fullRow)}>Sala
        <select value={roomId} onChange={(event) => setRoomId(event.target.value)}>
          {rooms.filter((room) => room.active || room.id === booking.room_id).map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
        </select></label>
      <label {...stylex.props(v.field)}>Nueva fecha<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <label {...stylex.props(v.field)}>Nueva hora de inicio<input type="time" value={start} onChange={(event) => setStart(event.target.value)} /></label>
    </div>
      <Footer busy={busy} error={error} onClose={onClose} submit="Mover" />
    </form>
  </Modal>
}

export function RepeatForm({ booking, onClose, onSaved }: { booking: Booking; onClose: () => void; onSaved: (message: string) => void }) {
  const [weeks, setWeeks] = useState('4')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    const count = parseWeeks(weeks)
    if (!count) { setError(`Indica un número entero de semanas entre 1 y ${maxWeeks}.`); return }
    setBusy(true); setError('')
    const series = booking.series_id ?? crypto.randomUUID()
    const rows = Array.from({ length: count }, (_, index) => ({
      room_id: booking.room_id, booking_date: addDays(booking.booking_date, (index + 1) * 7), start_minute: booking.start_minute, end_minute: booking.end_minute,
      artist_id: booking.artist_id, artist_name: booking.artist_name, notes: booking.notes, series_id: series,
    }))
    const { error: failure } = await supabase.from('room_bookings').insert(rows)
    if (failure) { setError(overlapMessage(failure.code, failure.message)); setBusy(false); return }
    if (!booking.series_id) await supabase.from('room_bookings').update({ series_id: series }).eq('id', booking.id)
    onSaved(`Se crearon ${count} ${count === 1 ? 'repetición' : 'repeticiones'} semanales.`)
  }

  return <Modal title="Repetir reserva" busy={busy} onClose={onClose}>
    <form onSubmit={(event) => void save(event)}><div {...stylex.props(v.formBody)}>
      <div {...stylex.props(v.fullRow)}>{booking.artist_name} · {formatDate(booking.booking_date, { weekday: 'long', day: 'numeric', month: 'long' })}, {toTime(booking.start_minute)} – {toTime(booking.end_minute)}</div>
      <label {...stylex.props(v.field, v.fullRow)}>Semanas adicionales (el mismo día y hora)
        <input autoFocus type="number" min={1} max={maxWeeks} step={1} inputMode="numeric" value={weeks} onChange={(event) => setWeeks(event.target.value)} /></label>
    </div>
      <Footer busy={busy} error={error} onClose={onClose} submit="Repetir" />
    </form>
  </Modal>
}

export function CancelBooking({ booking, onClose, onSaved }: { booking: Booking; onClose: () => void; onSaved: (message: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function cancel() {
    setBusy(true); setError('')
    const { error: failure } = await supabase.from('room_bookings').update({ status: 'cancelled' }).eq('id', booking.id)
    if (failure) { setError(failure.message); setBusy(false); return }
    onSaved('Reserva cancelada.')
  }

  return <Modal title="Cancelar reserva" busy={busy} onClose={onClose}>
    <div {...stylex.props(v.confirmBody)}>Se cancelará la reserva de <strong>{booking.artist_name}</strong> del {formatDate(booking.booking_date, { day: 'numeric', month: 'long' })} de {toTime(booking.start_minute)} a {toTime(booking.end_minute)}. El horario quedará libre.</div>
    {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
    <div {...stylex.props(styles.modalActions)}>
      <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Volver</button>
      <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => void cancel()}>Cancelar reserva</button>
    </div>
  </Modal>
}

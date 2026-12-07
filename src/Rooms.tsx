import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { artistStyles as a } from './artistsStyles'
import { venueStyles as v } from './venuesStyles'
import { rehearsalStyles as r } from './rehearsalStyles'
import { Modal } from './Modal'
import { Tabs } from './Tabs'
import { PromotionsTab } from './Promotions'
import { ActionMenu } from './EventActions'
import { supabase } from './lib/supabase'
import { closesNextDay, isDayHours, isRoom, shortTime, weekdays, type DayHours, type Room } from './rehearsal'

type Tab = 'rooms' | 'hours' | 'promotions'
const tabs: { id: Tab; label: string }[] = [{ id: 'rooms', label: 'Salas' }, { id: 'hours', label: 'Horarios' }, { id: 'promotions', label: 'Promociones' }]

export function Rooms() {
  const [tab, setTab] = useState<Tab>('rooms')
  return <>
    <div {...stylex.props(styles.pageHeading)}><div><div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
      <h1 {...stylex.props(styles.pageTitle)}>Salas de ensayo</h1>
      <p {...stylex.props(styles.pageDescription)}>Salas, horarios de apertura y promociones.</p></div></div>
    <Tabs label="Secciones de salas de ensayo" tabs={tabs} value={tab} onChange={setTab} />
    {tab === 'rooms' ? <RoomsTab /> : tab === 'hours' ? <HoursTab /> : <PromotionsTab />}
  </>
}

function RoomsTab() {
  const [rooms, setRooms] = useState<Room[]>([])
  const [editing, setEditing] = useState<Room | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Room | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    void supabase.from('rehearsal_rooms').select('id, name, capacity, description, is_recording, active').order('name').then(({ data, error: failure }) => {
      if (!active) return
      if (failure) setError(`No se pudieron cargar las salas: ${failure.message}`)
      else if (!data || !data.every(isRoom)) setError('El servidor devolvió datos de salas inválidos.')
      else { setRooms(data); setError('') }
      setLoading(false)
    })
    return () => { active = false }
  }, [reload])

  const refresh = () => setReload((value) => value + 1)

  async function toggleActive(room: Room) {
    setBusy(true); setActionError(''); setNotice('')
    const { error: failure } = await supabase.from('rehearsal_rooms').update({ active: !room.active }).eq('id', room.id)
    setBusy(false)
    if (failure) { setActionError(failure.message); return }
    setNotice(`Sala ${room.active ? 'desactivada' : 'activada'}.`)
    refresh()
  }

  async function remove() {
    if (!deleting) return
    setBusy(true); setActionError('')
    const { data, error: failure } = await supabase.from('rehearsal_rooms').delete().eq('id', deleting.id).select('id')
    if (failure || !data) { setActionError(failure?.message ?? 'No se pudo eliminar la sala.'); setBusy(false); return }
    setNotice(data.length ? 'Sala eliminada.' : 'La sala ya no existe.')
    setDeleting(null); setBusy(false); refresh()
  }

  return <>
    {editing && <RoomForm room={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
      onSaved={() => { setEditing(null); setNotice('Sala guardada.'); refresh() }} />}
    {deleting && <Modal title="Eliminar sala" busy={busy} onClose={() => setDeleting(null)}>
      <div {...stylex.props(v.confirmBody)}>Se eliminará definitivamente la sala <strong>{deleting.name}</strong>. Esta acción no se puede deshacer.</div>
      {actionError && <div {...stylex.props(styles.modalError)} role="alert">{actionError}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => setDeleting(null)}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => void remove()}>Eliminar</button>
      </div>
    </Modal>}
    <div {...stylex.props(v.toolbar)}>
      <span {...stylex.props(r.summary)}>{rooms.length} {rooms.length === 1 ? 'sala' : 'salas'}</span>
      <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={loading || Boolean(error)} onClick={() => { setNotice(''); setEditing('new') }}>Nueva sala</button>
    </div>
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error} <button type="button" {...stylex.props(styles.button, styles.secondary)} onClick={refresh}>Reintentar</button></div>}
    {!deleting && actionError && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{actionError}</div>}
    {notice && <div {...stylex.props(styles.flash)} role="status">{notice}</div>}
    <section {...stylex.props(styles.boxed)} aria-busy={loading || busy}>
      <div {...stylex.props(a.tableWrap)}><table {...stylex.props(a.table)}>
        <thead><tr>{['Nombre', 'Capacidad recomendada', 'Descripción', 'Estado'].map((heading) => <th {...stylex.props(v.th)} key={heading}>{heading}</th>)}
          <th {...stylex.props(v.th)}><span {...stylex.props(styles.srOnly)}>Acciones</span></th></tr></thead>
        <tbody>{rooms.map((room) => <tr key={room.id} {...stylex.props(!room.active && r.inactive)}>
          <td {...stylex.props(v.td, v.name)}>{room.name}{room.is_recording && <> <span {...stylex.props(r.badge)}>Grabación</span></>}</td>
          <td {...stylex.props(v.td)}>{room.capacity} {room.capacity === 1 ? 'persona' : 'personas'}</td>
          <td {...stylex.props(v.td)}>{room.description || '—'}</td>
          <td {...stylex.props(v.td)}>{room.active ? 'Activa' : 'Inactiva'}</td>
          <td {...stylex.props(v.td)}><div {...stylex.props(v.actions)}>
            <ActionMenu label={`Opciones de ${room.name}`} actions={[
              { value: 'edit' as const, label: 'Editar', icon: 'M4 20h4l11-11-4-4L4 16v4ZM13 7l4 4' },
              room.active
                ? { value: 'toggle' as const, label: 'Desactivar', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM5.6 5.6l12.8 12.8' }
                : { value: 'toggle' as const, label: 'Activar', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8 12l3 3 5-6' },
              { value: 'delete' as const, label: 'Eliminar', icon: 'M4 7h16M10 3h4m-8 4 1 13h10l1-13M10 11v5m4-5v5', danger: true, separator: true },
            ]} onSelect={(action) => {
              setNotice(''); setActionError('')
              if (action === 'edit') setEditing(room)
              else if (action === 'toggle') void toggleActive(room)
              else setDeleting(room)
            }} />
          </div></td>
        </tr>)}</tbody>
      </table></div>
      {!loading && !error && !rooms.length && <div {...stylex.props(styles.emptyState)}>Aún no hay salas de ensayo.</div>}
    </section>
  </>
}

function RoomForm({ room, onClose, onSaved }: { room: Room | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(room?.name ?? '')
  const [capacity, setCapacity] = useState(String(room?.capacity ?? ''))
  const [description, setDescription] = useState(room?.description ?? '')
  const [recording, setRecording] = useState(room?.is_recording ?? false)
  const [active, setActive] = useState(room?.active ?? true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    const people = Number(capacity)
    if (!name.trim() || name.trim().length > 80) { setError('Indica un nombre de hasta 80 caracteres.'); return }
    if (!Number.isInteger(people) || people < 1 || people > 500) { setError('La capacidad debe ser un número entero entre 1 y 500.'); return }
    setBusy(true); setError('')
    const values = { name: name.trim(), capacity: people, description: description.trim() || null, is_recording: recording, active }
    const { error: failure } = room
      ? await supabase.from('rehearsal_rooms').update(values).eq('id', room.id)
      : await supabase.from('rehearsal_rooms').insert(values)
    if (failure) {
      setError(failure.code === '23505' ? 'Ya existe una sala con ese nombre.' : failure.message)
      setBusy(false)
      return
    }
    onSaved()
  }

  return <Modal title={room ? 'Editar sala' : 'Nueva sala'} busy={busy} onClose={onClose}>
    <form onSubmit={(event) => void save(event)}><div {...stylex.props(v.formBody)}>
      <label {...stylex.props(v.field, v.fullRow)}>Nombre<input autoFocus maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label {...stylex.props(v.field, v.fullRow)}>Capacidad recomendada (personas)
        <input type="number" min={1} max={500} step={1} inputMode="numeric" value={capacity} onChange={(event) => setCapacity(event.target.value)} /></label>
      <label {...stylex.props(v.field, v.fullRow)}>Descripción (opcional)
        <textarea {...stylex.props(a.textarea)} maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <label {...stylex.props(r.check, v.fullRow)}><input {...stylex.props(r.checkbox)} type="checkbox" checked={recording} onChange={(event) => setRecording(event.target.checked)} />Sala de grabación</label>
      <label {...stylex.props(r.check, v.fullRow)}><input {...stylex.props(r.checkbox)} type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />Sala activa</label>
    </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar sala'}</button>
      </div>
    </form>
  </Modal>
}

type Draft = { weekday: number; closed: boolean; opens: string; closes: string }

function HoursTab() {
  const [draft, setDraft] = useState<Draft[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dirty, setDirty] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    void supabase.from('rehearsal_hours').select('weekday, opens, closes').order('weekday').then(({ data, error: failure }) => {
      if (!active) return
      if (failure) setError(`No se pudieron cargar los horarios: ${failure.message}`)
      else if (!data || data.length !== 7 || !data.every(isDayHours)) setError('El servidor devolvió horarios inválidos.')
      else {
        setDraft((data as DayHours[]).map((day) => ({ weekday: day.weekday, closed: !day.opens, opens: shortTime(day.opens), closes: shortTime(day.closes) })))
        setError(''); setDirty(false)
      }
      setLoading(false)
    })
    return () => { active = false }
  }, [reload])

  const update = (weekday: number, change: Partial<Draft>) => {
    setNotice(''); setDirty(true)
    setDraft((rows) => rows.map((row) => row.weekday === weekday ? { ...row, ...change } : row))
  }

  async function save() {
    const invalid = draft.find((day) => !day.closed && (!day.opens || !day.closes || day.opens === day.closes))
    if (invalid) { setError(`${weekdays[invalid.weekday - 1]}: indica apertura y cierre distintos, o márcalo como cerrado.`); return }
    setBusy(true); setError('')
    const { error: failure } = await supabase.rpc('save_rehearsal_hours', {
      items: draft.map((day) => ({ weekday: day.weekday, opens: day.closed ? null : day.opens, closes: day.closed ? null : day.closes })),
    })
    setBusy(false)
    if (failure) { setError(`No se pudieron guardar los horarios: ${failure.message}`); return }
    setDirty(false); setNotice('Horarios guardados.')
  }

  return <>
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
    {notice && <div {...stylex.props(styles.flash)} role="status">{notice}</div>}
    <section {...stylex.props(styles.boxed)} aria-busy={loading || busy}>
      <div {...stylex.props(r.panel)}>
        <p {...stylex.props(v.hint)}>El horario es global para todas las salas. Si el cierre es anterior a la apertura, la sala cierra al día siguiente y se cuenta dentro de la misma jornada.</p>
      </div>
      <div {...stylex.props(a.tableWrap)}><table {...stylex.props(a.table)}>
        <thead><tr>{['Día', 'Cerrado', 'Apertura', 'Cierre', 'Jornada'].map((heading) => <th {...stylex.props(v.th)} key={heading}>{heading}</th>)}</tr></thead>
        <tbody>{draft.map((day) => <tr key={day.weekday}>
          <td {...stylex.props(v.td, v.name)}>{weekdays[day.weekday - 1]}</td>
          <td {...stylex.props(v.td)}><input {...stylex.props(r.checkbox)} type="checkbox" aria-label={`${weekdays[day.weekday - 1]} cerrado`} checked={day.closed} disabled={busy}
            onChange={(event) => update(day.weekday, { closed: event.target.checked })} /></td>
          <td {...stylex.props(v.td)}><input {...stylex.props(r.timeInput)} type="time" aria-label={`Apertura del ${weekdays[day.weekday - 1]}`} value={day.opens} disabled={busy || day.closed}
            onChange={(event) => update(day.weekday, { opens: event.target.value })} /></td>
          <td {...stylex.props(v.td)}><input {...stylex.props(r.timeInput)} type="time" aria-label={`Cierre del ${weekdays[day.weekday - 1]}`} value={day.closes} disabled={busy || day.closed}
            onChange={(event) => update(day.weekday, { closes: event.target.value })} /></td>
          <td {...stylex.props(v.td)}>{day.closed ? 'Cerrado' : day.opens && day.closes
            ? `${day.opens} – ${day.closes}${closesNextDay(day.opens, day.closes) ? ' (día siguiente)' : ''}` : '—'}</td>
        </tr>)}</tbody>
      </table></div>
      <div {...stylex.props(r.panel)}>
        <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy || loading || !dirty} onClick={() => void save()}>{busy ? 'Guardando…' : 'Guardar horarios'}</button>{' '}
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy || loading || !dirty} onClick={() => { setNotice(''); setReload((value) => value + 1) }}>Descartar cambios</button>
      </div>
    </section>
  </>
}

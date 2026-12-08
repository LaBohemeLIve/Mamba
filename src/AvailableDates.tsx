import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { venueStyles as v } from './venuesStyles'
import { artistStyles as a } from './artistsStyles'
import { projectStyles as c } from './projectsStyles'
import { Modal } from './Modal'
import { Tabs } from './Tabs'
import { ActionMenu } from './EventActions'
import { supabase } from './lib/supabase'
import { formatDate, formatTime } from './agenda'
import { RequestConversation } from './RequestConversation'
import { requestStatusLabels, type SlotRequest } from './slotRequest'

type FreeSlot = { slot_id: string; event_name: string; venue_name: string; date: string; start_minute: number; end_minute: number }
type Project = { id: string; project_name: string; archived_at: string | null }
const dateLabel = (date: string) => formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })
const timeLabel = (slot: { start_minute: number; end_minute: number }) => `${formatTime(slot.start_minute)} a ${formatTime(slot.end_minute)}`

export function AvailableDates({ requestId, onOpenRequest, onCloseRequest }: {
  requestId: string | null; onOpenRequest: (id: string) => void; onCloseRequest: () => void
}) {
  const [tab, setTab] = useState<'dates' | 'requests'>(requestId ? 'requests' : 'dates')
  const [slots, setSlots] = useState<FreeSlot[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [requests, setRequests] = useState<SlotRequest[]>([])
  const [requesting, setRequesting] = useState<FreeSlot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const reload = () => setReloadKey((key) => key + 1)

  useEffect(() => {
    let active = true
    async function run() {
      const [free, mine, sent] = await Promise.all([supabase.rpc('available_slots'), supabase.rpc('my_artists'), supabase.rpc('my_slot_requests')])
      if (!active) return
      if (free.error || mine.error || sent.error) setError('No se pudieron cargar las fechas. Inténtalo de nuevo.')
      else {
        const loadedRequests = sent.data as SlotRequest[]
        setError(''); setSlots(free.data as FreeSlot[]); setProjects((mine.data as Project[]).filter((project) => !project.archived_at)); setRequests(loadedRequests)
      }
      setLoading(false)
    }
    void run()
    return () => { active = false }
  }, [reloadKey])

  async function cancel(request: SlotRequest) {
    setNotice(''); setError('')
    const { error: failure } = await supabase.rpc('cancel_slot_request', { request: request.id })
    if (failure) setError(failure.message)
    else { setNotice('Solicitud cancelada.'); reload() }
  }

  const pending = requests.filter((request) => request.status === 'pending').length
  const selectedRequest = requests.find((request) => request.id === requestId)
  if (requestId) {
    const close = () => { setTab('requests'); onCloseRequest() }
    if (selectedRequest) return <RequestConversation key={selectedRequest.id} request={selectedRequest} admin={false} onClose={close} onChanged={reload} />
    return <>
      <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={close}>Volver a solicitudes</button>
      {loading ? <div role="status">Cargando solicitud…</div> : <div {...stylex.props(styles.flash, styles.flashError)} role="alert">
        {error || 'La solicitud ya no existe o no tienes acceso.'}{' '}
        {error && <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={reload}>Reintentar</button>}
      </div>}
    </>
  }
  return <>
    <div {...stylex.props(styles.pageHeading)}>
      <div>
        <div {...stylex.props(styles.sectionKicker)}>ESPACIO DE TRABAJO / FECHAS DISPONIBLES</div>
        <h1 {...stylex.props(styles.pageTitle)}>Fechas disponibles</h1>
        <p {...stylex.props(styles.pageDescription)}>Elige una fecha libre para tocar en vivo y solicítala con uno de tus proyectos.</p>
      </div>
    </div>
    <Tabs label="Fechas disponibles" value={tab} onChange={setTab} tabs={[{ id: 'dates', label: 'Fechas libres' }, { id: 'requests', label: `Mis solicitudes${pending ? ` (${pending})` : ''}` }]} />
    {requesting && <RequestForm slot={requesting} projects={projects} onClose={() => setRequesting(null)}
      onSaved={() => { setRequesting(null); setNotice('Solicitud enviada. Te avisaremos cuando la revisemos.'); setTab('requests'); reload() }} />}
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
    {notice && <div {...stylex.props(styles.flash)} role="status">{notice}</div>}
    {tab === 'dates' && <>
      {!loading && !error && !projects.length && <div {...stylex.props(styles.flash)} role="status">Para solicitar una fecha necesitas un proyecto activo en «Mis proyectos».</div>}
      <section {...stylex.props(c.grid)} aria-busy={loading}>
        {slots.map((slot) => <article {...stylex.props(c.card)} key={slot.slot_id}>
          <div>
            <h2 {...stylex.props(c.name)}>{dateLabel(slot.date)}</h2>
            <p {...stylex.props(c.sub)}>{timeLabel(slot)} hs</p>
          </div>
          <dl {...stylex.props(c.facts)}>
            <div {...stylex.props(c.fact)}><dt {...stylex.props(c.factLabel)}>Lugar</dt><dd {...stylex.props(c.value)}>{slot.venue_name}</dd></div>
            <div {...stylex.props(c.fact)}><dt {...stylex.props(c.factLabel)}>Evento</dt><dd {...stylex.props(c.value)}>{slot.event_name}</dd></div>
          </dl>
          <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={!projects.length} onClick={() => { setNotice(''); setRequesting(slot) }}>Quiero tocar acá</button>
        </article>)}
      </section>
      {!loading && !error && !slots.length && <div {...stylex.props(styles.emptyState)}>Por ahora no hay fechas libres. Vuelve a mirar pronto.</div>}
    </>}
    {tab === 'requests' && <>
      <section {...stylex.props(c.grid)} aria-busy={loading}>
        {requests.map((request) => <article {...stylex.props(c.card, request.status === 'cancelled' && c.archived)} key={request.id}>
          <div {...stylex.props(c.top)}>
            <div {...stylex.props(c.title)}>
              <h2 {...stylex.props(c.name)}>{request.project_name}</h2>
              <p {...stylex.props(c.sub)}>{dateLabel(request.date)} · {timeLabel(request)} hs</p>
            </div>
            <ActionMenu label={`Opciones de la solicitud de ${request.project_name}`} actions={[
              { value: 'conversation' as const, label: 'Ver conversación y acuerdo', icon: 'M4 4h16v12H8l-4 4V4Z' },
              ...(request.status === 'pending' ? [{ value: 'cancel' as const, label: 'Cancelar solicitud', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM5.6 5.6l12.8 12.8', danger: true }] : []),
            ]} onSelect={(action) => { if (action === 'conversation') onOpenRequest(request.id); else void cancel(request) }} />
          </div>
          <dl {...stylex.props(c.facts)}>
            <div {...stylex.props(c.fact)}><dt {...stylex.props(c.factLabel)}>Lugar</dt><dd {...stylex.props(c.value)}>{request.venue_name} · {request.event_name}</dd></div>
            {request.note && <div {...stylex.props(c.fact)}><dt {...stylex.props(c.factLabel)}>Mensaje</dt><dd {...stylex.props(c.value)}>{request.note}</dd></div>}
          </dl>
          <span {...stylex.props(c.badge)}>{requestStatusLabels[request.status]}</span>
        </article>)}
      </section>
      {!loading && !error && !requests.length && <div {...stylex.props(styles.emptyState)}>Todavía no hiciste solicitudes.</div>}
    </>}
  </>
}

function RequestForm({ slot, projects, onClose, onSaved }: { slot: FreeSlot; projects: Project[]; onClose: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true); setError('')
    const { error: failure } = await supabase.rpc('request_slot', { slot: slot.slot_id, artist: String(form.get('project')), message: String(form.get('note') ?? '') })
    if (failure) { setError(failure.message); setBusy(false); return }
    onSaved()
  }

  return <Modal title="Solicitar esta fecha" busy={busy} onClose={onClose}>
    <form onSubmit={(event) => void submit(event)}>
      <div {...stylex.props(v.formBody)}>
        <p {...stylex.props(a.full, c.sub)}><strong>{dateLabel(slot.date)}</strong>, {timeLabel(slot)} hs · {slot.venue_name}</p>
        <label {...stylex.props(a.field, a.full)}>¿Con qué proyecto quieres tocar?
          <select {...stylex.props(a.select)} name="project" required defaultValue={projects.length === 1 ? projects[0].id : ''}>
            <option value="" disabled>Elige un proyecto</option>{projects.map((project) => <option value={project.id} key={project.id}>{project.project_name}</option>)}</select></label>
        <label {...stylex.props(a.field, a.full)}>Mensaje (opcional)
          <textarea {...stylex.props(a.textarea)} name="note" maxLength={500} /></label>
      </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Enviando…' : 'Enviar solicitud'}</button>
      </div>
    </form>
  </Modal>
}

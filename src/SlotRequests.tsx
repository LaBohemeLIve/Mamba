import { useEffect, useRef, useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { slotsStyles as s } from './slotsStyles'
import { venueStyles as v } from './venuesStyles'
import { ActionMenu } from './EventActions'
import { Modal } from './Modal'
import { RequestConversation } from './RequestConversation'
import { ShowRuler } from './ShowRuler'
import { requestStatusLabels, type SlotRequest } from './slotRequest'
import { addDays, formatDate, formatTime, groupEvents, occupiedRange, todayInAgendaZone, weekStart, type AgendaEvent } from './agenda'
import { loadAgenda } from './lib/agendaData'
import { notificationsChanged } from './lib/notificationEvents'
import { supabase } from './lib/supabase'

export function SlotRequests({ requestId, onOpenRequest, onCloseRequest }: {
  requestId: string | null; onOpenRequest: (id: string) => void; onCloseRequest: () => void
}) {
  const [week, setWeek] = useState(() => weekStart(todayInAgendaZone()))
  const [events, setEvents] = useState<AgendaEvent[]>([])
  const [requests, setRequests] = useState<SlotRequest[]>([])
  const [decision, setDecision] = useState<{ request: SlotRequest; value: 'approved' | 'rejected' } | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadedWeek, setLoadedWeek] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [decisionError, setDecisionError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const openedRequest = useRef<string | null>(null)
  const reload = () => setReloadKey((value) => value + 1)

  useEffect(() => {
    if (!requestId) openedRequest.current = null
  }, [requestId])

  useEffect(() => {
    let active = true
    let running = false
    let queued = false
    async function load() {
      if (running) { queued = true; return }
      running = true
      setLoading(true)
      const [agenda, result] = await Promise.all([
        loadAgenda(week, addDays(week, 7)),
        supabase.rpc('admin_slot_requests'),
      ])
      running = false
      if (!active) return
      if (agenda.error || result.error) setError(agenda.error || `No se pudieron cargar las solicitudes: ${result.error?.message}`)
      else {
        const loadedRequests = result.data as SlotRequest[]
        setEvents(agenda.events); setRequests(loadedRequests); setLoadedWeek(week); setError('')
        if (requestId && openedRequest.current !== requestId) {
          const selected = loadedRequests.find((request) => request.id === requestId)
          if (selected) { openedRequest.current = requestId; setWeek(weekStart(selected.date)) }
        }
      }
      setLoading(false)
      if (queued) { queued = false; void load() }
    }
    void load()
    const timer = window.setInterval(() => void load(), 30000)
    const refresh = () => void load()
    window.addEventListener('focus', refresh)
    window.addEventListener(notificationsChanged, refresh)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener(notificationsChanged, refresh)
    }
  }, [week, reloadKey, requestId])

  async function decide() {
    if (!decision) return
    setBusy(true); setDecisionError('')
    const { error: failure } = await supabase.rpc('decide_slot_request', { p_request: decision.request.id, p_decision: decision.value })
    setBusy(false)
    if (failure) setDecisionError(failure.message)
    else { setDecision(null); reload() }
  }

  const selectedRequest = requests.find((request) => request.id === requestId)
  if (requestId) {
    if (selectedRequest) return <RequestConversation key={selectedRequest.id} request={selectedRequest} admin onClose={onCloseRequest} onChanged={reload} />
    return <>
      <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={onCloseRequest}>Volver a solicitudes</button>
      {loading ? <div role="status">Cargando solicitud…</div> : <div {...stylex.props(styles.flash, styles.flashError)} role="alert">
        {error || 'La solicitud ya no existe o no tienes acceso.'}{' '}
        {error && <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={reload}>Reintentar</button>}
      </div>}
    </>
  }

  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index))
  const daysWithRequests = days.filter((day) => requests.some((request) => request.date === day))
  const hasCurrentWeek = loadedWeek === week
  const requestsBySlot = new Map<string, SlotRequest[]>()
  for (const request of requests) {
    if (!request.slot_id) continue
    const group = requestsBySlot.get(request.slot_id) ?? []
    group.push(request)
    requestsBySlot.set(request.slot_id, group)
  }

  return <>
    <div {...stylex.props(styles.pageHeading)}><div>
      <div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
      <h1 {...stylex.props(styles.pageTitle)}>Solicitudes de fechas</h1>
      <p {...stylex.props(styles.pageDescription)}>Revisa las solicitudes agrupadas por evento y slot.</p>
    </div></div>
    {decision && <Modal title={decision.value === 'approved' ? 'Confirmar fecha' : 'Rechazar solicitud'} busy={busy} onClose={() => setDecision(null)}>
      <div {...stylex.props(v.confirmBody)}>{decision.value === 'approved'
        ? <>Se asignará el slot a <strong>{decision.request.project_name}</strong> con el acuerdo enviado y se rechazarán las demás solicitudes pendientes de este slot.</>
        : <>Se rechazará la solicitud de <strong>{decision.request.project_name}</strong>.</>}</div>
      {decisionError && <div {...stylex.props(styles.modalError)} role="alert">{decisionError}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => setDecision(null)}>Volver</button>
        <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => void decide()}>{busy ? 'Procesando…' : decision.value === 'approved' ? 'Confirmar fecha' : 'Rechazar solicitud'}</button>
      </div>
    </Modal>}
    <div {...stylex.props(s.toolbar)}>
      <div {...stylex.props(s.controls)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setWeek(addDays(week, -7))}>Semana anterior</button>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setWeek(weekStart(todayInAgendaZone()))}>Hoy</button>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setWeek(addDays(week, 7))}>Semana siguiente</button>
      </div>
      <span {...stylex.props(s.range)}>{formatDate(week, { day: 'numeric', month: 'short' })} – {formatDate(days[6], { day: 'numeric', month: 'short', year: 'numeric' })}</span>
    </div>
    <p {...stylex.props(s.note)}>Hora de Buenos Aires · Solicitudes: amarillo pendiente, verde confirmada · Slots: gris disponible, verde ocupado · (+1): día siguiente</p>
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">
      {error} {hasCurrentWeek && 'Los datos mostrados pueden estar desactualizados.'}{' '}
      <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={reload}>Reintentar</button>
    </div>}
    {!hasCurrentWeek && loading && <div {...stylex.props(s.loading)} role="status">Cargando agenda…</div>}
    {hasCurrentWeek && <section {...stylex.props(s.agenda)} aria-label="Agenda semanal de solicitudes" aria-busy={loading}>
      {!daysWithRequests.length && <div {...stylex.props(styles.emptyState)}>No hay solicitudes en esta semana.</div>}
      {daysWithRequests.map((day) => {
        const dayEvents = events.filter((event) => event.start_date === day)
        const range = occupiedRange(dayEvents)
        return <section {...stylex.props(s.day)} key={day} aria-label={formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}>
          <div {...stylex.props(s.dayHead)}><div>
            <h2 {...stylex.props(s.dayName)}>{formatDate(day, { weekday: 'long' })}</h2>
            <div {...stylex.props(s.dayDate)}>{formatDate(day, { day: 'numeric', month: 'long' })}</div>
          </div></div>
          <div {...stylex.props(s.dayContent)}>
            {range && <><div {...stylex.props(s.dayRange)}>Horario de shows</div><ShowRuler start={range.start} end={range.end} /></>}
            {groupEvents(dayEvents).map((group) => <div {...stylex.props(s.eventGroup)} key={group[0].id}>
              {group.map((event) => <article {...stylex.props(s.event)} key={event.id}>
                <div {...stylex.props(s.eventHeader)}><div {...stylex.props(s.eventEdit)}>
                  <span {...stylex.props(s.eventTitle)}>{event.name}</span>
                  <span {...stylex.props(s.eventMeta)}>{event.venues.name} · {formatTime(event.start_minute)} – {formatTime(event.end_minute)}</span>
                </div></div>
                <div {...stylex.props(s.slotList)}>
                  {[...event.agenda_slots].sort((a, b) => a.start_minute - b.start_minute).map((slot) => {
                    const groupRequests = requestsBySlot.get(slot.id) ?? []
                    return <div key={slot.id}>
                      <div {...stylex.props(s.slot, Boolean(slot.show_name) && s.occupied)}>
                        <span {...stylex.props(s.slotName)}>{slot.show_name ?? 'Disponible'}</span>
                        <span {...stylex.props(s.slotTime)}>{formatTime(slot.start_minute)} – {formatTime(slot.end_minute)}</span>
                      </div>
                      {groupRequests.length > 0 && <div {...stylex.props(s.requestList)} aria-label={`Solicitudes de ${formatTime(slot.start_minute)} a ${formatTime(slot.end_minute)}`}>
                        {groupRequests.map((request) => <div {...stylex.props(s.requestRow)} key={request.id}>
                          <button {...stylex.props(s.requestOpen, request.status === 'pending' && s.requestPending, request.status === 'approved' && s.requestApproved)} type="button" onClick={() => onOpenRequest(request.id)}>
                            <strong>{request.project_name}</strong>
                            <span {...stylex.props(s.requestMeta)}>
                              {Boolean(request.unread_messages) && <span {...stylex.props(s.messageBadge)} aria-label={`${request.unread_messages} ${request.unread_messages === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}`}>{request.unread_messages}</span>}
                              <span>{requestStatusLabels[request.status]}</span>
                            </span>
                          </button>
                          <ActionMenu label={`Opciones de ${request.project_name}`} actions={[
                            { value: 'conversation' as const, label: 'Ver conversación y acuerdo', icon: 'M4 4h16v12H8l-4 4V4Z' },
                            ...(request.status === 'pending' ? [
                              { value: 'approved' as const, label: 'Confirmar fecha', icon: 'M4 12l5 5L20 6' },
                              { value: 'rejected' as const, label: 'Rechazar solicitud', icon: 'M5 5l14 14M19 5L5 19', danger: true },
                            ] : []),
                          ]} onSelect={(action) => {
                            if (action === 'conversation') onOpenRequest(request.id)
                            else { setDecisionError(''); setDecision({ request, value: action }) }
                          }} />
                        </div>)}
                      </div>}
                    </div>
                  })}
                  {!event.agenda_slots.length && <span {...stylex.props(s.noSlots)}>Sin slots definidos</span>}
                </div>
              </article>)}
            </div>)}
          </div>
        </section>
      })}
    </section>}
  </>
}

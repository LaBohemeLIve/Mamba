import { useEffect, useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { artistStyles as a } from './artistsStyles'
import { projectStyles as c } from './projectsStyles'
import { venueStyles as v } from './venuesStyles'
import { ActionMenu } from './EventActions'
import { Modal } from './Modal'
import { RequestConversation } from './RequestConversation'
import { requestStatusLabels, type SlotRequest } from './slotRequest'
import { formatDate, formatTime } from './agenda'
import { supabase } from './lib/supabase'

export function SlotRequests({ initialRequestId }: { initialRequestId?: string | null }) {
  const [requests, setRequests] = useState<SlotRequest[]>([])
  const [conversation, setConversation] = useState<SlotRequest | null>(null)
  const [decision, setDecision] = useState<{ request: SlotRequest; value: 'approved' | 'rejected' } | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [decisionError, setDecisionError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const reload = () => setReloadKey((value) => value + 1)

  useEffect(() => {
    let active = true
    async function load() {
      const { data, error: failure } = await supabase.rpc('admin_slot_requests')
      if (!active) return
      if (failure) setError(`No se pudieron cargar las solicitudes: ${failure.message}`)
      else {
        const loadedRequests = data as SlotRequest[]
        setRequests(loadedRequests); setError('')
        if (initialRequestId && reloadKey === 0) setConversation(loadedRequests.find((request) => request.id === initialRequestId) ?? null)
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [reloadKey, initialRequestId])

  async function decide() {
    if (!decision) return
    setBusy(true); setDecisionError('')
    const { error: failure } = await supabase.rpc('decide_slot_request', { p_request: decision.request.id, p_decision: decision.value })
    setBusy(false)
    if (failure) setDecisionError(failure.message)
    else { setDecision(null); reload() }
  }
  const groups = new Map<string, SlotRequest[]>()
  for (const request of requests) {
    if (!request.slot_id) continue
    const group = groups.get(request.slot_id) ?? []
    group.push(request)
    groups.set(request.slot_id, group)
  }

  return <>
    <div {...stylex.props(styles.pageHeading)}><div>
      <div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
      <h1 {...stylex.props(styles.pageTitle)}>Solicitudes de fechas</h1>
      <p {...stylex.props(styles.pageDescription)}>Revisa las solicitudes agrupadas por slot y conversa con cada proyecto.</p>
    </div></div>
    {conversation && <RequestConversation request={conversation} admin onClose={() => setConversation(null)} onChanged={reload} />}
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
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
    <div aria-busy={loading}>
      {[...groups.entries()].map(([slot, group]) => <section {...stylex.props(styles.boxed, styles.settingsSection)} key={slot}>
        <div {...stylex.props(styles.boxedHeading)}>
          {formatDate(group[0].date, { weekday: 'long', day: 'numeric', month: 'long' })} · {formatTime(group[0].start_minute)} a {formatTime(group[0].end_minute)} hs · {group[0].venue_name} · {group[0].event_name}
        </div>
        <div {...stylex.props(c.grid)}>
          {group.map((request) => <article {...stylex.props(c.card)} key={request.id}>
            <div {...stylex.props(c.top)}>
              <h2 {...stylex.props(c.name)}>{request.project_name}</h2>
              <ActionMenu label={`Opciones de ${request.project_name}`} actions={[
                { value: 'conversation' as const, label: 'Ver conversación y acuerdo', icon: 'M4 4h16v12H8l-4 4V4Z' },
                ...(request.status === 'pending' ? [
                  { value: 'approved' as const, label: 'Confirmar fecha', icon: 'M4 12l5 5L20 6' },
                  { value: 'rejected' as const, label: 'Rechazar solicitud', icon: 'M5 5l14 14M19 5L5 19', danger: true },
                ] : []),
              ]} onSelect={(action) => {
                if (action === 'conversation') setConversation(request)
                else { setDecisionError(''); setDecision({ request, value: action }) }
              }} />
            </div>
            {request.note && <p {...stylex.props(c.sub)}>{request.note}</p>}
            <span {...stylex.props(c.badge)}>{requestStatusLabels[request.status]}</span>
          </article>)}
        </div>
      </section>)}
      {!loading && !error && !requests.length && <div {...stylex.props(a.full, styles.emptyState)}>Todavía no hay solicitudes.</div>}
    </div>
  </>
}

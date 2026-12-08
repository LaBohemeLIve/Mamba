import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { AgreementFields } from './AgreementFields'
import { agreementDraft, agreementTypes, agreementValues, type AgreementTerms } from './agreement'
import { styles } from './appStyles'
import { artistStyles as a } from './artistsStyles'
import { venueStyles as v } from './venuesStyles'
import { supabase } from './lib/supabase'
import { notificationsChanged } from './lib/notificationEvents'
import { requestStatusLabels, type SlotRequest } from './slotRequest'
import { formatDate, formatTime } from './agenda'
type Message = { id: string; sender_name: string | null; sender_role: 'admin' | 'artista'; body: string; created_at: string }
type AgreementOption = AgreementTerms & { id: string }

export function RequestConversation({ request, admin, onClose, onChanged }: {
  request: SlotRequest; admin: boolean; onClose: () => void; onChanged: () => void
}) {
  const [messages, setMessages] = useState<Message[]>([])
  const [agreement, setAgreement] = useState<AgreementTerms | null>(null)
  const [options, setOptions] = useState<AgreementOption[]>([])
  const [draft, setDraft] = useState(() => agreementDraft())
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [readError, setReadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    async function load() {
      const [conversation, terms] = await Promise.all([
        supabase.rpc('slot_request_conversation', { p_request: request.id }),
        supabase.rpc('request_agreement', { p_request: request.id }),
      ])
      if (!active) return
      if (conversation.error || terms.error) { setError('No se pudo cargar la conversación o el acuerdo.'); return }
      const loadedMessages = conversation.data as Message[]
      setMessages(loadedMessages)
      setAgreement(terms.data as AgreementTerms | null)
      const lastMessage = loadedMessages.at(-1)
      if (lastMessage && document.visibilityState === 'visible' && document.hasFocus()) {
        const { data, error: failure } = await supabase.from('notifications').update({ read_at: new Date().toISOString() })
          .eq('request_id', request.id).eq('kind', 'message').is('read_at', null).lte('created_at', lastMessage.created_at).select('id')
        if (!active) return
        if (failure) setReadError(`No se pudieron marcar los mensajes como leídos: ${failure.message}`)
        else {
          setReadError('')
          if (data.length) window.dispatchEvent(new Event(notificationsChanged))
        }
      }
    }
    void load()
    const timer = window.setInterval(() => void load(), 15000)
    const refreshVisible = () => {
      if (document.visibilityState === 'visible' && document.hasFocus()) void load()
    }
    window.addEventListener('focus', refreshVisible)
    document.addEventListener('visibilitychange', refreshVisible)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshVisible)
      document.removeEventListener('visibilitychange', refreshVisible)
    }
  }, [request.id, reload])

  useEffect(() => {
    if (!admin) return
    let active = true
    void supabase.from('agreements').select('*').order('name').then(({ data, error: failure }) => {
      if (!active) return
      if (failure) setError(`No se pudieron cargar los acuerdos: ${failure.message}`)
      else setOptions(data ?? [])
    })
    return () => { active = false }
  }, [admin])

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError('')
    const { error: failure } = await supabase.rpc('send_slot_request_message', { p_request: request.id, p_body: text })
    setBusy(false)
    if (failure) setError(failure.message)
    else { setText(''); setReload((value) => value + 1) }
  }
  async function saveAgreement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError('')
    const { error: failure } = await supabase.rpc('save_request_agreement', { p_request: request.id, p_terms: agreementValues(draft) })
    setBusy(false)
    if (failure) setError(failure.message)
    else { setEditing(false); setReload((value) => value + 1) }
  }

  return <>
    <div {...stylex.props(styles.pageHeading)}>
      <div>
        <div {...stylex.props(styles.sectionKicker)}>SOLICITUDES DE FECHAS</div>
        <h1 {...stylex.props(styles.pageTitle)}>Solicitud de {request.project_name}</h1>
        <p {...stylex.props(styles.pageDescription)}>
          {formatDate(request.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {formatTime(request.start_minute)} a {formatTime(request.end_minute)} hs · {request.venue_name} · {request.event_name} · {requestStatusLabels[request.status]}
        </p>
      </div>
      <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => { onChanged(); onClose() }}>Volver a solicitudes</button>
    </div>
    <section {...stylex.props(styles.boxed)}>
    <div {...stylex.props(v.formBody)}>
      {request.note && <p {...stylex.props(a.full)}><strong>Mensaje inicial:</strong> {request.note}</p>}
      <div {...stylex.props(a.full)}>
        <h3>Acuerdo</h3>
        {agreement ? <dl>
          <dt>Nombre</dt><dd>{agreement.name}</dd>
          <dt>Tipo</dt><dd>{agreementTypes.find((item) => item.value === agreement.type)?.label ?? agreement.type}</dd>
          <dt>Mínimo de entradas</dt><dd>{agreement.minimum_tickets}</dd>
          <dt>Sonido</dt><dd>{agreement.sound_included ? 'Incluido' : `No incluido · ARS ${agreement.sound_cost}`}</dd>
          {agreement.included_consumptions && <><dt>Consumisiones</dt><dd>{agreement.included_consumptions}</dd></>}
          {agreement.description && <><dt>Descripción</dt><dd>{agreement.description}</dd></>}
          {agreement.conditions && <><dt>Condiciones</dt><dd>{agreement.conditions}</dd></>}
        </dl> : <p>Aún no se envió un acuerdo.</p>}
        {admin && request.status === 'pending' && !editing && <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => { setDraft(agreementDraft(agreement)); setEditing(true) }}>{agreement ? 'Modificar y enviar acuerdo' : 'Enviar acuerdo'}</button>}
      </div>
      {editing && <form {...stylex.props(a.full)} onSubmit={(event) => void saveAgreement(event)}>
        <div {...stylex.props(v.formBody)}>
          <label {...stylex.props(a.field, a.full)}>Usar acuerdo del catálogo
            <select {...stylex.props(a.select)} defaultValue="" onChange={(event) => {
              const selected = options.find((option) => option.id === event.target.value)
              if (selected) setDraft(agreementDraft(selected))
            }}><option value="">Acuerdo personalizado</option>{options.map((option) => <option value={option.id} key={option.id}>{option.name}</option>)}</select>
          </label>
          <AgreementFields value={draft} onChange={setDraft} />
        </div>
        <div {...stylex.props(styles.modalActions)}>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => setEditing(false)}>Cancelar</button>
          <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>Enviar acuerdo</button>
        </div>
      </form>}
      <div {...stylex.props(a.full)} aria-live="polite">
        <h3>Conversación</h3>
        {!messages.length && <p>Aún no hay mensajes.</p>}
        {messages.map((message) => <div key={message.id}>
          <strong>{message.sender_name ?? (message.sender_role === 'admin' ? 'Administrador' : 'Artista')}</strong>
          {' · '}<time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString('es-AR')}</time>
          <p>{message.body}</p>
        </div>)}
      </div>
      {request.status === 'pending' ? <form {...stylex.props(a.full)} onSubmit={(event) => void send(event)}>
        <label {...stylex.props(a.field)}>Escribir un mensaje
          <textarea {...stylex.props(a.textarea)} required maxLength={2000} value={text} onChange={(event) => setText(event.target.value)} />
        </label>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy || !text.trim()}>Enviar mensaje</button>
      </form> : <p {...stylex.props(a.full)}>Esta conversación está cerrada.</p>}
    </div>
    {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
    {readError && <div {...stylex.props(styles.modalError)} role="alert">{readError}</div>}
    </section>
  </>
}

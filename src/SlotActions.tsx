import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { ActionMenu } from './EventActions'
import { AgreementFields } from './AgreementFields'
import { agreementDraft, agreementValues, type AgreementTerms } from './agreement'
import { artistStyles as a } from './artistsStyles'
import { styles } from './appStyles'
import { slotsStyles as s } from './slotsStyles'
import { venueStyles as v } from './venuesStyles'
import { literalSearchFilter } from './artistSearch'
import { logoUrl } from './lib/drive'
import { supabase } from './lib/supabase'
import { Modal } from './Modal'
import { formatTime, type AgendaSlot } from './agenda'

type SlotAction = 'add' | 'edit' | 'clear' | 'delete'
type ArtistOption = { id: string; project_name: string; logo_file_id: string | null }
type AgreementOption = AgreementTerms & { id: string }
type SavedShow = Omit<AgreementTerms, 'name'> & { artist_id: string | null; agreement_name: string }

export function SlotMenu({ slot, onSelect }: { slot: AgendaSlot; onSelect: (action: SlotAction) => void }) {
  const occupied = slot.show_name !== null
  const actions: { value: SlotAction; label: string; icon: string; disabled?: boolean; danger?: boolean }[] = [
    { value: 'add', label: 'Agregar show', icon: 'M12 3v18M3 12h18', disabled: occupied },
    { value: 'edit', label: 'Editar show', icon: 'M4 20h4l11-11-4-4L4 16v4ZM13 7l4 4', disabled: !occupied },
    { value: 'clear', label: 'Vaciar slot', icon: 'M4 4h16v16H4zM8 12h8', disabled: !occupied },
    { value: 'delete', label: 'Eliminar slot', icon: 'M4 7h16M10 3h4m-8 4 1 13h10l1-13M10 11v5m4-5v5', danger: true },
  ]
  return <ActionMenu label={`Opciones del slot ${formatTime(slot.start_minute)} – ${formatTime(slot.end_minute)}`} actions={actions} onSelect={onSelect} occupied={occupied} />
}

export function SlotActionModal({ slot, action, onClose, onDone }: {
  slot: AgendaSlot; action: SlotAction; onClose: () => void; onDone: () => void
}) {
  if (action === 'add' || action === 'edit') return <ShowForm slot={slot} editing={action === 'edit'} onClose={onClose} onDone={onDone} />
  return <ConfirmSlotAction slot={slot} action={action} onClose={onClose} onDone={onDone} />
}

function ConfirmSlotAction({ slot, action, onClose, onDone }: {
  slot: AgendaSlot; action: 'clear' | 'delete'; onClose: () => void; onDone: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const result = await supabase.rpc('slot_action', { p_slot_id: slot.id, p_action: action, p_expected_occupied: slot.show_name !== null })
    if (result.error) { setError(`No se pudo completar la operación: ${result.error.message}`); setBusy(false); return }
    onDone()
  }
  const title = action === 'clear' ? 'Vaciar slot' : 'Eliminar slot'
  return <Modal title={title} busy={busy} onClose={onClose}>
    <form onSubmit={submit}>
      <div {...stylex.props(v.confirmBody)}>
        {action === 'clear'
          ? <>Se quitará el show <strong>{slot.show_name}</strong> y sus términos; se conservará el slot.</>
          : <>Se eliminará el slot de {formatTime(slot.start_minute)} a {formatTime(slot.end_minute)}{slot.show_name ? ` y el show ${slot.show_name} con sus términos` : ''}. Esta acción no se puede deshacer.</>}
      </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Procesando…' : title}</button>
      </div>
    </form>
  </Modal>
}

function ShowForm({ slot, editing, onClose, onDone }: {
  slot: AgendaSlot; editing: boolean; onClose: () => void; onDone: () => void
}) {
  const [artist, setArtist] = useState<ArtistOption | null>(null)
  const [artistSearch, setArtistSearch] = useState('')
  const [artists, setArtists] = useState<ArtistOption[]>([])
  const [artistsLoading, setArtistsLoading] = useState(false)
  const [artistsError, setArtistsError] = useState('')
  const [agreements, setAgreements] = useState<AgreementOption[]>([])
  const [agreementSearch, setAgreementSearch] = useState('')
  const [agreementsLoading, setAgreementsLoading] = useState(false)
  const [agreementsError, setAgreementsError] = useState('')
  const [draft, setDraft] = useState(() => agreementDraft())
  const [termsSelected, setTermsSelected] = useState(false)
  const [initialLoading, setInitialLoading] = useState(editing)
  const [initialFailure, setInitialFailure] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!editing) return
    let active = true
    async function load() {
      const { data, error: failure } = await supabase.from('slot_shows').select('*').eq('slot_id', slot.id).maybeSingle()
      if (!active) return
      if (failure) { setError(`No se pudo cargar el show: ${failure.message}`); setInitialFailure(true); setInitialLoading(false); return }
      if (!data) { setError('Este show anterior no tiene artista ni acuerdo guardados. Selecciona ambos para completarlo.'); setInitialLoading(false); return }
      const saved: SavedShow = data
      setDraft(agreementDraft({ ...saved, name: saved.agreement_name }))
      setTermsSelected(true)
      if (saved.artist_id) {
        const result = await supabase.from('artists').select('id, project_name, logo_file_id').eq('id', saved.artist_id).maybeSingle()
        if (!active) return
        if (result.error) setError(`No se pudo cargar el artista: ${result.error.message}`)
        else if (!result.data) setError('El artista ya no existe. Selecciona otro para guardar el show.')
        else setArtist(result.data)
      } else setError('El artista ya no existe. Selecciona otro para guardar el show.')
      setInitialLoading(false)
    }
    void load()
    return () => { active = false }
  }, [editing, slot.id])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      setArtistsLoading(true)
      setArtistsError('')
      let query = supabase.from('artists').select('id, project_name, logo_file_id')
      if (artistSearch.trim()) query = query.or(literalSearchFilter(artistSearch.trim(), ['project_name']))
      const { data, error: failure } = await query.order('project_name').order('id').limit(20)
      if (!active) return
      setArtistsLoading(false)
      if (failure) { setArtists([]); setArtistsError(`No se pudieron buscar artistas: ${failure.message}`); return }
      setArtists(data ?? [])
    }, 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [artistSearch])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      setAgreementsLoading(true)
      setAgreementsError('')
      let query = supabase.from('agreements').select('*')
      if (agreementSearch.trim()) query = query.or(literalSearchFilter(agreementSearch.trim(), ['name']))
      const { data, error: failure } = await query.order('name').order('id').limit(20)
      if (!active) return
      setAgreementsLoading(false)
      if (failure) { setAgreements([]); setAgreementsError(`No se pudieron buscar acuerdos: ${failure.message}`); return }
      setAgreements(data ?? [])
    }, 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [agreementSearch])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!artist || !termsSelected || !draft.name.trim() || !draft.type || draft.minimum === '' || (!draft.soundIncluded && draft.soundCost === '')) {
      setError('Selecciona un artista y completa los términos del acuerdo.')
      return
    }
    setBusy(true)
    setError('')
    const result = await supabase.rpc('save_slot_show', {
      p_slot_id: slot.id, p_artist_id: artist.id, p_terms: agreementValues(draft), p_edit: editing,
    })
    if (result.error) { setError(`No se pudo guardar el show: ${result.error.message}`); setBusy(false); return }
    onDone()
  }

  return <Modal title={editing ? 'Editar show' : 'Agregar show'} busy={busy} onClose={onClose}>
    <form onSubmit={submit}>
      {initialLoading ? <div {...stylex.props(s.loading)} role="status">Cargando show…</div> : <div {...stylex.props(s.formBody)}>
        <p {...stylex.props(s.hint, s.full)}>Slot: {formatTime(slot.start_minute)} – {formatTime(slot.end_minute)}{slot.show_name ? ` · ${slot.show_name}` : ''}</p>
        <div {...stylex.props(a.full)}>
          <label {...stylex.props(a.field)}>Buscar artista *
            <input type="search" value={artistSearch} onChange={(event) => setArtistSearch(event.target.value)} placeholder="Nombre del proyecto" />
          </label>
          {artist && <div {...stylex.props(s.selectedItem)}>
            {artist.logo_file_id && <img {...stylex.props(v.logo)} src={logoUrl(artist.logo_file_id)} alt="" referrerPolicy="no-referrer" />}
            <strong>Seleccionado: {artist.project_name}</strong>
          </div>}
          {artistsError && <p {...stylex.props(s.error)} role="alert">{artistsError}</p>}
          <div {...stylex.props(s.optionList)} aria-label="Resultados de artistas">
            {artists.map((item) => <button {...stylex.props(s.optionButton)} type="button" key={item.id} onClick={() => setArtist(item)} aria-pressed={artist?.id === item.id}>
              {item.logo_file_id && <img {...stylex.props(v.logo)} src={logoUrl(item.logo_file_id)} alt="" loading="lazy" referrerPolicy="no-referrer" />}{item.project_name}
            </button>)}
          </div>
          <p {...stylex.props(s.hint)}>{artistsLoading ? 'Buscando artistas…' : 'Se muestran hasta 20 resultados; escribe para filtrar.'}</p>
        </div>
        <div {...stylex.props(a.full)}>
          <label {...stylex.props(a.field)}>Buscar acuerdo
            <input type="search" value={agreementSearch} onChange={(event) => setAgreementSearch(event.target.value)} placeholder="Nombre del acuerdo" />
          </label>
          {agreementsError && <p {...stylex.props(s.error)} role="alert">{agreementsError}</p>}
          <div {...stylex.props(s.optionList)} aria-label="Resultados de acuerdos">
            {agreements.map((item) => <button {...stylex.props(s.optionButton)} type="button" key={item.id} onClick={() => { setDraft(agreementDraft(item)); setTermsSelected(true) }}>{item.name}</button>)}
          </div>
          <p {...stylex.props(s.hint)}>{agreementsLoading ? 'Buscando acuerdos…' : 'Se muestran hasta 20 resultados; escribe para filtrar.'}</p>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => { setDraft(agreementDraft()); setTermsSelected(true) }}>Crear acuerdo personalizado</button>
        </div>
        {termsSelected && <>
          <p {...stylex.props(s.hint, s.full)}>Estos términos pertenecen solo a este show. Cambiarlos no modifica el catálogo.</p>
          <AgreementFields value={draft} onChange={setDraft} />
        </>}
      </div>}
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy || initialLoading || initialFailure}>{busy ? 'Guardando…' : 'Guardar show'}</button>
      </div>
    </form>
  </Modal>
}

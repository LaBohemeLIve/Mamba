import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { artistStyles as a } from './artistsStyles'
import { venueStyles as v } from './venuesStyles'
import { Modal } from './Modal'
import { supabase } from './lib/supabase'
import { literalSearchFilter } from './artistSearch'

type Contact = {
  id: string
  name: string | null
  category: 'artist' | 'other'
  artist_id: string | null
  project_name: string | null
  linked_project: string | null
  phones: string[]
  emails: string[]
  labels: string[]
  notes: string | null
}
type ArtistOption = { id: string; project_name: string; contact_name: string | null; phone: string | null }

const lines = (value: string) => [...new Set(value.split('\n').map((item) => item.trim()).filter(Boolean))]

export function Contacts({ onOpenArtist }: { onOpenArtist: (id: string) => void }) {
  const [contacts, setContacts] = useState<Contact[]>([])
  const [labels, setLabels] = useState<string[]>([])
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [label, setLabel] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(25)
  const [total, setTotal] = useState(0)
  const [editing, setEditing] = useState<Contact | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Contact | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(0) }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      const [list, tags] = await Promise.all([
        supabase.rpc('list_contacts', { search, category_filter: category, label_filter: label, page_number: page, page_size: pageSize }),
        supabase.rpc('contact_labels'),
      ])
      if (!active) return
      const failure = list.error ?? tags.error
      if (failure) { setError(`No se pudieron cargar los contactos: ${failure.message}`); setLoading(false); return }
      if (!list.data || !Array.isArray(list.data.items) || typeof list.data.total !== 'number' || !Array.isArray(tags.data)) {
        setError('El servidor devolvió datos de contactos inválidos.'); setLoading(false); return
      }
      if (page > 0 && page * pageSize >= list.data.total) {
        setPage(Math.max(0, Math.ceil(list.data.total / pageSize) - 1)); return
      }
      setContacts(list.data.items)
      setTotal(list.data.total)
      setLabels(tags.data)
      setError('')
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [search, category, label, page, pageSize, reload])

  const refresh = () => setReload((value) => value + 1)
  const pages = Math.max(1, Math.ceil(total / pageSize))

  async function remove() {
    if (!deleting) return
    setBusy(true); setActionError('')
    const { data, error: failure } = await supabase.from('contacts').delete().eq('id', deleting.id).select('id').maybeSingle()
    if (failure || !data) { setActionError(failure?.message ?? 'El contacto ya no existe o no tienes permiso.'); setBusy(false); return }
    setDeleting(null); setBusy(false); setNotice('Contacto eliminado. El artista vinculado no se eliminó.'); refresh()
  }

  return <>
    <div {...stylex.props(styles.pageHeading)}><div><div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
      <h1 {...stylex.props(styles.pageTitle)}>Contactos</h1>
      <p {...stylex.props(styles.pageDescription)}>Agenda de contactos y proyectos artísticos.</p></div></div>
    {editing && <ContactForm key={editing === 'new' ? 'new' : editing.id} contact={editing === 'new' ? null : editing}
      onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setNotice('Contacto guardado.'); refresh() }} />}
    {deleting && <Modal title="Eliminar contacto" busy={busy} onClose={() => setDeleting(null)}>
      <div {...stylex.props(v.confirmBody)}>¿Eliminar este contacto? El artista vinculado no se eliminará.</div>
      {actionError && <div {...stylex.props(styles.modalError)} role="alert">{actionError}</div>}
      <div {...stylex.props(styles.modalActions)}><button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => setDeleting(null)}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => void remove()}>Eliminar</button></div>
    </Modal>}
    <div {...stylex.props(v.toolbar)}>
      <input {...stylex.props(v.search)} type="search" aria-label="Buscar contactos" placeholder="Buscar nombre, proyecto, teléfono o correo" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
      <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => { setNotice(''); setEditing('new') }}>Nuevo contacto</button>
    </div>
    <div {...stylex.props(a.filters)} aria-label="Filtros de contactos">
      <label {...stylex.props(a.filterLabel)}>Categoría<select value={category} onChange={(event) => { setCategory(event.target.value); setPage(0) }}>
        <option value="">Todas</option><option value="artist">Artista</option><option value="other">No artista</option><option value="pending">Artistas pendientes de vínculo</option>
      </select></label>
      <label {...stylex.props(a.filterLabel)}>Etiqueta<select value={label} onChange={(event) => { setLabel(event.target.value); setPage(0) }}>
        <option value="">Todas</option>{labels.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>
      <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => { setSearchInput(''); setSearch(''); setCategory(''); setLabel(''); setPage(0) }}>Limpiar filtros</button>
    </div>
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error} <button type="button" {...stylex.props(styles.button, styles.secondary)} onClick={refresh}>Reintentar lista</button></div>}
    {notice && <div {...stylex.props(styles.flash)} role="status">{notice}</div>}
    <section {...stylex.props(styles.boxed)} aria-busy={loading || busy}>
      <div {...stylex.props(a.tableWrap)}><table {...stylex.props(a.table)}>
        <thead><tr>{['Nombre', 'Categoría', 'Proyecto', 'Teléfono / correo', 'Etiquetas', 'Acciones'].map((heading) => <th {...stylex.props(v.th)} key={heading}>{heading}</th>)}</tr></thead>
        <tbody>{contacts.map((contact) => <tr key={contact.id}>
          <td {...stylex.props(v.td, v.name)}>{contact.name ?? 'Sin nombre'}</td>
          <td {...stylex.props(v.td)}>{contact.category === 'artist' ? 'Artista' : 'No artista'}</td>
          <td {...stylex.props(v.td)}>{contact.category !== 'artist' ? '—' : contact.artist_id && contact.linked_project
            ? <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => { if (contact.artist_id) onOpenArtist(contact.artist_id) }}>{contact.linked_project}</button>
            : `${contact.project_name ?? 'Sin proyecto'} (pendiente)`}</td>
          <td {...stylex.props(v.td)}>{contact.phones.map((item, index) => <div key={`${index}-${item}`}>{item}</div>)}{contact.emails.map((item, index) => <div key={`${index}-${item}`}>{item}</div>)}</td>
          <td {...stylex.props(v.td)}>{contact.labels.join(', ') || '—'}</td>
          <td {...stylex.props(v.td)}><div {...stylex.props(v.actions)}>
            <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setEditing(contact)}>Editar</button>
            <button {...stylex.props(styles.button, styles.secondary, v.danger)} type="button" onClick={() => { setActionError(''); setDeleting(contact) }}>Eliminar</button>
          </div></td>
        </tr>)}</tbody>
      </table></div>
      {!loading && !error && !contacts.length && <div {...stylex.props(styles.emptyState)}>No hay contactos para estos filtros.</div>}
      <div {...stylex.props(v.pagination)}><span>{total} contactos</span><div {...stylex.props(v.paginationButtons)}>
        <label {...stylex.props(a.pageSizeLabel)}>Por página<select aria-label="Contactos por página" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0) }}>
          {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Anterior</button>
        <span>Página {page + 1} de {pages}</span>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={page + 1 >= pages || loading} onClick={() => setPage(page + 1)}>Siguiente</button>
      </div></div>
    </section>
  </>
}

function ContactForm({ contact, onClose, onSaved }: { contact: Contact | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(contact?.name ?? '')
  const [category, setCategory] = useState<'artist' | 'other'>(contact?.category ?? 'other')
  const [project, setProject] = useState(contact?.linked_project ?? contact?.project_name ?? '')
  const [artistId, setArtistId] = useState(contact?.artist_id ?? '')
  const [phones, setPhones] = useState(contact?.phones.join('\n') ?? '')
  const [emails, setEmails] = useState(contact?.emails.join('\n') ?? '')
  const [labels, setLabels] = useState(contact?.labels.join('\n') ?? '')
  const [notes, setNotes] = useState(contact?.notes ?? '')
  const [options, setOptions] = useState<ArtistOption[]>([])
  const [optionsFor, setOptionsFor] = useState('')
  const [source, setSource] = useState<Record<string, string> | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [lookupError, setLookupError] = useState('')
  const [sourceError, setSourceError] = useState('')

  useEffect(() => {
    if (!contact) return
    let active = true
    void supabase.from('contacts').select('source_data').eq('id', contact.id).single().then(({ data, error: failure }) => {
      if (!active) return
      if (failure) setSourceError(`No se pudieron cargar los datos originales: ${failure.message}`)
      else if (data.source_data) setSource(data.source_data)
    })
    return () => { active = false }
  }, [contact])

  useEffect(() => {
    if (category !== 'artist' || !project.trim()) return
    let active = true
    const timer = window.setTimeout(() => {
      void supabase.from('artists').select('id, project_name, contact_name, phone').or(literalSearchFilter(project.trim(), ['project_name']))
        .order('project_name').limit(50).then(({ data, error: failure }) => {
          if (!active) return
          if (failure) { setLookupError(`No se pudieron buscar artistas: ${failure.message}`); setOptions([]) }
          else { setOptions(data); setOptionsFor(project.trim()); setLookupError('') }
        })
    }, 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [category, project])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim() && !phones.trim() && !emails.trim()) { setError('Indica al menos un nombre, teléfono o correo.'); return }
    if (category === 'artist' && !project.trim() && !artistId) { setError('Indica el proyecto artístico.'); return }
    setBusy(true); setError('')
    const { error: failure } = await supabase.rpc('save_contact', { item: {
      ...(contact ? { id: contact.id } : {}), name, category, project_name: project,
      artist_id: artistId || null, phones: lines(phones), emails: lines(emails), labels: lines(labels), notes,
    } })
    if (failure) { setError(`No se pudo guardar el contacto: ${failure.message}`); setBusy(false); return }
    onSaved()
  }

  return <Modal title={contact ? 'Editar contacto' : 'Nuevo contacto'} busy={busy} onClose={onClose}>
    <form onSubmit={save}><div {...stylex.props(v.formBody)}>
      <label {...stylex.props(v.field, v.fullRow)}>Nombre<input autoFocus value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label {...stylex.props(v.field, v.fullRow)}>Categoría<select {...stylex.props(a.select)} value={category} onChange={(event) => { setCategory(event.target.value === 'artist' ? 'artist' : 'other'); setArtistId('') }}>
        <option value="other">No artista</option><option value="artist">Artista</option></select></label>
      {category === 'artist' && <>
        <label {...stylex.props(v.field, v.fullRow)}>Proyecto artístico<input maxLength={120} value={project} onChange={(event) => { setProject(event.target.value); setArtistId('') }} />
          <span {...stylex.props(v.hint)}>Se vincula por nombre exacto; si no existe, se crea. Las coincidencias múltiples quedan pendientes.</span></label>
        {project.trim() === optionsFor && options.length > 0 && <label {...stylex.props(v.field, v.fullRow)}>Seleccionar artista existente
          <select {...stylex.props(a.select)} value={artistId} onChange={(event) => setArtistId(event.target.value)}>
            <option value="">Vinculación automática</option>
            {artistId && !options.some((option) => option.id === artistId) && <option value={artistId}>{contact?.linked_project} · {artistId.slice(0, 8)}</option>}
            {options.map((option) => <option key={option.id} value={option.id}>{[option.project_name, option.contact_name, option.phone, option.id.slice(0, 8)].filter(Boolean).join(' · ')}</option>)}
          </select></label>}
      </>}
      <label {...stylex.props(v.field)}>Teléfonos (uno por línea)<textarea {...stylex.props(a.textarea)} value={phones} onChange={(event) => setPhones(event.target.value)} /></label>
      <label {...stylex.props(v.field)}>Correos (uno por línea)<textarea {...stylex.props(a.textarea)} value={emails} onChange={(event) => setEmails(event.target.value)} /></label>
      <label {...stylex.props(v.field, v.fullRow)}>Etiquetas (una por línea)<textarea {...stylex.props(a.textarea)} value={labels} onChange={(event) => setLabels(event.target.value)} /></label>
      <label {...stylex.props(v.field, v.fullRow)}>Notas<textarea {...stylex.props(a.textarea)} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      {source && <details {...stylex.props(v.fullRow)}><summary>Datos originales importados</summary>
        {Object.entries(source).filter(([, value]) => value.trim()).map(([key, value]) => <p key={key}><strong>{key}:</strong> {value}</p>)}
      </details>}
    </div>
      {lookupError && <div {...stylex.props(styles.modalError)} role="alert">{lookupError}</div>}
      {sourceError && <div {...stylex.props(styles.modalError)} role="alert">{sourceError}</div>}
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}><button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar contacto'}</button></div>
    </form>
  </Modal>
}

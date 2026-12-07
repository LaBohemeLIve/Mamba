import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { artistStyles as a } from './artistsStyles'
import { venueStyles as v } from './venuesStyles'
import { Modal } from './Modal'
import { supabase } from './lib/supabase'
import { literalSearchFilter } from './artistSearch'
import { ActionMenu } from './EventActions'
import { contactStyles as c } from './contactsStyles'
import { BulkLabelModal, LabelChips, LabelsTab } from './ContactLabels'
import type { LabelInfo } from './contactLabels'
import { splitPhoneEntries, whatsappNumber } from './contactPhone'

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
  archived_at: string | null
}
type ArtistOption = { id: string; project_name: string; contact_name: string | null; phone: string | null }

const lines = (value: string) => [...new Set(value.split('\n').map((item) => item.trim()).filter(Boolean))]

type Tab = 'contacts' | 'labels' | 'archived'
const tabs: { id: Tab; label: string }[] = [{ id: 'contacts', label: 'Contactos' }, { id: 'labels', label: 'Etiquetas' }, { id: 'archived', label: 'Archivados' }]

export function Contacts({ onOpenArtist }: { onOpenArtist: (id: string) => void }) {
  const [tab, setTab] = useState<Tab>('contacts')
  return <>
    <div {...stylex.props(styles.pageHeading)}><div><div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
      <h1 {...stylex.props(styles.pageTitle)}>Contactos</h1>
      <p {...stylex.props(styles.pageDescription)}>Agenda de contactos y proyectos artísticos.</p></div></div>
    <div {...stylex.props(c.tabs)} role="tablist" aria-label="Secciones de contactos">
      {tabs.map((item) => <button key={item.id} {...stylex.props(c.tab, tab === item.id && c.tabActive)} type="button" role="tab" aria-selected={tab === item.id}
        onClick={() => setTab(item.id)}>{item.label}</button>)}
    </div>
    {tab === 'labels' ? <LabelsTab /> : <ContactList key={tab} archived={tab === 'archived'} onOpenArtist={onOpenArtist} />}
  </>
}

function ContactList({ archived, onOpenArtist }: { archived: boolean; onOpenArtist: (id: string) => void }) {
  const [contacts, setContacts] = useState<Contact[]>([])
  const [labels, setLabels] = useState<LabelInfo[]>([])
  const [tagging, setTagging] = useState<string[] | null>(null)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [label, setLabel] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(25)
  const [total, setTotal] = useState(0)
  const [editing, setEditing] = useState<Contact | 'new' | null>(null)
  const [deleting, setDeleting] = useState<string[] | null>(null)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [mutationError, setMutationError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (searchInput.trim() === search) return
    const timer = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(0); setSelected(new Set()) }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput, search])

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      const [list, tags] = await Promise.all([
        supabase.rpc('list_contacts', { search, category_filter: category, label_filter: label, page_number: page, page_size: pageSize, archived }),
        supabase.rpc('contact_label_stats'),
      ])
      if (!active) return
      const failure = list.error ?? tags.error
      if (failure) { setError(`No se pudieron cargar los contactos: ${failure.message}`); setLoading(false); return }
      if (!list.data || !Array.isArray(list.data.items) || typeof list.data.total !== 'number' || !Array.isArray(tags.data)) {
        setError('El servidor devolvió datos de contactos inválidos.'); setLoading(false); return
      }
      if (label && !tags.data.some((item: LabelInfo) => item.name === label)) { setLabel(''); setPage(0); return }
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
  }, [search, category, label, page, pageSize, reload, archived])

  const labelInfo = new Map(labels.map((item) => [item.name, item]))
  const refresh = () => { setSelected(new Set()); setReload((value) => value + 1) }
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const selectionDisabled = loading || busy || Boolean(error) || searchInput.trim() !== search
  const selectedCount = contacts.filter((contact) => selected.has(contact.id)).length
  const allSelected = contacts.length > 0 && selectedCount === contacts.length

  function toggleSelected(id: string) {
    setSelected((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function setArchived(ids: string[], value: boolean) {
    setBusy(true); setActionError(''); setMutationError('')
    const { data, error: failure } = await supabase.from('contacts').update({ archived_at: value ? new Date().toISOString() : null }).in('id', ids).select('id')
    setBusy(false)
    if (failure || !data) { setMutationError(failure?.message ?? 'No se pudo actualizar los contactos.'); return }
    setNotice(`${data.length} ${data.length === 1 ? 'contacto' : 'contactos'} ${value ? 'archivado' : 'restaurado'}${data.length === 1 ? '' : 's'}.`)
    refresh()
  }

  async function remove() {
    if (!deleting) return
    setBusy(true); setActionError(''); setMutationError('')
    const { data, error: failure } = await supabase.from('contacts').delete().in('id', deleting).select('id')
    if (failure || !data) { setActionError(failure?.message ?? 'No se pudieron eliminar los contactos.'); setBusy(false); return }
    if (data.length !== deleting.length) {
      setMutationError(`Se eliminaron ${data.length} de ${deleting.length} contactos; los restantes ya no existen o no tienes permiso.`)
      setNotice('')
    } else {
      setNotice(`${data.length} ${data.length === 1 ? 'contacto eliminado' : 'contactos eliminados'}. Los artistas vinculados no se eliminaron.`)
    }
    setDeleting(null); setBusy(false); refresh()
  }

  return <>
    {editing && <ContactForm key={editing === 'new' ? 'new' : editing.id} contact={editing === 'new' ? null : editing}
      onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setNotice('Contacto guardado.'); refresh() }} />}
    {tagging && <BulkLabelModal ids={tagging} labels={labels} onClose={() => setTagging(null)}
      onDone={(message) => { setTagging(null); setNotice(message); refresh() }} />}
    {deleting && <Modal title={deleting.length === 1 ? 'Eliminar contacto' : 'Eliminar contactos'} busy={busy} onClose={() => setDeleting(null)}>
      <div {...stylex.props(v.confirmBody)}>¿Eliminar {deleting.length === 1 ? 'este contacto' : `los ${deleting.length} contactos seleccionados`}? Esta acción no se puede deshacer. Los artistas vinculados no se eliminarán.</div>
      {actionError && <div {...stylex.props(styles.modalError)} role="alert">{actionError}</div>}
      <div {...stylex.props(styles.modalActions)}><button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => setDeleting(null)}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => void remove()}>Eliminar</button></div>
    </Modal>}
    <div {...stylex.props(v.toolbar)}>
      <input {...stylex.props(v.search)} type="search" aria-label="Buscar contactos" placeholder="Buscar nombre, proyecto, teléfono o correo" value={searchInput} onChange={(event) => { setSelected(new Set()); setSearchInput(event.target.value) }} />
    </div>
    <div {...stylex.props(a.filters)} aria-label="Filtros de contactos">
      <label {...stylex.props(a.filterLabel)}>Categoría<select value={category} onChange={(event) => { setSelected(new Set()); setCategory(event.target.value); setPage(0) }}>
        <option value="">Todas</option><option value="artist">Artista</option><option value="other">No artista</option><option value="pending">Artistas pendientes de vínculo</option>
      </select></label>
      <label {...stylex.props(a.filterLabel)}>Etiqueta<select value={label} onChange={(event) => { setSelected(new Set()); setLabel(event.target.value); setPage(0) }}>
        <option value="">Todas</option>{labels.filter((item) => item.count > 0).map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
      </select></label>
      <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => { setSelected(new Set()); setSearchInput(''); setSearch(''); setCategory(''); setLabel(''); setPage(0) }}>Limpiar filtros</button>
    </div>
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error} <button type="button" {...stylex.props(styles.button, styles.secondary)} onClick={refresh}>Reintentar lista</button></div>}
    {mutationError && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{mutationError}</div>}
    {notice && <div {...stylex.props(styles.flash)} role="status">{notice}</div>}
    <section {...stylex.props(styles.boxed)} aria-busy={loading || busy}>
      <div {...stylex.props(c.actionBar)}>
        <span {...stylex.props(c.selectionInfo)} aria-live="polite">{selectedCount > 0 ? `${selectedCount} seleccionado${selectedCount === 1 ? '' : 's'}` : 'Selecciona contactos para acciones masivas'}</span>
        <div {...stylex.props(c.iconGroup)}>
          <IconButton label="Etiquetar seleccionados" disabled={selectionDisabled || selectedCount === 0} onClick={() => setTagging(contacts.filter((contact) => selected.has(contact.id)).map((contact) => contact.id))}
            path="M3 12V4h8l10 10-8 8L3 12ZM7.5 8.5h.01" />
          <IconButton label={archived ? 'Restaurar seleccionados' : 'Archivar seleccionados'} disabled={selectionDisabled || selectedCount === 0}
            onClick={() => void setArchived(contacts.filter((contact) => selected.has(contact.id)).map((contact) => contact.id), !archived)}
            path={archived ? 'M4 12a8 8 0 1 0 3-6.2M4 4v5h5' : 'M3 5h18v4H3zM5 9v10h14V9M10 13h4'} />
          <IconButton label="Eliminar seleccionados" danger disabled={selectionDisabled || selectedCount === 0}
            onClick={() => { setActionError(''); setDeleting(contacts.filter((contact) => selected.has(contact.id)).map((contact) => contact.id)) }} path="M4 7h16M10 3h4m-8 4 1 13h10l1-13M10 11v5m4-5v5" />
          {!archived && <IconButton label="Nuevo contacto" primary disabled={busy} onClick={() => { setNotice(''); setEditing('new') }} path="M12 5v14M5 12h14" />}
        </div>
      </div>
      <div {...stylex.props(a.tableWrap)}><table {...stylex.props(a.table)}>
        <thead><tr><th {...stylex.props(v.th)}><input {...stylex.props(c.checkbox)} type="checkbox" aria-label="Seleccionar todos los contactos de esta página"
          checked={allSelected} disabled={selectionDisabled || !contacts.length}
          ref={(element) => { if (element) element.indeterminate = selectedCount > 0 && !allSelected }}
          onChange={() => setSelected(allSelected ? new Set() : new Set(contacts.map((contact) => contact.id)))} /></th>
          {['Nombre', 'Categoría', 'Proyecto', 'Teléfono / correo', 'Etiquetas', 'Acciones'].map((heading) => <th {...stylex.props(v.th)} key={heading}>{heading}</th>)}</tr></thead>
        <tbody>{contacts.map((contact) => <tr key={contact.id}>
          <td {...stylex.props(v.td)}><input {...stylex.props(c.checkbox)} type="checkbox" aria-label={`Seleccionar ${contact.name ?? 'contacto sin nombre'}`}
            checked={selected.has(contact.id)} disabled={selectionDisabled} onChange={() => toggleSelected(contact.id)} /></td>
          <td {...stylex.props(v.td, v.name)}>{contact.name ?? 'Sin nombre'}</td>
          <td {...stylex.props(v.td)}>{contact.category === 'artist' ? 'Artista' : 'No artista'}</td>
          <td {...stylex.props(v.td)}>{contact.category !== 'artist' ? '—' : contact.artist_id && contact.linked_project
            ? <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => { if (contact.artist_id) onOpenArtist(contact.artist_id) }}>{contact.linked_project}</button>
            : `${contact.project_name ?? 'Sin proyecto'} (pendiente)`}</td>
          <td {...stylex.props(v.td)}>{splitPhoneEntries(contact.phones).map((item, index) => {
            const number = whatsappNumber(item)
            return <div {...stylex.props(c.phone)} key={`${index}-${item}`}><span>{item}</span>
              {number ? <a {...stylex.props(c.whatsapp)} href={`https://wa.me/${number}`} target="_blank" rel="noopener noreferrer" aria-label={`Enviar WhatsApp a ${item}`} title="Enviar WhatsApp">
                <svg {...stylex.props(c.whatsappIcon)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 11.5a8.5 8.5 0 0 1-12.6 7.4L4 20l1.1-3.4A8.5 8.5 0 1 1 20 11.5Z" />
                  <path d="M8.5 8.1c.3-.4.8-.5 1.1-.1l1 1.4c.2.3.2.6-.1.9l-.5.6a7 7 0 0 0 2.8 2.8l.6-.5c.3-.3.6-.3.9-.1l1.4 1c.4.3.3.8-.1 1.1-.5.5-1.1.7-1.8.5-2.6-.8-5.3-3.5-6.1-6.1-.2-.7 0-1.3.8-1.5Z" />
                </svg>
              </a> : <span {...stylex.props(v.hint)}>Número incompleto o inválido para WhatsApp</span>}
            </div>
          })}{contact.emails.map((item, index) => <div key={`${index}-${item}`}>{item}</div>)}</td>
          <td {...stylex.props(v.td)}><LabelChips names={contact.labels} info={labelInfo} /></td>
          <td {...stylex.props(v.td)}><div {...stylex.props(v.actions)}>
            <ActionMenu label={`Opciones de ${contact.name ?? 'contacto sin nombre'}`} actions={[
              ...(archived
                ? [{ value: 'unarchive' as const, label: 'Restaurar', icon: 'M4 12a8 8 0 1 0 3-6.2M4 4v5h5' }]
                : [{ value: 'edit' as const, label: 'Editar', icon: 'M4 20h4l11-11-4-4L4 16v4ZM13 7l4 4' },
                  { value: 'archive' as const, label: 'Archivar', icon: 'M3 5h18v4H3zM5 9v10h14V9M10 13h4' }]),
              { value: 'delete' as const, label: 'Eliminar', icon: 'M4 7h16M10 3h4m-8 4 1 13h10l1-13M10 11v5m4-5v5', danger: true },
            ]} onSelect={(action) => { if (action === 'edit') setEditing(contact); else if (action === 'archive' || action === 'unarchive') void setArchived([contact.id], action === 'archive'); else { setActionError(''); setDeleting([contact.id]) } }} />
          </div></td>
        </tr>)}</tbody>
      </table></div>
      {!loading && !error && !contacts.length && <div {...stylex.props(styles.emptyState)}>{archived ? 'No hay contactos archivados.' : 'No hay contactos para estos filtros.'}</div>}
      <div {...stylex.props(v.pagination)}><span>{total} contactos</span><div {...stylex.props(v.paginationButtons)}>
        <label {...stylex.props(a.pageSizeLabel)}>Por página<select aria-label="Contactos por página" value={pageSize} onChange={(event) => { setSelected(new Set()); setPageSize(Number(event.target.value)); setPage(0) }}>
          {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={page === 0 || loading} onClick={() => { setSelected(new Set()); setPage(page - 1) }}>Anterior</button>
        <span>Página {page + 1} de {pages}</span>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={page + 1 >= pages || loading} onClick={() => { setSelected(new Set()); setPage(page + 1) }}>Siguiente</button>
      </div></div>
    </section>
  </>
}

function IconButton({ label, path, onClick, disabled, danger, primary }: {
  label: string; path: string; onClick: () => void; disabled?: boolean; danger?: boolean; primary?: boolean
}) {
  return <button {...stylex.props(styles.button, primary ? styles.primary : styles.secondary, c.iconButton, danger && v.danger)} type="button"
    aria-label={label} title={label} disabled={disabled} onClick={onClick}>
    <svg {...stylex.props(c.buttonIcon)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
  </button>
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
    if (phones !== (contact?.phones.join('\n') ?? '') && lines(phones).some((phone) => !whatsappNumber(phone))) {
      setError('Revisa los teléfonos: ingresa uno por línea, con código de área y entre 10 y 12 dígitos, o con prefijo 549 y entre 13 y 15 dígitos en total.')
      return
    }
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
      <label {...stylex.props(v.field, v.fullRow)}>Teléfonos (uno por línea)<textarea {...stylex.props(a.textarea)} value={phones} onChange={(event) => setPhones(event.target.value)} />
        <span {...stylex.props(v.hint)}>Incluye el código de área. WhatsApp agrega 549 si no está presente.</span></label>
      <label {...stylex.props(v.field, v.fullRow)}>Correos (uno por línea)<textarea {...stylex.props(a.textarea)} value={emails} onChange={(event) => setEmails(event.target.value)} /></label>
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

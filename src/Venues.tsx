import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { venueStyles as v } from './venuesStyles'
import { supabase } from './lib/supabase'
import { Modal } from './Modal'

type Venue = {
  id: string
  name: string
  city: string | null
  address: string | null
  logo_file_id: string | null
  created_at: string
}

type SortColumn = 'name' | 'city' | 'created_at'

const pageSize = 10
const columns = 'id, name, city, address, logo_file_id, created_at'
const maxLogoBytes = 2 * 1024 * 1024
const logoTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

const logoUrl = (fileId: string) => `https://lh3.googleusercontent.com/d/${fileId}=s96`

async function callDrive(body: FormData) {
  const { data, error } = await supabase.functions.invoke('drive', { body })
  if (error) {
    const response = (error as { context?: Response }).context
    const detail = response ? await response.json().catch(() => null) : null
    throw new Error(detail?.error ?? 'No se pudo comunicar con Google Drive.')
  }
  return data as { fileId?: string }
}

function driveForm(action: 'upload' | 'delete', extra: Record<string, string | File>) {
  const form = new FormData()
  form.set('folder', 'venues')
  form.set('action', action)
  Object.entries(extra).forEach(([key, value]) => form.set(key, value))
  return form
}

const uploadLogo = async (file: File) => {
  const { fileId } = await callDrive(driveForm('upload', { file }))
  if (!fileId) throw new Error('Google Drive no devolvió el archivo.')
  return fileId
}

const deleteLogo = (fileId: string) => callDrive(driveForm('delete', { fileId })).catch(() => undefined)

export function Venues({ onFeedback }: { onFeedback: (message: string) => void }) {
  const [venues, setVenues] = useState<Venue[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<{ column: SortColumn; ascending: boolean }>({ column: 'name', ascending: true })
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Venue | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Venue | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(0)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      let query = supabase.from('venues').select(columns, { count: 'exact' })
      const term = search.replace(/[%,()*\\]/g, ' ').trim()
      if (term) query = query.or(`name.ilike.%${term}%,city.ilike.%${term}%,address.ilike.%${term}%`)
      const { data, count, error } = await query
        .order(sort.column, { ascending: sort.ascending })
        .order('id')
        .range(page * pageSize, page * pageSize + pageSize - 1)
      if (cancelled) return
      setLoading(false)
      if (error) return onFeedback('No pudimos cargar los venues.')
      setVenues(data as Venue[])
      setTotal(count ?? 0)
    }
    void load()
    return () => { cancelled = true }
  }, [page, search, sort, reload, onFeedback])

  const refresh = useCallback(() => setReload((value) => value + 1), [])
  const pages = Math.max(1, Math.ceil(total / pageSize))

  function toggleSort(column: SortColumn) {
    setSort((current) => ({ column, ascending: current.column === column ? !current.ascending : true }))
    setPage(0)
  }

  async function remove(venue: Venue) {
    setDeleteBusy(true)
    setDeleteError('')
    const { error } = await supabase.from('venues').delete().eq('id', venue.id)
    if (error) {
      setDeleteError(`No pudimos eliminar el venue: ${error.message}`)
      setDeleteBusy(false)
      return
    }
    if (venue.logo_file_id) await deleteLogo(venue.logo_file_id)
    if (venues.length === 1 && page > 0) setPage(page - 1)
    setDeleteBusy(false)
    setDeleting(null)
    onFeedback('Venue eliminado.')
    refresh()
  }

  function header(column: SortColumn, label: string, hideOnMobile = false) {
    const active = sort.column === column
    return (
      <th {...stylex.props(v.th, hideOnMobile && v.hideOnMobile)} aria-sort={active ? (sort.ascending ? 'ascending' : 'descending') : 'none'}>
        <button {...stylex.props(v.sortButton)} type="button" onClick={() => toggleSort(column)}>
          {label}<span aria-hidden="true">{active ? (sort.ascending ? '↑' : '↓') : ''}</span>
        </button>
      </th>
    )
  }

  return (
    <>
      <div {...stylex.props(styles.pageHeading)}>
        <div>
          <div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
          <h1 {...stylex.props(styles.pageTitle)}>Venues</h1>
          <p {...stylex.props(styles.pageDescription)}>Gestiona los lugares donde se realizan los eventos.</p>
        </div>
      </div>
      {editing && (
        <VenueForm
          key={editing === 'new' ? 'new' : editing.id}
          venue={editing === 'new' ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={(message) => { setEditing(null); onFeedback(message); refresh() }}
        />
      )}
      {deleting && (
        <Modal title="Eliminar venue" onClose={() => setDeleting(null)} busy={deleteBusy}>
          <div {...stylex.props(v.confirmBody)}>
            ¿Eliminar el venue <strong>{deleting.name}</strong>? Esta acción no se puede deshacer.
          </div>
          {deleteError && <div {...stylex.props(styles.modalError)} role="alert">{deleteError}</div>}
          <div {...stylex.props(styles.modalActions)}>
            <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={deleteBusy} onClick={() => setDeleting(null)}>Cancelar</button>
            <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={deleteBusy} onClick={() => void remove(deleting)}>{deleteBusy ? 'Eliminando…' : 'Eliminar venue'}</button>
          </div>
        </Modal>
      )}
      <div {...stylex.props(v.toolbar)}>
        <input {...stylex.props(v.search)} type="search" value={searchInput} placeholder="Buscar por nombre, ciudad o dirección" aria-label="Buscar venues" onChange={(event) => setSearchInput(event.target.value)} />
        <button {...stylex.props(styles.button, styles.primary)} type="button" onClick={() => setEditing('new')}>Nuevo venue</button>
      </div>
      <section {...stylex.props(styles.boxed)} aria-busy={loading}>
        <table {...stylex.props(v.table)}>
          <thead>
            <tr>
              <th {...stylex.props(v.th, v.logoCell)}><span {...stylex.props(styles.srOnly)}>Logo</span></th>
              {header('name', 'Nombre')}
              {header('city', 'Ciudad', true)}
              {header('created_at', 'Creado', true)}
              <th {...stylex.props(v.th)}><span {...stylex.props(styles.srOnly)}>Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {venues.map((venue) => (
              <tr key={venue.id}>
                <td {...stylex.props(v.td)}>
                  {venue.logo_file_id
                    ? <img {...stylex.props(v.logo)} src={logoUrl(venue.logo_file_id)} alt={`Logo de ${venue.name}`} loading="lazy" referrerPolicy="no-referrer" />
                    : <span {...stylex.props(v.logoPlaceholder)} aria-hidden="true">{venue.name.slice(0, 2).toUpperCase()}</span>}
                </td>
                <td {...stylex.props(v.td)}>
                  <div {...stylex.props(v.name)}>{venue.name}</div>
                  {venue.address && <div {...stylex.props(v.muted)}>{venue.address}</div>}
                </td>
                <td {...stylex.props(v.td, v.hideOnMobile)}>{venue.city ?? '—'}</td>
                <td {...stylex.props(v.td, v.hideOnMobile, v.muted)}>{new Date(venue.created_at).toLocaleDateString('es')}</td>
                <td {...stylex.props(v.td)}>
                  <div {...stylex.props(v.actions)}>
                    <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setEditing(venue)}>Editar</button>
                    <button {...stylex.props(styles.button, styles.secondary, v.danger)} type="button" onClick={() => { setDeleteError(''); setDeleting(venue) }}>Eliminar</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && venues.length === 0 && <div {...stylex.props(styles.emptyState)}>{search ? 'Ningún venue coincide con la búsqueda.' : 'Aún no hay venues. Crea el primero.'}</div>}
        <div {...stylex.props(v.pagination)}>
          <span>{total} {total === 1 ? 'venue' : 'venues'}</span>
          <div {...stylex.props(v.paginationButtons)}>
            <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
            <span>Página {page + 1} de {pages}</span>
            <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Siguiente</button>
          </div>
        </div>
      </section>
    </>
  )
}

function VenueForm({ venue, onCancel, onSaved }: {
  venue: Venue | null
  onCancel: () => void
  onSaved: (message: string) => void
}) {
  const [name, setName] = useState(venue?.name ?? '')
  const [city, setCity] = useState(venue?.city ?? '')
  const [address, setAddress] = useState(venue?.address ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  function chooseFile(next: File | null) {
    if (next && !logoTypes.includes(next.type)) return setFormError('El logo debe ser PNG, JPG, WebP o GIF.')
    if (next && next.size > maxLogoBytes) return setFormError('El logo no puede superar 2 MB.')
    setFormError('')
    setFile(next)
    setRemoveLogo(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    let newFileId: string | null = null
    try {
      if (file) newFileId = await uploadLogo(file)
      const previousId = venue?.logo_file_id ?? null
      const logo_file_id = newFileId ?? (removeLogo ? null : previousId)
      const values = { name: name.trim(), city: city.trim() || null, address: address.trim() || null, logo_file_id }
      const { error } = venue
        ? await supabase.from('venues').update(values).eq('id', venue.id)
        : await supabase.from('venues').insert(values)
      if (error) throw new Error('No pudimos guardar el venue.')
      if (previousId && previousId !== logo_file_id) await deleteLogo(previousId)
      onSaved(venue ? 'Venue actualizado.' : 'Venue creado.')
    } catch (error) {
      if (newFileId) await deleteLogo(newFileId)
      setFormError(error instanceof Error ? error.message : 'No pudimos guardar el venue.')
      setSaving(false)
    }
  }

  const currentLogo = preview ?? (!removeLogo && venue?.logo_file_id ? logoUrl(venue.logo_file_id) : null)

  return (
    <Modal title={venue ? 'Editar venue' : 'Nuevo venue'} onClose={onCancel} busy={saving}>
    <form onSubmit={submit}>
      <div {...stylex.props(v.formBody)}>
        <label {...stylex.props(v.field, v.fullRow)}>Nombre
          <input value={name} maxLength={120} required autoFocus onChange={(event) => setName(event.target.value)} />
        </label>
        <label {...stylex.props(v.field)}>Ciudad
          <input value={city} maxLength={120} onChange={(event) => setCity(event.target.value)} />
        </label>
        <label {...stylex.props(v.field)}>Dirección
          <input value={address} maxLength={240} onChange={(event) => setAddress(event.target.value)} />
        </label>
        <div {...stylex.props(v.field, v.fullRow)}>
          Logo (opcional)
          <div {...stylex.props(v.logoField)}>
            {currentLogo && <img {...stylex.props(v.logo)} src={currentLogo} alt="Logo actual" referrerPolicy="no-referrer" />}
            <input type="file" accept={logoTypes.join(',')} aria-label="Seleccionar logo" onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
            {(venue?.logo_file_id || file) && !removeLogo && (
              <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => { setFile(null); setRemoveLogo(Boolean(venue?.logo_file_id)) }}>Quitar logo</button>
            )}
          </div>
          <span {...stylex.props(v.hint)}>PNG, JPG, WebP o GIF de hasta 2 MB. Se guarda en Google Drive.</span>
        </div>
      </div>
      {formError && <div {...stylex.props(styles.modalError)} role="alert">{formError}</div>}
      <div {...stylex.props(v.formActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={onCancel} disabled={saving}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </form>
    </Modal>
  )
}

import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { venueStyles as v } from './venuesStyles'
import { artistStyles as a } from './artistsStyles'
import { AgreementFields } from './AgreementFields'
import { agreementDraft, agreementTypes, agreementValues, type AgreementTerms } from './agreement'
import { literalSearchFilter } from './artistSearch'
import { ActionMenu } from './EventActions'
import { Modal } from './Modal'
import { supabase } from './lib/supabase'

type Agreement = AgreementTerms & { id: string }

const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })
const typeLabel = (value: Agreement['type']) => agreementTypes.find((item) => item.value === value)?.label ?? value

export function Agreements() {
  const [agreements, setAgreements] = useState<Agreement[]>([])
  const [editing, setEditing] = useState<Agreement | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Agreement | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [loading, setLoading] = useState(true)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const [ascending, setAscending] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (searchInput.trim() === search) return
    const timer = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(0) }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput, search])

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      let query = supabase.from('agreements').select('*', { count: 'exact' })
      if (search) query = query.or(literalSearchFilter(search, ['name', 'included_consumptions', 'description', 'conditions']))
      if (typeFilter) query = query.eq('type', typeFilter)
      const { data, count, error: failure } = await query
        .order('name', { ascending }).order('id').range(page * pageSize, page * pageSize + pageSize - 1)
      if (!active) return
      if (failure) { setError(`No se pudieron cargar los acuerdos: ${failure.message}`); setLoading(false); return }
      if (page > 0 && count !== null && page * pageSize >= count) {
        setPage(Math.max(0, Math.ceil(count / pageSize) - 1))
        return
      }
      setAgreements(data ?? [])
      setTotal(count ?? 0)
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [search, typeFilter, page, pageSize, ascending, reload])

  const refresh = () => setReload((value) => value + 1)
  const pages = Math.max(1, Math.ceil(total / pageSize))

  async function remove() {
    if (!deleting) return
    setBusy(true)
    setDeleteError('')
    const { data, error: failure } = await supabase.from('agreements').delete().eq('id', deleting.id).select('id').maybeSingle()
    if (failure || !data) {
      setDeleteError(failure ? `No se pudo eliminar: ${failure.message}` : 'El acuerdo ya no existe o no tienes permiso para eliminarlo.')
      setBusy(false)
      return
    }
    if (agreements.length === 1 && page > 0) setPage(page - 1)
    setBusy(false)
    setDeleting(null)
    refresh()
  }

  return <>
    <div {...stylex.props(styles.pageHeading)}>
      <div><div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
        <h1 {...stylex.props(styles.pageTitle)}>Acuerdos</h1>
        <p {...stylex.props(styles.pageDescription)}>Gestiona las condiciones de los acuerdos para shows.</p>
      </div>
    </div>
    {editing && <AgreementForm key={editing === 'new' ? 'new' : editing.id}
      agreement={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
      onSaved={() => { setEditing(null); refresh() }} />}
    {deleting && <Modal title="Eliminar acuerdo" busy={busy} onClose={() => setDeleting(null)}>
      <div {...stylex.props(v.confirmBody)}>¿Eliminar <strong>{deleting.name}</strong>? Esta acción no se puede deshacer.</div>
      {deleteError && <div {...stylex.props(styles.modalError)} role="alert">{deleteError}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => setDeleting(null)}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => void remove()}>{busy ? 'Eliminando…' : 'Eliminar acuerdo'}</button>
      </div>
    </Modal>}
    <div {...stylex.props(v.toolbar)}>
      <input {...stylex.props(v.search)} type="search" aria-label="Buscar acuerdos" placeholder="Buscar por nombre, descripción o condiciones" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
      <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={loading || Boolean(error)} onClick={() => setEditing('new')}>Nuevo acuerdo</button>
    </div>
    <div {...stylex.props(a.filters)} aria-label="Filtros de acuerdos">
      <label {...stylex.props(a.filterLabel)}>Tipo
        <select value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setPage(0) }}>
          <option value="">Todos los tipos</option>
          {agreementTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>
      </label>
      <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={!searchInput && !typeFilter}
        onClick={() => { setSearchInput(''); setSearch(''); setTypeFilter(''); setPage(0) }}>Limpiar filtros</button>
    </div>
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error}</div>}
    <section {...stylex.props(styles.boxed)} aria-busy={loading}>
      <div {...stylex.props(a.tableWrap)}>
        <table {...stylex.props(a.table)}>
          <thead><tr>
            <th {...stylex.props(v.th)} aria-sort={ascending ? 'ascending' : 'descending'}>
              <button {...stylex.props(v.sortButton)} type="button" onClick={() => { setAscending(!ascending); setPage(0) }}>Nombre {ascending ? '↑' : '↓'}</button>
            </th>
            <th {...stylex.props(v.th)}>Tipo</th><th {...stylex.props(v.th)}>Mínimo de entradas</th>
            <th {...stylex.props(v.th)}>Sonido</th><th {...stylex.props(v.th)}><span {...stylex.props(styles.srOnly)}>Acciones</span></th>
          </tr></thead>
          <tbody>{agreements.map((agreement) => <tr key={agreement.id}>
            <td {...stylex.props(v.td, v.name)}>{agreement.name}</td>
            <td {...stylex.props(v.td)}>{typeLabel(agreement.type)}</td>
            <td {...stylex.props(v.td)}>{agreement.minimum_tickets}</td>
            <td {...stylex.props(v.td)}>{agreement.sound_included ? 'Incluido' : `No incluido · ${agreement.sound_cost === null ? 'importe no disponible' : money.format(agreement.sound_cost)}`}</td>
            <td {...stylex.props(v.td)}><ActionMenu label={`Opciones del acuerdo`} actions={[
  { value: 'edit' as const, label: 'Editar', icon: 'M4 20h4l11-11-4-4L4 16v4ZM13 7l4 4' },
  { value: 'delete' as const, label: 'Eliminar', icon: 'M4 7h16M10 3h4m-8 4 1 13h10l1-13M10 11v5m4-5v5', danger: true },
]} onSelect={(action) => { if (action === 'edit') setEditing(agreement); else { setDeleteError(''); setDeleting(agreement) } }} /></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!loading && !error && !agreements.length && <div {...stylex.props(styles.emptyState)}>{search || typeFilter ? 'Ningún acuerdo coincide con los filtros.' : 'Aún no hay acuerdos.'}</div>}
      <div {...stylex.props(v.pagination)}><span>{total} {total === 1 ? 'acuerdo' : 'acuerdos'}</span>
        <div {...stylex.props(v.paginationButtons)}>
          <label {...stylex.props(a.pageSizeLabel)}>Por página
            <select aria-label="Acuerdos por página" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0) }}>
              {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <button {...stylex.props(styles.button, styles.secondary)} disabled={page === 0 || loading} type="button" onClick={() => setPage(page - 1)}>Anterior</button>
          <span>Página {page + 1} de {pages}</span>
          <button {...stylex.props(styles.button, styles.secondary)} disabled={page + 1 >= pages || loading} type="button" onClick={() => setPage(page + 1)}>Siguiente</button>
        </div>
      </div>
    </section>
  </>
}

function AgreementForm({ agreement, onClose, onSaved }: {
  agreement: Agreement | null; onClose: () => void; onSaved: () => void
}) {
  const [draft, setDraft] = useState(() => agreementDraft(agreement))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft.name.trim() || !draft.type || draft.minimum === '' || (!draft.soundIncluded && draft.soundCost === '')) {
      setError('Completa los campos obligatorios.')
      return
    }
    setBusy(true)
    setError('')
    const values = agreementValues(draft)
    const result = agreement
      ? await supabase.from('agreements').update(values).eq('id', agreement.id).select('id').single()
      : await supabase.from('agreements').insert(values).select('id').single()
    if (result.error) { setError(`No se pudo guardar el acuerdo: ${result.error.message}`); setBusy(false); return }
    onSaved()
  }

  return <Modal title={agreement ? 'Editar acuerdo' : 'Nuevo acuerdo'} busy={busy} onClose={onClose}>
    <form onSubmit={submit}>
      <div {...stylex.props(v.formBody)}>
        <AgreementFields value={draft} onChange={setDraft} autoFocus nameLabel="Nombre" />
      </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar acuerdo'}</button>
      </div>
    </form>
  </Modal>
}

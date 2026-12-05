import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { venueStyles as v } from './venuesStyles'
import { artistStyles as a } from './artistsStyles'
import { agreementStyles as g } from './agreementsStyles'
import { literalSearchFilter } from './artistSearch'
import { Modal } from './Modal'
import { supabase } from './lib/supabase'

const agreementTypes = [
  { value: 'free', label: 'Gratis' },
  { value: 'ticket_percentage', label: 'Porcentaje de Entradas' },
  { value: 'fixed_cost', label: 'Costo Fijo' },
  { value: 'cache', label: 'Caché' },
  { value: 'other', label: 'Otro' },
] as const
type AgreementType = (typeof agreementTypes)[number]['value']
type Agreement = {
  id: string
  name: string
  minimum_tickets: number
  type: AgreementType
  sound_included: boolean
  sound_cost: number | null
  included_consumptions: string | null
  description: string | null
  conditions: string | null
}

const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })
const typeLabel = (value: AgreementType) => agreementTypes.find((item) => item.value === value)?.label ?? value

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
            <td {...stylex.props(v.td)}><div {...stylex.props(v.actions)}>
              <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setEditing(agreement)}>Editar</button>
              <button {...stylex.props(styles.button, styles.secondary, v.danger)} type="button" onClick={() => { setDeleteError(''); setDeleting(agreement) }}>Eliminar</button>
            </div></td>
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
  const [name, setName] = useState(agreement?.name ?? '')
  const [minimum, setMinimum] = useState(agreement?.minimum_tickets.toString() ?? '0')
  const [type, setType] = useState<string>(agreement?.type ?? '')
  const [soundIncluded, setSoundIncluded] = useState(agreement?.sound_included ?? false)
  const [soundCost, setSoundCost] = useState(agreement?.sound_cost?.toString() ?? '')
  const [consumptions, setConsumptions] = useState(agreement?.included_consumptions ?? '')
  const [description, setDescription] = useState(agreement?.description ?? '')
  const [conditions, setConditions] = useState(agreement?.conditions ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim() || !type || minimum === '' || (!soundIncluded && soundCost === '')) {
      setError('Completa los campos obligatorios.')
      return
    }
    setBusy(true)
    setError('')
    const values = {
      name: name.trim(), minimum_tickets: Number(minimum), type, sound_included: soundIncluded,
      sound_cost: soundIncluded ? null : Number(soundCost),
      included_consumptions: consumptions.trim() || null, description: description.trim() || null, conditions: conditions.trim() || null,
    }
    const result = agreement
      ? await supabase.from('agreements').update(values).eq('id', agreement.id).select('id').single()
      : await supabase.from('agreements').insert(values).select('id').single()
    if (result.error) { setError(`No se pudo guardar el acuerdo: ${result.error.message}`); setBusy(false); return }
    onSaved()
  }

  return <Modal title={agreement ? 'Editar acuerdo' : 'Nuevo acuerdo'} busy={busy} onClose={onClose}>
    <form onSubmit={submit}>
      <div {...stylex.props(v.formBody)}>
        <label {...stylex.props(a.field, a.full)}>Nombre *
          <input autoFocus required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label {...stylex.props(a.field)}>Mínimo de entradas *
          <input type="number" required min={0} max={2147483647} step={1} value={minimum} onChange={(event) => setMinimum(event.target.value)} />
        </label>
        <label {...stylex.props(a.field)}>Tipo *
          <select {...stylex.props(a.select)} required value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">Selecciona un tipo</option>{agreementTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <div {...stylex.props(a.field)}>
          ¿Costo de sonido incluido?
          <div {...stylex.props(g.switchRow)}>
            <button {...stylex.props(g.switch, soundIncluded && g.switchOn)} type="button" role="switch" aria-label="Costo de sonido incluido" aria-checked={soundIncluded} onClick={() => setSoundIncluded(!soundIncluded)}>
              <span {...stylex.props(g.knob, soundIncluded && g.knobOn)} />
            </button>
            <span>{soundIncluded ? 'Sí' : 'No'}</span>
          </div>
        </div>
        {!soundIncluded && <label {...stylex.props(a.field)}>Costo de sonido (ARS) *
          <input type="number" required min={0} max={9999999999.99} step="0.01" value={soundCost} onChange={(event) => setSoundCost(event.target.value)} />
        </label>}
        <label {...stylex.props(a.field, a.full)}>Consumisiones incluidas
          <textarea {...stylex.props(a.textarea)} value={consumptions} onChange={(event) => setConsumptions(event.target.value)} />
        </label>
        <label {...stylex.props(a.field, a.full)}>Descripción del acuerdo
          <textarea {...stylex.props(a.textarea)} value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <label {...stylex.props(a.field, a.full)}>Condiciones
          <textarea {...stylex.props(a.textarea)} value={conditions} onChange={(event) => setConditions(event.target.value)} />
        </label>
      </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar acuerdo'}</button>
      </div>
    </form>
  </Modal>
}

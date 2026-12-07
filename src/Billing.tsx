import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { artistStyles as a } from './artistsStyles'
import { venueStyles as v } from './venuesStyles'
import { rehearsalStyles as r } from './rehearsalStyles'
import { Modal } from './Modal'
import { Tabs } from './Tabs'
import { ActionMenu } from './EventActions'
import { supabase } from './lib/supabase'
import { formatPrice } from './rehearsal'
import { formatDateTime, isBillingItem, isLogEntry, isPaymentMethod, kindLabel, type BillingItem, type LogEntry, type PaymentMethod } from './billing'

type Tab = 'items' | 'payments' | 'log'
const tabs: { id: Tab; label: string }[] = [{ id: 'items', label: 'Artículos y Servicios' }, { id: 'payments', label: 'Medios de Pago' }, { id: 'log', label: 'Registro' }]
const icons = {
  edit: 'M4 20h4l11-11-4-4L4 16v4ZM13 7l4 4',
  stock: 'M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10',
  off: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM5.6 5.6l12.8 12.8',
  on: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8 12l3 3 5-6',
  trash: 'M4 7h16M10 3h4m-8 4 1 13h10l1-13M10 11v5m4-5v5',
}

export function Billing() {
  const [tab, setTab] = useState<Tab>('items')
  return <>
    <div {...stylex.props(styles.pageHeading)}><div><div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
      <h1 {...stylex.props(styles.pageTitle)}>Facturación</h1>
      <p {...stylex.props(styles.pageDescription)}>Artículos, servicios, medios de pago y registro de actividad.</p></div></div>
    <Tabs label="Secciones de facturación" tabs={tabs} value={tab} onChange={setTab} />
    {tab === 'items' ? <ItemsTab /> : tab === 'payments' ? <PaymentsTab /> : <LogTab />}
  </>
}

type Confirm = { title: string; text: string; run: () => Promise<string | null> }

function ConfirmDelete({ confirm, onClose, onDone }: { confirm: Confirm; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run() {
    setBusy(true); setError('')
    const failure = await confirm.run()
    if (failure) { setError(failure); setBusy(false); return }
    onDone()
  }
  return <Modal title={confirm.title} busy={busy} onClose={onClose}>
    <div {...stylex.props(v.confirmBody)}>{confirm.text} Esta acción no se puede deshacer.</div>
    {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
    <div {...stylex.props(styles.modalActions)}>
      <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
      <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => void run()}>Eliminar</button>
    </div>
  </Modal>
}

function Feedback({ error, actionError, notice, onRetry }: { error: string; actionError: string; notice: string; onRetry: () => void }) {
  return <>
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{error} <button type="button" {...stylex.props(styles.button, styles.secondary)} onClick={onRetry}>Reintentar</button></div>}
    {actionError && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">{actionError}</div>}
    {notice && <div {...stylex.props(styles.flash)} role="status">{notice}</div>}
  </>
}

function ItemsTab() {
  const [items, setItems] = useState<BillingItem[]>([])
  const [editing, setEditing] = useState<BillingItem | 'new' | null>(null)
  const [stocking, setStocking] = useState<BillingItem | null>(null)
  const [deleting, setDeleting] = useState<BillingItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  const refresh = () => setReload((value) => value + 1)

  useEffect(() => {
    let active = true
    void supabase.from('billing_items').select('id, kind, name, price, stock, active').order('name').then(({ data, error: failure }) => {
      if (!active) return
      if (failure) setError(`No se pudieron cargar los artículos y servicios: ${failure.message}`)
      else if (!data || !data.every(isBillingItem)) setError('El servidor devolvió datos inválidos.')
      else { setItems(data); setError('') }
      setLoading(false)
    })
    return () => { active = false }
  }, [reload])

  async function toggle(item: BillingItem) {
    setActionError(''); setNotice('')
    const { error: failure } = await supabase.from('billing_items').update({ active: !item.active }).eq('id', item.id)
    if (failure) { setActionError(failure.message); return }
    setNotice(item.active ? 'Desactivado.' : 'Activado.'); refresh()
  }

  const done = (message: string) => { setEditing(null); setStocking(null); setDeleting(null); setNotice(message); refresh() }

  return <>
    {editing && <ItemForm item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => done('Guardado.')} />}
    {stocking && <StockForm item={stocking} onClose={() => setStocking(null)} onSaved={() => done('Stock actualizado.')} />}
    {deleting && <ConfirmDelete onClose={() => setDeleting(null)} onDone={() => done('Eliminado.')} confirm={{
      title: `Eliminar ${kindLabel(deleting.kind).toLowerCase()}`, text: `Se eliminará definitivamente ${deleting.name}.`,
      run: async () => { const { error: failure } = await supabase.from('billing_items').delete().eq('id', deleting.id); return failure?.message ?? null },
    }} />}
    <div {...stylex.props(v.toolbar)}>
      <span {...stylex.props(r.summary)}>{items.length} {items.length === 1 ? 'elemento' : 'elementos'}</span>
      <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={loading || Boolean(error)} onClick={() => { setNotice(''); setEditing('new') }}>Nuevo artículo o servicio</button>
    </div>
    <Feedback error={error} actionError={actionError} notice={notice} onRetry={refresh} />
    <section {...stylex.props(styles.boxed)} aria-busy={loading}>
      <div {...stylex.props(a.tableWrap)}><table {...stylex.props(a.table)}>
        <thead><tr>{['Nombre', 'Tipo', 'Precio', 'Stock', 'Estado'].map((heading) => <th {...stylex.props(v.th)} key={heading}>{heading}</th>)}
          <th {...stylex.props(v.th)}><span {...stylex.props(styles.srOnly)}>Acciones</span></th></tr></thead>
        <tbody>{items.map((item) => <tr key={item.id} {...stylex.props(!item.active && r.inactive)}>
          <td {...stylex.props(v.td, v.name)}>{item.name}</td>
          <td {...stylex.props(v.td)}>{kindLabel(item.kind)}</td>
          <td {...stylex.props(v.td)}>{formatPrice(item.price)}</td>
          <td {...stylex.props(v.td)}>{item.stock ?? '—'}</td>
          <td {...stylex.props(v.td)}>{item.active ? 'Activo' : 'Inactivo'}</td>
          <td {...stylex.props(v.td)}><div {...stylex.props(v.actions)}>
            <ActionMenu label={`Opciones de ${item.name}`} actions={[
              { value: 'edit' as const, label: 'Editar', icon: icons.edit },
              ...(item.kind === 'article' ? [{ value: 'stock' as const, label: 'Modificar stock', icon: icons.stock }] : []),
              { value: 'toggle' as const, label: item.active ? 'Desactivar' : 'Activar', icon: item.active ? icons.off : icons.on },
              { value: 'delete' as const, label: 'Eliminar', icon: icons.trash, danger: true, separator: true },
            ]} onSelect={(action) => {
              setNotice(''); setActionError('')
              if (action === 'edit') setEditing(item)
              else if (action === 'stock') setStocking(item)
              else if (action === 'toggle') void toggle(item)
              else setDeleting(item)
            }} />
          </div></td>
        </tr>)}</tbody>
      </table></div>
      {!loading && !error && !items.length && <div {...stylex.props(styles.emptyState)}>Aún no hay artículos ni servicios.</div>}
    </section>
  </>
}

function parseStock(value: string) {
  const number = Number(value)
  return value.trim() !== '' && Number.isInteger(number) && number >= 0 && number <= 1000000 ? number : null
}

function ItemForm({ item, onClose, onSaved }: { item: BillingItem | null; onClose: () => void; onSaved: () => void }) {
  const [kind, setKind] = useState<BillingItem['kind']>(item?.kind ?? 'article')
  const [name, setName] = useState(item?.name ?? '')
  const [price, setPrice] = useState(String(item?.price ?? ''))
  const [stock, setStock] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    const amount = price.trim() === '' ? 0 : Number(price)
    const initial = parseStock(stock)
    if (!name.trim() || name.trim().length > 120) { setError('Indica un nombre de hasta 120 caracteres.'); return }
    if (!Number.isFinite(amount) || amount < 0 || amount > 9999999999) { setError('El precio debe ser un número mayor o igual a 0.'); return }
    if (!item && kind === 'article' && initial === null) { setError('Indica el stock inicial (número entero, 0 o más).'); return }
    setBusy(true); setError('')
    const base = { name: name.trim(), price: Math.round(amount * 100) / 100 }
    const { error: failure } = item
      ? await supabase.from('billing_items').update(base).eq('id', item.id)
      : await supabase.from('billing_items').insert({ ...base, kind, stock: kind === 'article' ? initial : null })
    if (failure) { setError(failure.code === '23505' ? 'Ya existe un elemento con ese nombre.' : failure.message); setBusy(false); return }
    onSaved()
  }

  return <Modal title={item ? 'Editar' : 'Nuevo artículo o servicio'} busy={busy} onClose={onClose}>
    <form onSubmit={(event) => void save(event)}><div {...stylex.props(v.formBody)}>
      <label {...stylex.props(v.field, v.fullRow)}>Tipo
        <select value={kind} disabled={Boolean(item)} onChange={(event) => setKind(event.target.value === 'service' ? 'service' : 'article')}>
          <option value="article">Artículo</option><option value="service">Servicio</option></select></label>
      <label {...stylex.props(v.field, v.fullRow)}>Nombre<input autoFocus maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label {...stylex.props(v.field, v.fullRow)}>Precio (ARS)
        <input type="number" min={0} step="0.01" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
      {!item && kind === 'article' && <label {...stylex.props(v.field, v.fullRow)}>Stock inicial
        <input type="number" min={0} step={1} inputMode="numeric" value={stock} onChange={(event) => setStock(event.target.value)} /></label>}
    </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </form>
  </Modal>
}

function StockForm({ item, onClose, onSaved }: { item: BillingItem; onClose: () => void; onSaved: () => void }) {
  const [stock, setStock] = useState(String(item.stock ?? 0))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    const value = parseStock(stock)
    if (value === null) { setError('El stock debe ser un número entero, 0 o más.'); return }
    setBusy(true); setError('')
    const { error: failure } = await supabase.from('billing_items').update({ stock: value }).eq('id', item.id)
    if (failure) { setError(failure.message); setBusy(false); return }
    onSaved()
  }

  return <Modal title={`Modificar stock de ${item.name}`} busy={busy} onClose={onClose}>
    <form onSubmit={(event) => void save(event)}><div {...stylex.props(v.formBody)}>
      <label {...stylex.props(v.field, v.fullRow)}>Nuevo stock (actual: {item.stock ?? 0})
        <input autoFocus type="number" min={0} step={1} inputMode="numeric" value={stock} onChange={(event) => setStock(event.target.value)} /></label>
    </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar stock'}</button>
      </div>
    </form>
  </Modal>
}

function PaymentsTab() {
  const [methods, setMethods] = useState<PaymentMethod[]>([])
  const [editing, setEditing] = useState<PaymentMethod | 'new' | null>(null)
  const [deleting, setDeleting] = useState<PaymentMethod | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  const refresh = () => setReload((value) => value + 1)

  useEffect(() => {
    let active = true
    void supabase.from('payment_methods').select('id, kind, name, active').order('name').then(({ data, error: failure }) => {
      if (!active) return
      if (failure) setError(`No se pudieron cargar los medios de pago: ${failure.message}`)
      else if (!data || !data.every(isPaymentMethod)) setError('El servidor devolvió datos inválidos.')
      else { setMethods(data); setError('') }
      setLoading(false)
    })
    return () => { active = false }
  }, [reload])

  async function toggle(method: PaymentMethod) {
    setActionError(''); setNotice('')
    const { error: failure } = await supabase.from('payment_methods').update({ active: !method.active }).eq('id', method.id)
    if (failure) { setActionError(failure.message); return }
    setNotice(method.active ? 'Desactivado.' : 'Activado.'); refresh()
  }

  const done = (message: string) => { setEditing(null); setDeleting(null); setNotice(message); refresh() }
  const cash = methods.filter((method) => method.kind === 'cash')
  const virtual = methods.filter((method) => method.kind === 'virtual')

  const section = (title: string, rows: PaymentMethod[], empty: string) => <section {...stylex.props(styles.boxed)} aria-busy={loading} aria-label={title}>
    <div {...stylex.props(a.tableWrap)}><table {...stylex.props(a.table)}>
      <thead><tr><th {...stylex.props(v.th)}>{title}</th><th {...stylex.props(v.th)}>Estado</th>
        <th {...stylex.props(v.th)}><span {...stylex.props(styles.srOnly)}>Acciones</span></th></tr></thead>
      <tbody>{rows.map((method) => <tr key={method.id} {...stylex.props(!method.active && r.inactive)}>
        <td {...stylex.props(v.td, v.name)}>{method.name}</td>
        <td {...stylex.props(v.td)}>{method.active ? 'Activo' : 'Inactivo'}</td>
        <td {...stylex.props(v.td)}><div {...stylex.props(v.actions)}>
          <ActionMenu label={`Opciones de ${method.name}`} actions={[
            ...(method.kind === 'virtual' ? [{ value: 'edit' as const, label: 'Editar', icon: icons.edit }] : []),
            { value: 'toggle' as const, label: method.active ? 'Desactivar' : 'Activar', icon: method.active ? icons.off : icons.on },
            ...(method.kind === 'virtual' ? [{ value: 'delete' as const, label: 'Eliminar', icon: icons.trash, danger: true, separator: true }] : []),
          ]} onSelect={(action) => {
            setNotice(''); setActionError('')
            if (action === 'edit') setEditing(method)
            else if (action === 'toggle') void toggle(method)
            else setDeleting(method)
          }} />
        </div></td>
      </tr>)}</tbody>
    </table></div>
    {!loading && !error && !rows.length && <div {...stylex.props(styles.emptyState)}>{empty}</div>}
  </section>

  return <>
    {editing && <MethodForm method={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => done('Guardado.')} />}
    {deleting && <ConfirmDelete onClose={() => setDeleting(null)} onDone={() => done('Eliminado.')} confirm={{
      title: 'Eliminar medio de pago', text: `Se eliminará definitivamente ${deleting.name}.`,
      run: async () => { const { error: failure } = await supabase.from('payment_methods').delete().eq('id', deleting.id); return failure?.message ?? null },
    }} />}
    <div {...stylex.props(v.toolbar)}>
      <span {...stylex.props(r.summary)}>{methods.length} {methods.length === 1 ? 'medio de pago' : 'medios de pago'}</span>
      <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={loading || Boolean(error)} onClick={() => { setNotice(''); setEditing('new') }}>Nuevo pago virtual</button>
    </div>
    <Feedback error={error} actionError={actionError} notice={notice} onRetry={refresh} />
    {section('Efectivo', cash, 'Sin medio de pago en efectivo.')}
    <div {...stylex.props(r.panel)} />
    {section('Virtuales', virtual, 'Aún no hay pagos virtuales.')}
  </>
}

function MethodForm({ method, onClose, onSaved }: { method: PaymentMethod | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(method?.name ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || name.trim().length > 80) { setError('Indica un nombre de hasta 80 caracteres.'); return }
    setBusy(true); setError('')
    const { error: failure } = method
      ? await supabase.from('payment_methods').update({ name: name.trim() }).eq('id', method.id)
      : await supabase.from('payment_methods').insert({ kind: 'virtual', name: name.trim() })
    if (failure) { setError(failure.code === '23505' ? 'Ya existe un medio de pago con ese nombre.' : failure.message); setBusy(false); return }
    onSaved()
  }

  return <Modal title={method ? 'Editar pago virtual' : 'Nuevo pago virtual'} busy={busy} onClose={onClose}>
    <form onSubmit={(event) => void save(event)}><div {...stylex.props(v.formBody)}>
      <label {...stylex.props(v.field, v.fullRow)}>Nombre<input autoFocus maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
    </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </form>
  </Modal>
}

const pageSize = 100

function LogTab() {
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [limit, setLimit] = useState(pageSize)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const refresh = () => setReload((value) => value + 1)

  useEffect(() => {
    let active = true
    void supabase.from('billing_log').select('id, created_at, username, action, entity, entity_name, details')
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limit).then(({ data, error: failure }) => {
        if (!active) return
        if (failure) setError(`No se pudo cargar el registro: ${failure.message}`)
        else if (!data || !data.every(isLogEntry)) setError('El servidor devolvió datos inválidos.')
        else { setEntries(data); setError('') }
        setLoading(false)
      })
    return () => { active = false }
  }, [limit, reload])

  return <>
    <div {...stylex.props(v.toolbar)}>
      <span {...stylex.props(r.summary)}>{entries.length} {entries.length === 1 ? 'acción' : 'acciones'} (más recientes primero)</span>
      <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={refresh}>Actualizar</button>
    </div>
    <Feedback error={error} actionError="" notice="" onRetry={refresh} />
    <section {...stylex.props(styles.boxed)} aria-busy={loading}>
      <div {...stylex.props(a.tableWrap)}><table {...stylex.props(a.table)}>
        <thead><tr>{['Fecha', 'Usuario', 'Acción', 'Elemento', 'Detalle'].map((heading) => <th {...stylex.props(v.th)} key={heading}>{heading}</th>)}</tr></thead>
        <tbody>{entries.map((entry) => <tr key={entry.id}>
          <td {...stylex.props(v.td)}>{formatDateTime(entry.created_at)}</td>
          <td {...stylex.props(v.td)}>{entry.username ?? '—'}</td>
          <td {...stylex.props(v.td)}>{entry.action}</td>
          <td {...stylex.props(v.td)}>{entry.entity}: <strong>{entry.entity_name}</strong></td>
          <td {...stylex.props(v.td)}>{entry.details ?? '—'}</td>
        </tr>)}</tbody>
      </table></div>
      {!loading && !error && !entries.length && <div {...stylex.props(styles.emptyState)}>Aún no hay actividad registrada.</div>}
    </section>
    {entries.length >= limit && <div {...stylex.props(v.toolbar)}><button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={() => setLimit(limit + pageSize)}>Cargar más</button></div>}
  </>
}

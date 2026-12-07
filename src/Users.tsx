import { useEffect, useState, type FormEvent } from 'react'
import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'
import { venueStyles as v } from './venuesStyles'
import { artistStyles as a } from './artistsStyles'
import { Modal } from './Modal'
import { supabase } from './lib/supabase'
import { ActionMenu } from './EventActions'
import { userAction } from './lib/users'
import { roles, roleLabels, type Role } from './user'

type UserRow = {
  id: string
  username: string
  email: string | null
  role: Role
  created_at: string
  blocked: boolean
  must_change_password: boolean
  last_sign_in_at: string | null
}
type SortColumn = 'username' | 'email' | 'role' | 'created_at' | 'last_sign_in_at'
type ConfirmAction = { user: UserRow; action: 'block' | 'unblock' | 'delete' | 'reset_password' }

function isUserRow(value: unknown): value is UserRow {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return typeof row.id === 'string' && typeof row.username === 'string' && (typeof row.email === 'string' || row.email === null)
    && typeof row.role === 'string' && roles.some((role) => role === row.role)
    && typeof row.created_at === 'string' && typeof row.blocked === 'boolean' && typeof row.must_change_password === 'boolean'
    && (typeof row.last_sign_in_at === 'string' || row.last_sign_in_at === null)
}

export function Users({ ownId, onOwnChanged }: { ownId: string; onOwnChanged: (username: string) => void }) {
  const [users, setUsers] = useState<UserRow[]>([])
  const [editing, setEditing] = useState<UserRow | 'new' | null>(null)
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const [sort, setSort] = useState<{ column: SortColumn; ascending: boolean }>({ column: 'username', ascending: true })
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
      const { data, error: failure } = await supabase.rpc('admin_list_users', {
        search, role_filter: roleFilter, status_filter: statusFilter,
        sort_column: sort.column, ascending: sort.ascending, page_number: page, page_size: pageSize,
      })
      if (!active) return
      if (failure) { setError(`No se pudieron cargar los usuarios: ${failure.message}`); setLoading(false); return }
      if (!data || typeof data !== 'object' || typeof data.total !== 'number'
        || !Array.isArray(data.items) || !data.items.every(isUserRow)) {
        setError('El servidor devolvió una lista de usuarios inválida.')
        setLoading(false)
        return
      }
      if (page > 0 && page * pageSize >= data.total) {
        setPage(Math.max(0, Math.ceil(data.total / pageSize) - 1))
        return
      }
      setUsers(data.items)
      setTotal(data.total)
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [search, roleFilter, statusFilter, sort, page, pageSize, reload])

  const refresh = () => setReload((value) => value + 1)
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const actionLabels = { block: 'Bloquear usuario', unblock: 'Desbloquear usuario', delete: 'Eliminar usuario', reset_password: 'Restablecer contraseña' }

  async function performAction() {
    if (!confirm) return
    setBusy(true)
    setActionError('')
    try {
      await userAction({ action: confirm.action, id: confirm.user.id })
      setNotice(confirm.action === 'delete' ? 'Usuario eliminado.' : confirm.action === 'reset_password' ? 'Contraseña restablecida a 12345678. Deberá cambiarla al ingresar.' : confirm.action === 'block' ? 'Usuario bloqueado.' : 'Usuario desbloqueado.')
      setConfirm(null)
      refresh()
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : 'No se pudo completar la operación.')
      refresh()
    } finally {
      setBusy(false)
    }
  }

  function header(column: SortColumn, label: string) {
    const active = sort.column === column
    return <th {...stylex.props(v.th)} aria-sort={active ? (sort.ascending ? 'ascending' : 'descending') : 'none'}>
      <button {...stylex.props(v.sortButton)} type="button" onClick={() => {
        setSort((current) => ({ column, ascending: current.column === column ? !current.ascending : true }))
        setPage(0)
      }}>{label} {active ? (sort.ascending ? '↑' : '↓') : ''}</button>
    </th>
  }

  return <>
    <div {...stylex.props(styles.pageHeading)}>
      <div><div {...stylex.props(styles.sectionKicker)}>ADMINISTRACIÓN</div>
        <h1 {...stylex.props(styles.pageTitle)}>Usuarios</h1>
        <p {...stylex.props(styles.pageDescription)}>Administra las cuentas y sus permisos.</p>
      </div>
    </div>
    {editing && <UserForm key={editing === 'new' ? 'new' : editing.id}
      user={editing === 'new' ? null : editing} ownId={ownId} onClose={() => setEditing(null)}
      onFailure={refresh} onSaved={(username) => {
        if (editing !== 'new' && editing.id === ownId) onOwnChanged(username)
        setEditing(null)
        setNotice(editing === 'new' ? 'Usuario creado. Debe cambiar su contraseña al ingresar.' : 'Usuario actualizado.')
        refresh()
      }} />}
    {confirm && <Modal title={actionLabels[confirm.action]} busy={busy} onClose={() => setConfirm(null)}>
      <div {...stylex.props(v.confirmBody)}>
        {confirm.action === 'reset_password'
          ? <>La contraseña de <strong>{confirm.user.username}</strong> pasará a ser <strong>12345678</strong> y deberá cambiarla al ingresar. Sus sesiones abiertas se cerrarán.</>
          : confirm.action === 'delete'
          ? <>Se eliminará definitivamente la cuenta de <strong>{confirm.user.username}</strong>. Esta acción no se puede deshacer.</>
          : confirm.action === 'block'
            ? <>Se bloqueará el acceso de <strong>{confirm.user.username}</strong>.</>
            : <>Se permitirá nuevamente el acceso de <strong>{confirm.user.username}</strong>.</>}
      </div>
      {actionError && <div {...stylex.props(styles.modalError)} role="alert">{actionError}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={() => setConfirm(null)}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={busy} onClick={() => void performAction()}>
          {busy ? 'Procesando…' : actionLabels[confirm.action]}
        </button>
      </div>
    </Modal>}
    <div {...stylex.props(v.toolbar)}>
      <input {...stylex.props(v.search)} type="search" aria-label="Buscar usuarios" placeholder="Buscar por usuario o correo"
        value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
      <button {...stylex.props(styles.button, styles.primary)} type="button" disabled={loading || Boolean(error)} onClick={() => { setNotice(''); setEditing('new') }}>Nuevo usuario</button>
    </div>
    <div {...stylex.props(a.filters)} aria-label="Filtros de usuarios">
      <label {...stylex.props(a.filterLabel)}>Rol
        <select value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value); setPage(0) }}>
          <option value="">Todos los roles</option>{roles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
        </select>
      </label>
      <label {...stylex.props(a.filterLabel)}>Estado
        <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0) }}>
          <option value="">Todos los estados</option><option value="active">Activo</option>
          <option value="pending">Cambio de contraseña pendiente</option><option value="blocked">Bloqueado</option>
        </select>
      </label>
      <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={!searchInput && !roleFilter && !statusFilter}
        onClick={() => { setSearchInput(''); setSearch(''); setRoleFilter(''); setStatusFilter(''); setPage(0) }}>Limpiar filtros</button>
    </div>
    {error && <div {...stylex.props(styles.flash, styles.flashError)} role="alert">
      {error} <button {...stylex.props(styles.button, styles.secondary)} type="button" onClick={refresh}>Reintentar</button>
    </div>}
    {notice && <div {...stylex.props(styles.flash)} role="status">{notice}</div>}
    <section {...stylex.props(styles.boxed)} aria-busy={loading}>
      <div {...stylex.props(a.tableWrap)}>
        <table {...stylex.props(a.table)}>
          <thead><tr>{header('username', 'Usuario')}{header('email', 'Correo')}{header('role', 'Rol')}
            <th {...stylex.props(v.th)}>Estado</th>{header('created_at', 'Creado')}{header('last_sign_in_at', 'Último acceso')}
            <th {...stylex.props(v.th)}><span {...stylex.props(styles.srOnly)}>Acciones</span></th>
          </tr></thead>
          <tbody>{users.map((user) => <tr key={user.id}>
            <td {...stylex.props(v.td, v.name)}>{user.username}{user.id === ownId ? ' (tú)' : ''}</td>
            <td {...stylex.props(v.td)}>{user.email ?? 'Sin correo'}</td>
            <td {...stylex.props(v.td)}>{roleLabels[user.role]}</td>
            <td {...stylex.props(v.td)}>{user.blocked ? 'Bloqueado' : user.must_change_password ? 'Cambio de contraseña pendiente' : 'Activo'}</td>
            <td {...stylex.props(v.td)}>{new Date(user.created_at).toLocaleDateString('es-AR')}</td>
            <td {...stylex.props(v.td)}>{user.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : 'Nunca'}</td>
            <td {...stylex.props(v.td)}><div {...stylex.props(v.actions)}>
              <ActionMenu<'edit' | ConfirmAction['action']> label={`Opciones de ${user.username}`} actions={[
                { value: 'edit' as const, label: 'Editar', icon: 'M4 20h4l11-11-4-4L4 16v4ZM13 7l4 4' },
                ...(user.id !== ownId ? [
                  { value: 'reset_password' as const, label: 'Restablecer contraseña', icon: 'M12 3a9 9 0 1 0 9 9M21 3v6h-6' },
                  user.blocked
                    ? { value: 'unblock' as const, label: 'Desbloquear', icon: 'M7 11V8a5 5 0 0 1 9-3M5 11h14v10H5z' }
                    : { value: 'block' as const, label: 'Bloquear', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM5.6 5.6l12.8 12.8' },
                  { value: 'delete' as const, label: 'Eliminar', icon: 'M4 7h16M10 3h4m-8 4 1 13h10l1-13M10 11v5m4-5v5', danger: true, separator: true },
                ] : []),
              ]} onSelect={(action) => {
                setNotice('')
                if (action === 'edit') setEditing(user)
                else { setActionError(''); setConfirm({ user, action }) }
              }} />
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!loading && !error && !users.length && <div {...stylex.props(styles.emptyState)}>{search || roleFilter || statusFilter ? 'Ningún usuario coincide con los filtros.' : 'No hay usuarios.'}</div>}
      <div {...stylex.props(v.pagination)}><span>{total} {total === 1 ? 'usuario' : 'usuarios'}</span>
        <div {...stylex.props(v.paginationButtons)}>
          <label {...stylex.props(a.pageSizeLabel)}>Por página
            <select aria-label="Usuarios por página" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0) }}>
              {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Anterior</button>
          <span>Página {page + 1} de {pages}</span>
          <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={page + 1 >= pages || loading} onClick={() => setPage(page + 1)}>Siguiente</button>
        </div>
      </div>
    </section>
  </>
}

function UserForm({ user, ownId, onClose, onSaved, onFailure }: {
  user: UserRow | null; ownId: string; onClose: () => void; onSaved: (username: string) => void; onFailure: () => void
}) {
  const [username, setUsername] = useState(user?.username ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [role, setRole] = useState<Role>(user?.role ?? 'artista')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await userAction({ action: user ? 'edit' : 'create', ...(user ? { id: user.id } : {}), username: username.trim(), email: email.trim(), role })
      onSaved(username.trim())
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo guardar el usuario.')
      onFailure()
    } finally {
      setBusy(false)
    }
  }
  return <Modal title={user ? 'Editar usuario' : 'Nuevo usuario'} busy={busy} onClose={onClose}>
    <form onSubmit={save}>
      <div {...stylex.props(v.formBody)}>
        <label {...stylex.props(v.field, v.fullRow)}>Usuario
          <input required autoFocus minLength={3} maxLength={30} pattern="[A-Za-z0-9_]+" value={username} onChange={(event) => setUsername(event.target.value)} />
        </label>
        <label {...stylex.props(v.field, v.fullRow)}>Correo electrónico
          <input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label {...stylex.props(v.field, v.fullRow)}>Rol
          <select {...stylex.props(a.select)} value={role} disabled={user?.id === ownId} onChange={(event) => {
            const value = event.target.value
            const selected = roles.find((item) => item === value)
            if (selected) setRole(selected)
          }}>{roles.map((item) => <option key={item} value={item}>{roleLabels[item]}</option>)}</select>
        </label>
        {!user && <span {...stylex.props(v.hint, v.fullRow)}>La cuenta deberá cambiar su contraseña inicial al ingresar.</span>}
      </div>
      {error && <div {...stylex.props(styles.modalError)} role="alert">{error}</div>}
      <div {...stylex.props(styles.modalActions)}>
        <button {...stylex.props(styles.button, styles.secondary)} type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button {...stylex.props(styles.button, styles.primary)} type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar usuario'}</button>
      </div>
    </form>
  </Modal>
}

export type BillingItem = { id: string; kind: 'article' | 'service'; name: string; price: number; stock: number | null; active: boolean }
export type PaymentMethod = { id: string; kind: 'cash' | 'virtual'; name: string; active: boolean }
export type LogEntry = { id: number; created_at: string; username: string | null; action: string; entity: string; entity_name: string; details: string | null }

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object'

export const isBillingItem = (value: unknown): value is BillingItem => isRecord(value)
  && typeof value.id === 'string' && (value.kind === 'article' || value.kind === 'service') && typeof value.name === 'string'
  && typeof value.price === 'number' && (typeof value.stock === 'number' || value.stock === null) && typeof value.active === 'boolean'

export const isPaymentMethod = (value: unknown): value is PaymentMethod => isRecord(value)
  && typeof value.id === 'string' && (value.kind === 'cash' || value.kind === 'virtual') && typeof value.name === 'string' && typeof value.active === 'boolean'

export const isLogEntry = (value: unknown): value is LogEntry => isRecord(value)
  && typeof value.id === 'number' && typeof value.created_at === 'string' && (typeof value.username === 'string' || value.username === null)
  && typeof value.action === 'string' && typeof value.entity === 'string' && typeof value.entity_name === 'string'
  && (typeof value.details === 'string' || value.details === null)

export const kindLabel = (kind: BillingItem['kind']) => (kind === 'article' ? 'Artículo' : 'Servicio')
export const formatDateTime = (value: string) => new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(value))

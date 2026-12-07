import { supabase } from './supabase'

export function normalizePhone(input: string): string | null {
  if (!/^\s*\+?[0-9\s().-]+$/.test(input)) return null
  const digits = input.replace(/\D/g, '')
  const local = (digits.startsWith('549') ? digits.slice(3) : digits.startsWith('54') ? digits.slice(2) : digits).replace(/^0+/, '')
  return local.length >= 10 && local.length <= 12 ? `549${local}` : null
}

export const phoneLoginEmail = (phone: string) => {
  const normalized = normalizePhone(phone)
  return normalized ? `${normalized}@artistas.mamba.app` : null
}

export type Option = { id: number; name: string }
export type SignupLookup =
  | { status: 'artist'; project_name: string; contact_name: string | null }
  | { status: 'contact'; contact_name: string | null; types: Option[]; genres: Option[] }
  | { status: 'taken' | 'none' | 'invalid' }

const isOptions = (value: unknown): value is Option[] => Array.isArray(value)
  && value.every((item) => item && typeof item === 'object' && typeof item.id === 'number' && typeof item.name === 'string')

export async function signupRequest(body: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await supabase.functions.invoke('artist-signup', { body })
  if (error) {
    let message = 'No se pudo comunicar con el servicio de registro.'
    const response = (error as { context?: Response }).context
    if (response instanceof Response) {
      try {
        const detail: unknown = await response.json()
        if (detail && typeof detail === 'object' && 'error' in detail && typeof detail.error === 'string') message = detail.error
      } catch {
        message = `El servicio de registro respondió con un error (HTTP ${response.status}).`
      }
    }
    throw new Error(message)
  }
  return data
}

export async function lookupPhone(phone: string): Promise<SignupLookup> {
  const data = await signupRequest({ action: 'lookup', phone })
  if (!data || typeof data !== 'object') throw new Error('Respuesta inválida del servicio de registro.')
  const row = data as Record<string, unknown>
  const name = typeof row.contact_name === 'string' ? row.contact_name : null
  if (row.status === 'artist' && typeof row.project_name === 'string') return { status: 'artist', project_name: row.project_name, contact_name: name }
  if (row.status === 'contact' && isOptions(row.types) && isOptions(row.genres)) return { status: 'contact', contact_name: name, types: row.types, genres: row.genres }
  if (row.status === 'taken' || row.status === 'none' || row.status === 'invalid') return { status: row.status }
  throw new Error('Respuesta inválida del servicio de registro.')
}

export async function registerArtist(body: Record<string, unknown>) {
  const data = await signupRequest({ action: 'register', ...body })
  if (!data || typeof data !== 'object' || (data as Record<string, unknown>).ok !== true) throw new Error('Respuesta inválida del servicio de registro.')
}

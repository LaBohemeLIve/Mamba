import { logoUrl } from './drive'

export type Branding = {
  name: string | null
  slogan: string | null
  logo_file_id: string | null
  revision: number
}

export function isBranding(value: unknown): value is Branding {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return (record.name === null || typeof record.name === 'string') &&
    (record.slogan === null || typeof record.slogan === 'string') &&
    (record.logo_file_id === null || typeof record.logo_file_id === 'string') &&
    typeof record.revision === 'number' && Number.isInteger(record.revision) && record.revision >= 0
}

export function appName(branding: Branding | null) {
  return branding?.name || 'Mamba'
}

export function appLogo(branding: Branding | null, size: number) {
  return branding?.logo_file_id ? logoUrl(branding.logo_file_id, size) : `${import.meta.env.BASE_URL}mamba.png`
}

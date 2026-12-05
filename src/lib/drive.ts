import { supabase } from './supabase'

export const logoTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
export const maxLogoBytes = 2 * 1024 * 1024
export const logoUrl = (fileId: string) => `https://lh3.googleusercontent.com/d/${fileId}=s96`

async function callDrive(folder: 'venues' | 'artists', action: 'upload' | 'delete', extra: Record<string, string | File>) {
  const body = new FormData()
  body.set('folder', folder)
  body.set('action', action)
  Object.entries(extra).forEach(([key, value]) => body.set(key, value))
  const { data, error } = await supabase.functions.invoke('drive', { body })
  if (error) {
    const response = (error as { context?: Response }).context
    const detail = response ? await response.json().catch(() => null) : null
    throw new Error(detail?.error ?? 'No se pudo comunicar con Google Drive.')
  }
  return data as { fileId?: string }
}

export async function uploadLogo(folder: 'venues' | 'artists', file: File) {
  const { fileId } = await callDrive(folder, 'upload', { file })
  if (!fileId) throw new Error('Google Drive no devolvió el archivo.')
  return fileId
}

export async function deleteLogo(folder: 'venues' | 'artists', fileId: string) {
  await callDrive(folder, 'delete', { fileId })
}

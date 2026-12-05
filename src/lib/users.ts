import { supabase } from './supabase'

export async function userAction(body: Record<string, string>) {
  const { data, error } = await supabase.functions.invoke('users', { body })
  if (error) {
    let message = 'No se pudo comunicar con el servicio de usuarios.'
    const response = (error as { context?: Response }).context
    if (response instanceof Response) {
      try {
        const detail: unknown = await response.json()
        if (detail && typeof detail === 'object' && 'error' in detail && typeof detail.error === 'string') message = detail.error
      } catch {
        message = `El servicio de usuarios respondió con un error (HTTP ${response.status}).`
      }
    }
    throw new Error(message)
  }
  if (!data || data.ok !== true) throw new Error('El servicio de usuarios devolvió una respuesta inválida.')
}

export const roles = ['admin', 'productor', 'asistente', 'artista'] as const
export type Role = (typeof roles)[number]

export const roleLabels: Record<Role, string> = {
  admin: 'Admin',
  productor: 'Productor',
  asistente: 'Asistente',
  artista: 'Artista',
}

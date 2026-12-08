export type SlotRequest = {
  id: string
  slot_id?: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  note: string | null
  project_name: string
  event_name: string
  venue_name: string
  date: string
  start_minute: number
  end_minute: number
  unread_messages?: number
}

export const requestStatusLabels: Record<SlotRequest['status'], string> = {
  pending: 'Pendiente', approved: 'Confirmada', rejected: 'Rechazada', cancelled: 'Cancelada',
}

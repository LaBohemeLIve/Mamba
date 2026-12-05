export const agreementTypes = [
  { value: 'free', label: 'Gratis' },
  { value: 'ticket_percentage', label: 'Porcentaje de Entradas' },
  { value: 'fixed_cost', label: 'Costo Fijo' },
  { value: 'cache', label: 'Caché' },
  { value: 'other', label: 'Otro' },
] as const
export type AgreementType = (typeof agreementTypes)[number]['value']
export type AgreementTerms = {
  name: string
  minimum_tickets: number
  type: AgreementType
  sound_included: boolean
  sound_cost: number | null
  included_consumptions: string | null
  description: string | null
  conditions: string | null
}
export type AgreementDraft = {
  name: string
  minimum: string
  type: string
  soundIncluded: boolean
  soundCost: string
  consumptions: string
  description: string
  conditions: string
}
export const agreementDraft = (value?: AgreementTerms | null): AgreementDraft => ({
  name: value?.name ?? '', minimum: value?.minimum_tickets.toString() ?? '0', type: value?.type ?? '',
  soundIncluded: value?.sound_included ?? false, soundCost: value?.sound_cost?.toString() ?? '',
  consumptions: value?.included_consumptions ?? '', description: value?.description ?? '', conditions: value?.conditions ?? '',
})
export function agreementValues(value: AgreementDraft) {
  return {
    name: value.name.trim(), minimum_tickets: Number(value.minimum), type: value.type, sound_included: value.soundIncluded,
    sound_cost: value.soundIncluded ? null : Number(value.soundCost),
    included_consumptions: value.consumptions.trim() || null, description: value.description.trim() || null, conditions: value.conditions.trim() || null,
  }
}

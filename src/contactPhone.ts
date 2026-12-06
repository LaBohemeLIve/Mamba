export function splitPhoneEntries(phones: string[]): string[] {
  return phones.flatMap((phone) => phone.split(/\s*:::\s*|[;\n]/)).map((phone) => phone.trim()).filter(Boolean)
}

export function whatsappNumber(phone: string): string | null {
  const value = phone.trim()
  if (!/^\+?[0-9\s().-]+$/.test(value)) return null
  const digits = value.replace(/\D/g, '')
  const result = digits.startsWith('549') ? digits : `549${digits}`
  return result.length >= 13 && result.length <= 15 ? result : null
}

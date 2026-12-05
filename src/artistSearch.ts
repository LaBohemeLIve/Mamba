export function literalSearchFilter(search: string, columns: string[]): string {
  const pattern = search.replace(/[\\.^$|?*+()[\]{}]/g, '\\$&')
  const quoted = `"${pattern.replace(/[\\"]/g, '\\$&')}"`
  return columns.map((column) => `${column}.imatch.${quoted}`).join(',')
}

export function artistSearchFilter(search: string): string {
  return literalSearchFilter(search, ['project_name', 'contact_name', 'phone', 'email', 'location'])
}

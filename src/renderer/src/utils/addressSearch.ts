export function matchesAddressQuery(
  address: string,
  label: string | null | undefined,
  query: string,
): boolean {
  const needle = query.trim().toLowerCase()
  if (needle === '') return true
  if (address.toLowerCase().includes(needle)) return true
  const trimmedLabel = label?.trim() ?? ''
  return trimmedLabel !== '' && trimmedLabel.toLowerCase().includes(needle)
}

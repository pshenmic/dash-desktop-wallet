export function normalizeTransactionType(type: string | null | undefined): string | null {
  const normalized = type?.trim().toUpperCase() ?? ''
  return normalized || null
}

export function formatTransactionTypeLabel(type: string | null | undefined): string | null {
  const normalized = normalizeTransactionType(type)
  if (normalized === null) return null
  return normalized
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

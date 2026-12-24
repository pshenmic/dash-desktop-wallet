export function buildDashPayUserShareUri(identityId: string, username?: string | null): string {
  const params = new URLSearchParams({ id: identityId.trim() })
  const cleanName = username?.trim()
  if (cleanName) params.set('username', cleanName)
  return `dashpay://user?${params.toString()}`
}

export function formatShortTimestamp(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

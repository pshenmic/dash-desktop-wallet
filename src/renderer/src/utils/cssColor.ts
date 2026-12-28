function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)))
}

function byteToHex(value: number): string {
  return clampByte(value).toString(16).padStart(2, '0')
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}`
}

function parseAlpha(raw: string | undefined): number {
  if (raw === undefined) return 1
  const trimmed = raw.trim()
  if (trimmed.endsWith('%')) return Number.parseFloat(trimmed) / 100
  return Number.parseFloat(trimmed)
}

function parseRgbChannel(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed.endsWith('%')) {
    const pct = Number.parseFloat(trimmed)
    return Number.isFinite(pct) ? (pct / 100) * 255 : null
  }
  const num = Number.parseFloat(trimmed)
  return Number.isFinite(num) ? num : null
}

function parseSrgbChannel(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed.endsWith('%')) {
    const pct = Number.parseFloat(trimmed)
    return Number.isFinite(pct) ? (pct / 100) * 255 : null
  }
  const num = Number.parseFloat(trimmed)
  return Number.isFinite(num) ? num * 255 : null
}

export function cssColorToHex(value: string): string | null {
  const input = value.trim().toLowerCase()
  if (!input || input === 'transparent') return null

  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(input)
  if (hexMatch) {
    const hex = hexMatch[1]
    if (hex.length === 3) {
      return `#${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`
    }
    if (hex.length === 8 && hex.slice(6) === '00') return null
    return `#${hex.slice(0, 6)}`
  }

  const rgbMatch = /^rgba?\((.+)\)$/.exec(input)
  if (rgbMatch) {
    const [channelsPart, alphaPart] = rgbMatch[1].split('/')
    const parts = channelsPart.includes(',')
      ? channelsPart.split(',')
      : channelsPart.trim().split(/\s+/)
    if (parts.length < 3) return null
    const alpha = parseAlpha(alphaPart ?? parts[3])
    if (!Number.isFinite(alpha) || alpha <= 0) return null
    const r = parseRgbChannel(parts[0])
    const g = parseRgbChannel(parts[1])
    const b = parseRgbChannel(parts[2])
    if (r === null || g === null || b === null) return null
    return rgbToHex(r, g, b)
  }

  const srgbMatch = /^color\(srgb\s+(.+)\)$/.exec(input)
  if (srgbMatch) {
    const [channelsPart, alphaPart] = srgbMatch[1].split('/')
    const parts = channelsPart.trim().split(/\s+/)
    if (parts.length !== 3) return null
    const alpha = parseAlpha(alphaPart)
    if (!Number.isFinite(alpha) || alpha <= 0) return null
    const r = parseSrgbChannel(parts[0])
    const g = parseSrgbChannel(parts[1])
    const b = parseSrgbChannel(parts[2])
    if (r === null || g === null || b === null) return null
    return rgbToHex(r, g, b)
  }

  return null
}

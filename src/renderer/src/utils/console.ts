import type { ConsoleCommandInfoDto } from '@renderer/api/types'
import { CONSOLE_LIMITS, CONSOLE_SENSITIVE_CALL_PATTERN } from '@renderer/constants/tools'
import type { ConsoleEntry, ConsoleJsonToken } from '@renderer/types/Tools'

const JSON_TOKEN_PATTERN =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false)\b|\b(null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([{}[\],:])/g

export function tokenizeConsoleJson(text: string): ConsoleJsonToken[] {
  const tokens: ConsoleJsonToken[] = []
  let lastIndex = 0
  JSON_TOKEN_PATTERN.lastIndex = 0

  for (let match = JSON_TOKEN_PATTERN.exec(text); match !== null; match = JSON_TOKEN_PATTERN.exec(text)) {
    if (match.index > lastIndex) {
      tokens.push({ kind: 'plain', text: text.slice(lastIndex, match.index) })
    }
    if (match[1] !== undefined) {
      tokens.push({ kind: match[2] ? 'key' : 'string', text: match[1] })
      if (match[2]) tokens.push({ kind: 'punctuation', text: match[2] })
    } else if (match[3] !== undefined) {
      tokens.push({ kind: 'boolean', text: match[3] })
    } else if (match[4] !== undefined) {
      tokens.push({ kind: 'null', text: match[4] })
    } else if (match[5] !== undefined) {
      tokens.push({ kind: 'number', text: match[5] })
    } else if (match[6] !== undefined) {
      tokens.push({ kind: 'punctuation', text: match[6] })
    }
    lastIndex = JSON_TOKEN_PATTERN.lastIndex
  }

  if (lastIndex < text.length) {
    tokens.push({ kind: 'plain', text: text.slice(lastIndex) })
  }
  return tokens
}

export function holdsSensitiveConsoleInput(line: string): boolean {
  return CONSOLE_SENSITIVE_CALL_PATTERN.test(line)
}

export function filterConsoleCommands(
  commands: readonly ConsoleCommandInfoDto[],
  line: string,
  limit: number = CONSOLE_LIMITS.maxSuggestions,
): ConsoleCommandInfoDto[] {
  const trimmed = line.trimStart()
  if (trimmed === '' || /\s/.test(trimmed) || trimmed.includes('(')) return []
  const prefix = trimmed.toLowerCase()
  return commands
    .filter((cmd) => cmd.available && cmd.name.toLowerCase().startsWith(prefix))
    .slice(0, limit)
}

export function commonCommandPrefix(names: readonly string[]): string {
  if (names.length === 0) return ''
  let prefix = names[0]
  for (let i = 1; i < names.length; i++) {
    const current = names[i]
    let j = 0
    while (j < prefix.length && j < current.length && prefix[j].toLowerCase() === current[j].toLowerCase()) {
      j += 1
    }
    prefix = prefix.slice(0, j)
    if (prefix === '') break
  }
  return prefix
}

export function formatConsoleError(message: string, code?: number): string {
  return code !== undefined ? `${message} (code ${code})` : message
}

export function stepConsoleHistory(
  history: readonly string[],
  cursor: number | null,
  direction: 'up' | 'down',
): { nextCursor: number | null; value: string | null } {
  if (history.length === 0) return { nextCursor: null, value: null }
  if (direction === 'up') {
    const nextCursor = Math.max((cursor ?? history.length) - 1, 0)
    return { nextCursor, value: history[nextCursor] }
  }
  if (cursor === null) return { nextCursor: null, value: null }
  const next = cursor + 1
  if (next >= history.length) {
    return { nextCursor: null, value: '' }
  }
  return { nextCursor: next, value: history[next] }
}

export function formatConsoleTranscript(entries: readonly ConsoleEntry[]): string {
  return entries
    .map((entry) => (entry.kind === 'command' ? `> ${entry.text}` : entry.text))
    .join('\n')
}

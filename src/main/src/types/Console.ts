import type { CONSOLE_CATEGORIES } from '../constants/console'

export type ConsoleCategory = (typeof CONSOLE_CATEGORIES)[number]

export interface ConsoleCommandSpec {
  name: string
  category: ConsoleCategory
  usage: string
  sensitive: boolean
  available: boolean
  requiresAuth: boolean
}

export interface ConsoleCommandInfo {
  name: string
  category: ConsoleCategory
  usage: string
  sensitive: boolean
  available: boolean
  requiresAuth: boolean
}

export type ConsoleJsonValue =
  | null
  | boolean
  | string
  | { kind: 'number'; raw: string }
  | ConsoleJsonValue[]
  | { [key: string]: ConsoleJsonValue }

export type ConsoleFailureKind = 'parse' | 'rpc' | 'authRequired' | 'walletRequired'

export type ConsoleExecuteResult =
  | {
      ok: true
      value: string
      isJson: boolean
      redactedLine: string
      clear?: boolean
    }
  | {
      ok: false
      kind: ConsoleFailureKind
      code?: number
      message: string
      redactedLine: string
      purpose?: string
    }

export interface ConsoleParsedResult {
  value: string
  isJson: boolean
  filtered: string
}

export type ConsoleExecutor = (
  method: string,
  args: string[],
) => Promise<ConsoleJsonValue>

export class ConsoleCommandError extends Error {
  readonly kind: ConsoleFailureKind
  readonly code?: number
  readonly purpose?: string

  constructor(kind: ConsoleFailureKind, message: string, code?: number, purpose?: string) {
    super(message)
    this.name = 'ConsoleCommandError'
    this.kind = kind
    this.code = code
    this.purpose = purpose
  }
}

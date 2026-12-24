import { DUFFS_PER_DASH } from '../constants/chain'
import { RPC_ERROR_CODE, SENSITIVE_CONSOLE_COMMANDS } from '../constants/console'
import {
  ConsoleCommandError,
  type ConsoleExecutor,
  type ConsoleJsonValue,
  type ConsoleParsedResult,
} from '../types/Console'
import type { Outpoint } from '../types/CoinSelection'

type ParserState =
  | 'eatingSpaces'
  | 'eatingSpacesInArg'
  | 'eatingSpacesInBrackets'
  | 'argument'
  | 'singleQuoted'
  | 'doubleQuoted'
  | 'escapeOuter'
  | 'escapeDoubleQuoted'
  | 'commandExecuted'
  | 'commandExecutedInner'

const SENSITIVE_SET = new Set(SENSITIVE_CONSOLE_COMMANDS.map((name) => name.toLowerCase()))

export function isSensitiveConsoleCommand(name: string): boolean {
  return SENSITIVE_SET.has(name.toLowerCase())
}

export function jsonNumber(value: number | bigint | string): ConsoleJsonValue {
  return { kind: 'number', raw: String(value) }
}

export function jsonAmount(duffs: bigint): ConsoleJsonValue {
  const negative = duffs < 0n
  const abs = negative ? -duffs : duffs
  const whole = abs / DUFFS_PER_DASH
  const frac = (abs % DUFFS_PER_DASH).toString().padStart(8, '0')
  return { kind: 'number', raw: `${negative ? '-' : ''}${whole}.${frac}` }
}

export function jsonObject(entries: ReadonlyArray<[string, ConsoleJsonValue]>): ConsoleJsonValue {
  const out: Record<string, ConsoleJsonValue> = {}
  for (const [key, value] of entries) {
    out[key] = value
  }
  return out
}

export function isJsonNumber(value: ConsoleJsonValue): value is { kind: 'number'; raw: string } {
  return (
    value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && 'kind' in value
    && value.kind === 'number'
    && typeof value.raw === 'string'
  )
}

export function formatConsoleJson(value: ConsoleJsonValue, indent = 2, depth = 0): string {
  if (value === null) return 'null'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'string') return JSON.stringify(value)
  if (isJsonNumber(value)) return value.raw

  const pad = ' '.repeat(indent * depth)
  const innerPad = ' '.repeat(indent * (depth + 1))

  if (Array.isArray(value)) {
    if (value.length === 0) return '[]'
    const lines = value.map((item) => `${innerPad}${formatConsoleJson(item, indent, depth + 1)}`)
    return `[\n${lines.join(',\n')}\n${pad}]`
  }

  const keys = Object.keys(value)
  if (keys.length === 0) return '{}'
  const lines = keys.map(
    (key) => `${innerPad}${JSON.stringify(key)}: ${formatConsoleJson(value[key], indent, depth + 1)}`,
  )
  return `{\n${lines.join(',\n')}\n${pad}}`
}

export function queryConsoleJson(value: ConsoleJsonValue, key: string): ConsoleJsonValue | undefined {
  if (Array.isArray(value)) {
    if (!/^\d+$/.test(key)) return undefined
    const index = Number.parseInt(key, 10)
    return index >= 0 && index < value.length ? value[index] : undefined
  }
  if (value !== null && typeof value === 'object' && !isJsonNumber(value)) {
    return Object.prototype.hasOwnProperty.call(value, key) ? value[key] : undefined
  }
  return undefined
}

function invalidSyntax(): ConsoleCommandError {
  return new ConsoleCommandError('parse', 'Invalid Syntax')
}

function parseLineSyncOrAsync(
  line: string,
  executor: ConsoleExecutor | null,
): Promise<ConsoleParsedResult> {
  const stack: string[][] = [[]]
  let depthSensitive = 0
  let filterBegin = 0
  const ranges: Array<[number, number]> = []

  const addToStack = (arg: string, chpos: number): void => {
    const top = stack[stack.length - 1]
    if ((top == null || top.length === 0) && depthSensitive === 0 && isSensitiveConsoleCommand(arg)) {
      depthSensitive = 1
      filterBegin = chpos
    }
    if (stack.length === 0) stack.push([])
    stack[stack.length - 1].push(arg)
  }

  const closeOutParams = (chpos: number): void => {
    if (depthSensitive > 0) {
      depthSensitive -= 1
      if (depthSensitive === 0) {
        ranges.push([filterBegin, chpos])
        filterBegin = 0
      }
    }
    stack.pop()
  }

  const terminated = line.endsWith('\n') ? line : `${line}\n`
  const execute = executor !== null

  return (async (): Promise<ConsoleParsedResult> => {
    let state: ParserState = 'eatingSpaces'
    let curarg = ''
    let last: ConsoleJsonValue = null
    let result = ''
    let resultIsJson = false

    for (let chpos = 0; chpos < terminated.length; chpos++) {
      const ch = terminated[chpos]

      if (state === 'commandExecuted' || state === 'commandExecutedInner') {
        let breakParsing = true
        if (ch === '[') {
          curarg = ''
          state = 'commandExecutedInner'
        } else if (state === 'commandExecutedInner') {
          if (ch !== ']') {
            curarg += ch
          } else {
            if (curarg.length > 0 && execute) {
              const next = queryConsoleJson(last, curarg)
              if (next === undefined) {
                throw new ConsoleCommandError('parse', 'Invalid result query')
              }
              last = next
            }
            state = 'commandExecuted'
          }
        } else {
          breakParsing = false
          closeOutParams(chpos)
          curarg = typeof last === 'string' ? last : formatConsoleJson(last)
          if (curarg.length > 0) {
            if (stack.length > 0) {
              addToStack(curarg, chpos)
            } else {
              result = curarg
              resultIsJson = typeof last !== 'string'
            }
          }
          curarg = ''
          state = 'eatingSpaces'
        }
        if (breakParsing) continue
      }

      switch (state) {
        case 'eatingSpaces':
        case 'eatingSpacesInArg':
        case 'eatingSpacesInBrackets':
        case 'argument':
        case 'commandExecuted':
        case 'commandExecutedInner': {
          if (ch === '"') {
            state = 'doubleQuoted'
          } else if (ch === "'") {
            state = 'singleQuoted'
          } else if (ch === '\\') {
            state = 'escapeOuter'
          } else if (ch === '(' || ch === ')' || ch === '\n') {
            if (state === 'eatingSpacesInArg') {
              throw invalidSyntax()
            }
            if (state === 'argument') {
              const top = stack[stack.length - 1]
              if (ch === '(' && top != null && top.length > 0) {
                if (depthSensitive > 0) depthSensitive += 1
                stack.push([])
              }
              if (stack.length === 0) {
                throw invalidSyntax()
              }
              addToStack(curarg, chpos)
              curarg = ''
              state = 'eatingSpacesInBrackets'
            }
            if ((ch === ')' || ch === '\n') && stack.length > 0) {
              if (executor !== null) {
                const frame = stack[stack.length - 1] ?? []
                if (frame.length === 0) {
                  throw invalidSyntax()
                }
                const [method, ...args] = frame
                last = await executor(method, args)
              }
              state = 'commandExecuted'
              curarg = ''
            }
          } else if (ch === ' ' || ch === ',' || ch === '\t') {
            if (state === 'eatingSpacesInArg' && curarg.length === 0 && ch === ',') {
              throw invalidSyntax()
            }
            if (state === 'argument') {
              addToStack(curarg, chpos)
              curarg = ''
            }
            if ((state === 'eatingSpacesInBrackets' || state === 'argument') && ch === ',') {
              state = 'eatingSpacesInArg'
            } else {
              state = 'eatingSpaces'
            }
          } else {
            curarg += ch
            state = 'argument'
          }
          break
        }
        case 'singleQuoted': {
          if (ch === "'") {
            state = 'argument'
          } else {
            curarg += ch
          }
          break
        }
        case 'doubleQuoted': {
          if (ch === '"') {
            state = 'argument'
          } else if (ch === '\\') {
            state = 'escapeDoubleQuoted'
          } else {
            curarg += ch
          }
          break
        }
        case 'escapeOuter': {
          curarg += ch
          state = 'argument'
          break
        }
        case 'escapeDoubleQuoted': {
          if (ch !== '"' && ch !== '\\') {
            curarg += '\\'
          }
          curarg += ch
          state = 'doubleQuoted'
          break
        }
      }
    }

    if (state === 'commandExecuted' && stack.length > 0) {
      closeOutParams(terminated.length)
    }

    let filtered = line
    for (let i = ranges.length - 1; i >= 0; i--) {
      const begin = Math.min(ranges[i][0], filtered.length)
      const end = Math.min(ranges[i][1], filtered.length)
      filtered = `${filtered.slice(0, begin)}(…)${filtered.slice(end)}`
    }

    if (state === 'commandExecuted') {
      if (typeof last === 'string') {
        return { value: last, isJson: false, filtered }
      }
      return { value: formatConsoleJson(last), isJson: true, filtered }
    }
    if (state === 'argument' || state === 'eatingSpaces') {
      return { value: result, isJson: resultIsJson, filtered }
    }
    throw new ConsoleCommandError('parse', 'unbalanced \' or "')
  })()
}

export function redactConsoleLine(line: string): string {
  const trimmed = line.trim()
  if (trimmed === '') return ''
  // Run the same state machine synchronously without executing any command.
  const stack: string[][] = [[]]
  let depthSensitive = 0
  let filterBegin = 0
  const ranges: Array<[number, number]> = []

  const addToStack = (arg: string, chpos: number): void => {
    const top = stack[stack.length - 1]
    if ((top == null || top.length === 0) && depthSensitive === 0 && isSensitiveConsoleCommand(arg)) {
      depthSensitive = 1
      filterBegin = chpos
    }
    if (stack.length === 0) stack.push([])
    stack[stack.length - 1].push(arg)
  }

  const closeOutParams = (chpos: number): void => {
    if (depthSensitive > 0) {
      depthSensitive -= 1
      if (depthSensitive === 0) {
        ranges.push([filterBegin, chpos])
        filterBegin = 0
      }
    }
    stack.pop()
  }

  const terminated = `${trimmed}\n`
  const machine: { state: ParserState } = { state: 'eatingSpaces' }
  let curarg = ''

  for (let chpos = 0; chpos < terminated.length; chpos++) {
    const ch = terminated[chpos]

    if (machine.state === 'commandExecuted' || machine.state === 'commandExecutedInner') {
      let breakParsing = true
      if (ch === '[') {
        curarg = ''
        machine.state = 'commandExecutedInner'
      } else if (machine.state === 'commandExecutedInner') {
        if (ch !== ']') {
          curarg += ch
        } else {
          machine.state = 'commandExecuted'
        }
      } else {
        breakParsing = false
        closeOutParams(chpos)
        curarg = ''
        machine.state = 'eatingSpaces'
      }
      if (breakParsing) continue
    }

    switch (machine.state) {
      case 'eatingSpaces':
      case 'eatingSpacesInArg':
      case 'eatingSpacesInBrackets':
      case 'argument':
      case 'commandExecuted':
      case 'commandExecutedInner': {
        if (ch === '"') {
          machine.state = 'doubleQuoted'
        } else if (ch === "'") {
          machine.state = 'singleQuoted'
        } else if (ch === '\\') {
          machine.state = 'escapeOuter'
        } else if (ch === '(' || ch === ')' || ch === '\n') {
          if (machine.state === 'eatingSpacesInArg') throw invalidSyntax()
          if (machine.state === 'argument') {
            const top = stack[stack.length - 1]
            if (ch === '(' && top != null && top.length > 0) {
              if (depthSensitive > 0) depthSensitive += 1
              stack.push([])
            }
            if (stack.length === 0) throw invalidSyntax()
            addToStack(curarg, chpos)
            curarg = ''
            machine.state = 'eatingSpacesInBrackets'
          }
          if ((ch === ')' || ch === '\n') && stack.length > 0) {
            machine.state = 'commandExecuted'
            curarg = ''
          }
        } else if (ch === ' ' || ch === ',' || ch === '\t') {
          if (machine.state === 'eatingSpacesInArg' && curarg.length === 0 && ch === ',') throw invalidSyntax()
          const hadArgOrBrackets = machine.state === 'eatingSpacesInBrackets' || machine.state === 'argument'
          if (machine.state === 'argument') {
            addToStack(curarg, chpos)
            curarg = ''
          }
          machine.state = hadArgOrBrackets && ch === ',' ? 'eatingSpacesInArg' : 'eatingSpaces'
        } else {
          curarg += ch
          machine.state = 'argument'
        }
        break
      }
      case 'singleQuoted':
        if (ch === "'") machine.state = 'argument'
        else curarg += ch
        break
      case 'doubleQuoted':
        if (ch === '"') machine.state = 'argument'
        else if (ch === '\\') machine.state = 'escapeDoubleQuoted'
        else curarg += ch
        break
      case 'escapeOuter':
        curarg += ch
        machine.state = 'argument'
        break
      case 'escapeDoubleQuoted':
        if (ch !== '"' && ch !== '\\') curarg += '\\'
        curarg += ch
        machine.state = 'doubleQuoted'
        break
    }
  }

  if (machine.state === 'commandExecuted' && stack.length > 0) {
    closeOutParams(terminated.length)
  }

  if (machine.state !== 'commandExecuted' && machine.state !== 'argument' && machine.state !== 'eatingSpaces') {
    throw new ConsoleCommandError('parse', 'unbalanced \' or "')
  }

  let filtered = trimmed
  for (let i = ranges.length - 1; i >= 0; i--) {
    const begin = Math.min(ranges[i][0], filtered.length)
    const end = Math.min(ranges[i][1], filtered.length)
    filtered = `${filtered.slice(0, begin)}(…)${filtered.slice(end)}`
  }
  return filtered
}

export function executeConsoleLine(
  line: string,
  executor: ConsoleExecutor,
): Promise<ConsoleParsedResult> {
  return parseLineSyncOrAsync(line.trim(), executor)
}

export function parseConsoleUInt(value: string): number {
  const trimmed = value.trim()
  if (!/^\d+$/.test(trimmed)) {
    throw new ConsoleCommandError('rpc', `JSON value is not an integer as expected: ${value}`, RPC_ERROR_CODE.TYPE_ERROR)
  }
  const parsed = Number.parseInt(trimmed, 10)
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new ConsoleCommandError('rpc', `Integer out of range: ${value}`, RPC_ERROR_CODE.TYPE_ERROR)
  }
  return parsed
}

export function parseConsoleBool(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed === 'true' || trimmed === '1') return true
  if (trimmed === 'false' || trimmed === '0') return false
  throw new ConsoleCommandError('rpc', `Expected type bool, got ${value}`, RPC_ERROR_CODE.TYPE_ERROR)
}

export function parseConsoleAmount(value: string): bigint {
  const trimmed = value.trim()
  const parts = trimmed.split('.')
  if (parts.length > 2) {
    throw new ConsoleCommandError('rpc', 'Invalid amount', RPC_ERROR_CODE.TYPE_ERROR)
  }
  const [intPart, fracPart = ''] = parts
  if (
    (intPart === '' && fracPart === '')
    || fracPart.length > 8
    || !/^\d*$/.test(intPart)
    || !/^\d*$/.test(fracPart)
  ) {
    throw new ConsoleCommandError('rpc', 'Invalid amount', RPC_ERROR_CODE.TYPE_ERROR)
  }
  const whole = intPart === '' ? 0n : BigInt(intPart)
  const frac = fracPart === '' ? 0n : BigInt(fracPart.padEnd(8, '0'))
  const duffs = whole * DUFFS_PER_DASH + frac
  if (duffs <= 0n) {
    throw new ConsoleCommandError('rpc', 'Invalid amount for send', RPC_ERROR_CODE.TYPE_ERROR)
  }
  return duffs
}

export function isHexHash64(value: string): boolean {
  return /^[0-9a-fA-F]{64}$/.test(value.trim())
}

export function isHexString(value: string): boolean {
  const trimmed = value.trim()
  return trimmed.length > 0 && trimmed.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(trimmed)
}

export function parseConsoleOutpoints(text: string): Outpoint[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new ConsoleCommandError('rpc', 'Invalid parameter, expected JSON array of outpoints', RPC_ERROR_CODE.INVALID_PARAMETER)
  }
  if (!Array.isArray(parsed)) {
    throw new ConsoleCommandError('rpc', 'Invalid parameter, expected array', RPC_ERROR_CODE.INVALID_PARAMETER)
  }
  return parsed.map((item) => {
    if (item == null || typeof item !== 'object') {
      throw new ConsoleCommandError('rpc', 'Invalid parameter, expected object', RPC_ERROR_CODE.INVALID_PARAMETER)
    }
    const { txid, vout } = item as { txid?: unknown; vout?: unknown }
    if (typeof txid !== 'string' || !isHexHash64(txid)) {
      throw new ConsoleCommandError('rpc', 'txid must be hexadecimal string', RPC_ERROR_CODE.INVALID_PARAMETER)
    }
    if (typeof vout !== 'number' || !Number.isInteger(vout) || vout < 0) {
      throw new ConsoleCommandError('rpc', 'Invalid parameter, vout cannot be negative', RPC_ERROR_CODE.INVALID_PARAMETER)
    }
    return { txid: txid.toLowerCase(), vout }
  })
}

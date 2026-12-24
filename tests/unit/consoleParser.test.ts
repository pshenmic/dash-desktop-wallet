import { describe, expect, it } from 'vitest'
import {
  executeConsoleLine,
  formatConsoleJson,
  isHexHash64,
  isSensitiveConsoleCommand,
  jsonAmount,
  jsonNumber,
  jsonObject,
  parseConsoleAmount,
  parseConsoleBool,
  parseConsoleOutpoints,
  parseConsoleUInt,
  redactConsoleLine,
} from '../../src/main/src/utils/consoleParser'
import { ConsoleCommandError, type ConsoleJsonValue } from '../../src/main/src/types/Console'

function makeFakeExecutor() {
  const calls: Array<{ method: string; args: string[] }> = []
  const executor = async (method: string, args: string[]): Promise<ConsoleJsonValue> => {
    calls.push({ method, args })
    if (method === 'getblockhash') return `hash${args[0]}`
    if (method === 'getblock') {
      return jsonObject([
        ['hash', args[0] ?? ''],
        ['tx', ['t0', 't1']],
        ['confirmations', jsonNumber(42)],
      ])
    }
    if (method === 'fail') {
      throw new ConsoleCommandError('rpc', 'bad param', -8)
    }
    return null
  }
  return { calls, executor }
}

describe('consoleParser', () => {
  it('parses space, comma, and parenthesized calls', async () => {
    const a = makeFakeExecutor()
    expect(await executeConsoleLine('getblockhash 0', a.executor)).toEqual({
      value: 'hash0',
      isJson: false,
      filtered: 'getblockhash 0',
    })
    expect(a.calls).toEqual([{ method: 'getblockhash', args: ['0'] }])

    const b = makeFakeExecutor()
    expect((await executeConsoleLine('getblockhash(0)', b.executor)).value).toBe('hash0')

    const c = makeFakeExecutor()
    expect((await executeConsoleLine('getblockhash,0', c.executor)).value).toBe('hash0')
  })

  it('evaluates nested calls and bracket result queries', async () => {
    const nested = makeFakeExecutor()
    const res = await executeConsoleLine('getblock(getblockhash(0) 1)', nested.executor)
    expect(res.isJson).toBe(true)
    expect(nested.calls[1]).toEqual({ method: 'getblock', args: ['hash0', '1'] })
    expect(res.value).toContain('"tx": [')

    const indexed = makeFakeExecutor()
    expect((await executeConsoleLine('getblock(getblockhash(0),1)[tx][1]', indexed.executor)).value).toBe('t1')

    const arr = makeFakeExecutor()
    expect((await executeConsoleLine('getblock(getblockhash(0))[tx]', arr.executor)).value).toBe('[\n  "t0",\n  "t1"\n]')

    const badQuery = makeFakeExecutor()
    await expect(executeConsoleLine('getblockhash(0)[missing]', badQuery.executor)).rejects.toMatchObject({
      kind: 'parse',
    })
  })

  it('handles single quotes, double quotes, escapes, and malformed syntax', async () => {
    const quoted = makeFakeExecutor()
    await executeConsoleLine('setlabel "a b" \'c d\' e\\ f "q\\"\\\\\\n"', quoted.executor)
    expect(quoted.calls[0].args).toEqual(['a b', 'c d', 'e f', 'q"\\\\n'])

    const unclosed = makeFakeExecutor()
    await expect(executeConsoleLine('setlabel "open', unclosed.executor)).rejects.toMatchObject({ kind: 'parse' })

    const doubleComma = makeFakeExecutor()
    await expect(executeConsoleLine('a(b,,c)', doubleComma.executor)).rejects.toMatchObject({ kind: 'parse' })
  })

  it('propagates RPC errors from executor', async () => {
    const fake = makeFakeExecutor()
    await expect(executeConsoleLine('fail 1', fake.executor)).rejects.toMatchObject({
      kind: 'rpc',
      code: -8,
      message: 'bad param',
    })
  })

  it('redacts sensitive command arguments like dash-qt', () => {
    expect(isSensitiveConsoleCommand('WALLETPASSPHRASE')).toBe(true)
    expect(isSensitiveConsoleCommand('getbalance')).toBe(false)
    expect(redactConsoleLine('walletpassphrase secret 60')).toBe('walletpassphrase(…)')
    expect(redactConsoleLine('WalletPassphrase  secret 60  ')).toBe('WalletPassphrase(…)')
    expect(redactConsoleLine('getbalance')).toBe('getbalance')
    expect(redactConsoleLine('signmessagewithprivkey(abc,def)')).toBe('signmessagewithprivkey(…)')
    expect(redactConsoleLine('getblock(upgradetohd("words" pass))')).toBe('getblock(upgradetohd(…))')
    expect(redactConsoleLine('help walletpassphrase')).toBe('help walletpassphrase')
    expect(() => redactConsoleLine('walletpassphrase "unbalanced')).toThrow()
  })

  it('formats exact Dash amounts and JSON values', () => {
    expect(formatConsoleJson(jsonAmount(100_000_000n))).toBe('1.00000000')
    expect(formatConsoleJson(jsonAmount(-2_250n))).toBe('-0.00002250')
    expect(formatConsoleJson(jsonAmount(0n))).toBe('0.00000000')
    expect(formatConsoleJson(jsonObject([['ok', true], ['n', jsonNumber(7)]]))).toBe('{\n  "ok": true,\n  "n": 7\n}')
  })

  it('parses amounts, booleans, uints, hashes, and outpoints', () => {
    expect(parseConsoleAmount('1')).toBe(100_000_000n)
    expect(parseConsoleAmount('0.5')).toBe(50_000_000n)
    expect(parseConsoleAmount('0.00000001')).toBe(1n)
    expect(() => parseConsoleAmount('0')).toThrow()
    expect(() => parseConsoleAmount('-1')).toThrow()
    expect(() => parseConsoleAmount('0.000000001')).toThrow()

    expect(parseConsoleBool('true')).toBe(true)
    expect(parseConsoleBool('1')).toBe(true)
    expect(parseConsoleBool('false')).toBe(false)
    expect(parseConsoleBool('0')).toBe(false)
    expect(() => parseConsoleBool('yes')).toThrow()

    expect(parseConsoleUInt('0')).toBe(0)
    expect(parseConsoleUInt('12')).toBe(12)
    expect(() => parseConsoleUInt('-1')).toThrow()

    const hash = 'ab'.repeat(32)
    expect(isHexHash64(hash)).toBe(true)
    expect(isHexHash64('abc')).toBe(false)
    expect(parseConsoleOutpoints(`[{"txid":"${hash}","vout":2}]`)).toEqual([{ txid: hash, vout: 2 }])
    expect(() => parseConsoleOutpoints('{}')).toThrow()
  })
})

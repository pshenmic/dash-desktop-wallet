import {describe, expect, it} from 'vitest'
import {
  buildDashPayUserUri,
  classifyDashPayLink,
  parseAppConnectUri,
  parseAppSignUri,
  parseDashPayUserUri,
  parseInvitationUri,
  redactSensitiveUri,
} from '../../src/main/src/utils/appConnectUri'

const SAMPLE_ID = 'Bwr4WHCPz5rFVAD87RqTs3izo4zpzwsEdKPWUT1NS1C7'
const SAMPLE_CONTRACT = 'GWRSAVFMjXx8HpQFaNJMqBV7MBgMK4br5UESsB4S31Ec'

describe('appConnectUri utils', () => {
  it('builds and parses dashpay://user share URIs', () => {
    const uri = buildDashPayUserUri(SAMPLE_ID, 'alice.dash')
    expect(uri).toBe(`dashpay://user?id=${SAMPLE_ID}&username=alice.dash`)
    expect(parseDashPayUserUri(uri)).toEqual({identityId: SAMPLE_ID, username: 'alice.dash'})
    expect(parseDashPayUserUri('dashpay://user?id=bad')).toBeNull()
  })

  it('classifies and redacts DashPay links', () => {
    expect(classifyDashPayLink(`dashpay://user?id=${SAMPLE_ID}`)).toBe('contact')
    expect(classifyDashPayLink('dashpay://invite?txid=abc&pk=secret')).toBe('invitation')
    expect(classifyDashPayLink('https://invitations.dashpay.io/claim?c=xyz')).toBe('invitation')
    expect(classifyDashPayLink('dash:XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwG')).toBe('payment')
    expect(classifyDashPayLink('https://example.com')).toBeNull()

    expect(redactSensitiveUri('dashpay://invite?pk=topsecret')).toBe('dashpay://invite?[redacted]')
    expect(redactSensitiveUri('dashpay://sign?st=secret')).toBe('dashpay://sign?[redacted]')
    expect(redactSensitiveUri('dashpay://connect?r=secret')).toBe('dashpay://connect?[redacted]')
  })

  it('parses valid dashpay://connect URIs and enforces network/expiry/HTTPS callback', () => {
    const nowMs = 1_700_000_000_000
    const uri = `dashpay://connect?n=t&name=Demo%20App&contract=${SAMPLE_CONTRACT}&cb=https%3A%2F%2Fapp.example.com%2Fcb&keys=AUTHENTICATION:HIGH:note&ts=${nowMs}`
    const parsed = parseAppConnectUri(uri, 'testnet', nowMs + 1_000)
    expect(parsed.valid).toBe(true)
    expect(parsed.kind).toBe('connect')
    expect(parsed.appName).toBe('Demo App')
    expect(parsed.origin).toBe('https://app.example.com')
    expect(parsed.contractId).toBe(SAMPLE_CONTRACT)
    expect(parsed.requestedKeys).toEqual([{
      purpose: 'AUTHENTICATION',
      securityLevel: 'HIGH',
      contractId: SAMPLE_CONTRACT,
      documentType: 'note',
    }])

    const wrongNet = parseAppConnectUri(uri, 'mainnet', nowMs + 1_000)
    expect(wrongNet.valid).toBe(false)
    expect(wrongNet.error).toMatch(/testnet/i)

    const expired = parseAppConnectUri(uri, 'testnet', nowMs + 15 * 60_000)
    expect(expired.valid).toBe(false)
    expect(expired.expired).toBe(true)

    const httpCb = `dashpay://connect?n=t&cb=http%3A%2F%2Fapp.example.com%2Fcb`
    expect(parseAppConnectUri(httpCb, 'testnet', nowMs).valid).toBe(false)
  })

  it('parses dashpay://sign v2 URIs and validates freshness window', () => {
    const nowSecs = 1_700_000_000
    const st = Buffer.from('sample-unsigned-transition').toString('base64url')
    const uri = `dashpay://sign?v=2&n=t&exp=${nowSecs + 600}&st=${st}&app=${SAMPLE_CONTRACT}`
    const parsed = parseAppSignUri(uri, 'testnet', nowSecs)
    expect(parsed.valid).toBe(true)
    expect(parsed.kind).toBe('sign')
    expect(parsed.transitionBytes).toBe(Buffer.from('sample-unsigned-transition').byteLength)
    expect(parsed.transitionHash).toMatch(/^[0-9a-f]{64}$/)

    const expired = parseAppSignUri(uri, 'testnet', nowSecs + 700)
    expect(expired.valid).toBe(false)
    expect(expired.expired).toBe(true)

    const tooFar = `dashpay://sign?v=2&n=t&exp=${nowSecs + 7200}&st=${st}`
    expect(parseAppSignUri(tooFar, 'testnet', nowSecs).valid).toBe(false)
  })

  it('parses invitation links and catches network mismatch', () => {
    const uri = `dashpay://invite?n=t&from=${SAMPLE_ID}&txid=deadbeef&contested=1`
    const parsed = parseInvitationUri(uri, 'testnet')
    expect(parsed.valid).toBe(true)
    expect(parsed.inviterId).toBe(SAMPLE_ID)
    expect(parsed.contestedAllowed).toBe(true)

    expect(parseInvitationUri(uri, 'mainnet').valid).toBe(false)
    expect(parseInvitationUri('https://example.com/invite', 'testnet').valid).toBe(false)
  })
})

import { DocumentWASM, IdentifierWASM } from 'dash-platform-sdk/types.js'
import {
  MAX_TOKEN_TRANSFERS,
  TOKEN_HISTORY_CONTRACT_ID,
  TOKEN_HISTORY_TRANSFER_DOCUMENT,
} from '../../../src/constants/tokens'
import type { PlatformTokenTransfer } from '../../../src/types/PlatformToken'
import { PlatformOperations } from '../../types/messages'
import { OperationContext, OperationError } from '../types'
import { resolveTokenInfo } from './info'

type Payload = PlatformOperations['tokenTransferHistory']['payload']
type Result = PlatformOperations['tokenTransferHistory']['result']

interface RawTransferRecord {
  id: string
  sender: string
  recipient: string
  amount: bigint
  createdAtMs: number | null
  publicNote: string | null
}

function parseTransferDocument(document: DocumentWASM): RawTransferRecord | null {
  const props = document.properties as Record<string, unknown> | null | undefined
  if (props == null) return null

  const rawRecipient = props.toIdentityId
  const rawAmount = props.amount
  if (rawRecipient == null || rawAmount == null) return null

  let recipient: string
  try {
    recipient = new IdentifierWASM(rawRecipient as string | Uint8Array | IdentifierWASM).base58()
  } catch {
    return null
  }

  let amount: bigint
  try {
    amount = typeof rawAmount === 'bigint' ? rawAmount : BigInt(rawAmount as number | string)
  } catch {
    return null
  }

  const createdAtMs = document.createdAt != null ? Number(document.createdAt) : null
  const publicNote = typeof props.publicNote === 'string' && props.publicNote.length > 0
    ? props.publicNote
    : null

  return {
    id: document.id.base58(),
    sender: document.ownerId.base58(),
    recipient,
    amount,
    createdAtMs,
    publicNote,
  }
}

export async function tokenTransferHistory(payload: Payload, ctx: OperationContext): Promise<Result> {
  const { sdk } = ctx
  const { identityId, tokenId, source } = payload

  const resolved = await resolveTokenInfo(sdk, tokenId, source, undefined, true)
  if (resolved.token === null) {
    throw new OperationError(
      resolved.unreadable === 'unverified'
        ? 'Could not verify this token on Dash Platform'
        : 'Platform has no token with this ID',
      'internal',
    )
  }

  if (!resolved.token.keepsTransferHistory) {
    return { token: resolved.token, kept: false, transfers: [] }
  }

  const historyContract = await sdk.dataContracts.getDataContractByIdentifier(TOKEN_HISTORY_CONTRACT_ID)
  const [sentDocs, receivedDocs] = await Promise.all([
    sdk.documents.query(
      historyContract,
      TOKEN_HISTORY_TRANSFER_DOCUMENT,
      [['tokenId', '==', tokenId], ['$ownerId', '==', identityId]],
      [['$createdAt', 'desc']],
      MAX_TOKEN_TRANSFERS,
    ),
    sdk.documents.query(
      historyContract,
      TOKEN_HISTORY_TRANSFER_DOCUMENT,
      [['tokenId', '==', tokenId], ['toIdentityId', '==', identityId]],
      [['$createdAt', 'desc']],
      MAX_TOKEN_TRANSFERS,
    ),
  ])

  const deduped = new Map<string, RawTransferRecord>()
  for (const doc of [...sentDocs, ...receivedDocs]) {
    const parsed = parseTransferDocument(doc)
    if (parsed == null) continue
    if (parsed.sender !== identityId && parsed.recipient !== identityId) continue
    if (!deduped.has(parsed.id)) {
      deduped.set(parsed.id, parsed)
    }
  }

  const sorted = [...deduped.values()].sort((a, b) => {
    const timeDiff = (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0)
    if (timeDiff !== 0) return timeDiff
    return b.id.localeCompare(a.id)
  }).slice(0, MAX_TOKEN_TRANSFERS)

  const transfers: PlatformTokenTransfer[] = sorted.map(row => {
    const sent = row.sender === identityId
    return {
      id: row.id,
      direction: sent ? 'sent' : 'received',
      counterparty: sent ? row.recipient : row.sender,
      amount: row.amount,
      createdAtMs: row.createdAtMs,
      publicNote: row.publicNote,
    }
  })

  return { token: resolved.token, kept: true, transfers }
}

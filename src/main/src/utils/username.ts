import {sha256} from '@noble/hashes/sha2.js'
import {concatBytes, utf8ToBytes} from '@noble/hashes/utils.js'
import {UsernameCheck, UsernameVote} from '../types/Username'

// DPNS v3 preorders bind the name to its owner as well, so only the identity
// that placed one can consume it to register the name.
export function dpnsNameHash(normalizedName: string): Uint8Array {
  return sha256(sha256(utf8ToBytes(normalizedName)))
}

export function dpnsOwnerNameHash(ownerId: Uint8Array, normalizedName: string): Uint8Array {
  return sha256(sha256(concatBytes(ownerId, utf8ToBytes(normalizedName))))
}

// A poll's end date is fixed when its first contender lands, so the earliest
// contender document dates it.
export function scheduledVoteEnd(createdAts: number[], durationMs: number): number | null {
  return createdAts.length > 0 ? Math.min(...createdAts) + durationMs : null
}

// A contested name has no domain document until its vote awards it, so the
// contest is consulted only when the document is absent.
export function usernameStatusOf(
  identifier: string,
  domainOwner: string | null,
  vote: UsernameVote | null,
): UsernameCheck['status'] {
  if (domainOwner != null) return domainOwner === identifier ? 'registered' : 'taken'
  if (vote == null) return 'missing'

  switch (vote.outcome) {
    case 'WonByIdentity': return vote.winner === identifier ? 'registered' : 'taken'
    case 'Locked': return 'locked'
    case 'NoWinner': return 'missing'
    case null: return vote.contenders.some(contender => contender.identifier === identifier) ? 'voting' : 'missing'
  }
}

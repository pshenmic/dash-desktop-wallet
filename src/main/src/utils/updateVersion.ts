import type { GithubReleaseAsset, ParsedSemver, UpdateChannel, UpdateReleaseInfo } from '../types/Updates'

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/
const RC_RE = /^rc\.(\d+)$/

export function parseSemver(raw: string): ParsedSemver | null {
  const match = SEMVER_RE.exec(raw.trim())
  if (!match) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null,
    build: match[5] ?? null,
  }
}

function comparePrerelease(a: string | null, b: string | null): number {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1

  const partsA = a.split('.')
  const partsB = b.split('.')
  const len = Math.max(partsA.length, partsB.length)

  for (let i = 0; i < len; i += 1) {
    const partA = partsA[i]
    const partB = partsB[i]
    if (partA === undefined) return -1
    if (partB === undefined) return 1
    if (partA === partB) continue

    const numA = /^\d+$/.test(partA)
    const numB = /^\d+$/.test(partB)
    if (numA && numB) return Number(partA) - Number(partB)
    if (numA) return -1
    if (numB) return 1
    return partA < partB ? -1 : 1
  }

  return 0
}

export function compareSemver(a: ParsedSemver, b: ParsedSemver): number {
  if (a.major !== b.major) return a.major - b.major
  if (a.minor !== b.minor) return a.minor - b.minor
  if (a.patch !== b.patch) return a.patch - b.patch
  return comparePrerelease(a.prerelease, b.prerelease)
}

export function isReleaseCandidate(parsed: ParsedSemver): boolean {
  return parsed.prerelease !== null && RC_RE.test(parsed.prerelease)
}

export function isOfferedForChannel(
  channel: UpdateChannel,
  currentVersion: string,
  candidateTag: string,
): boolean {
  const current = parseSemver(currentVersion)
  const candidate = parseSemver(candidateTag)
  if (!current || !candidate) return false
  if (candidate.build !== null) return false

  const matchesChannel = channel === 'stable'
    ? candidate.prerelease === null
    : candidate.prerelease === null || isReleaseCandidate(candidate)

  if (!matchesChannel) return false
  return compareSemver(candidate, current) > 0
}

export function selectLatestUpdate(
  releases: readonly GithubReleaseAsset[],
  currentVersion: string,
  channel: UpdateChannel,
): UpdateReleaseInfo | null {
  let best: { parsed: ParsedSemver; info: UpdateReleaseInfo } | null = null

  for (const release of releases) {
    if (release.draft) continue
    const tag = typeof release.tag_name === 'string' ? release.tag_name.trim() : ''
    if (!tag) continue
    if (!isOfferedForChannel(channel, currentVersion, tag)) continue

    const parsed = parseSemver(tag)
    if (!parsed) continue

    const version = `${parsed.major}.${parsed.minor}.${parsed.patch}${parsed.prerelease ? `-${parsed.prerelease}` : ''}`
    const htmlUrl = typeof release.html_url === 'string' && release.html_url.startsWith('https://')
      ? release.html_url
      : ''
    if (!htmlUrl) continue

    if (!best || compareSemver(parsed, best.parsed) > 0) {
      best = {
        parsed,
        info: {
          version,
          tagName: tag,
          name: typeof release.name === 'string' && release.name.trim() ? release.name.trim() : null,
          htmlUrl,
          publishedAt: typeof release.published_at === 'string' ? release.published_at : null,
          prerelease: Boolean(release.prerelease) || parsed.prerelease !== null,
          notes: typeof release.body === 'string' ? release.body : null,
        },
      }
    }
  }

  return best?.info ?? null
}

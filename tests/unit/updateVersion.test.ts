import { describe, expect, it } from 'vitest'
import {
  compareSemver,
  isOfferedForChannel,
  parseSemver,
  selectLatestUpdate,
} from '../../src/main/src/utils/updateVersion'

describe('updateVersion', () => {
  it('parses and compares semver versions including prereleases', () => {
    const stable = parseSemver('v1.2.0')!
    const rc1 = parseSemver('1.2.0-rc.1')!
    const rc2 = parseSemver('1.2.0-rc.2')!
    const rc10 = parseSemver('1.2.0-rc.10')!

    expect(compareSemver(rc1, rc2)).toBeLessThan(0)
    expect(compareSemver(rc2, rc10)).toBeLessThan(0)
    expect(compareSemver(rc10, stable)).toBeLessThan(0)
    expect(compareSemver(stable, parseSemver('1.2.0')!)).toBe(0)
    expect(parseSemver('invalid')).toBeNull()
  })

  it('filters releases by stable vs candidate channel', () => {
    expect(isOfferedForChannel('stable', '1.1.0-rc.2', 'v1.1.0')).toBe(true)
    expect(isOfferedForChannel('stable', '1.1.0-rc.2', 'v1.1.0-rc.3')).toBe(false)
    expect(isOfferedForChannel('stable', '1.1.0', 'v1.1.0')).toBe(false)
    expect(isOfferedForChannel('candidate', '1.1.0-rc.2', 'v1.1.0-rc.3')).toBe(true)
    expect(isOfferedForChannel('candidate', '1.1.0-rc.2', 'v1.1.0-beta.5')).toBe(false)
    expect(isOfferedForChannel('candidate', '1.1.0-rc.2', 'v1.1.0')).toBe(true)
    expect(isOfferedForChannel('stable', '1.1.0', 'v1.2.0+meta')).toBe(false)
  })

  it('selects the newest valid non-draft release for the chosen channel', () => {
    const releases = [
      {
        tag_name: 'v1.3.0',
        draft: true,
        prerelease: false,
        html_url: 'https://github.com/pshenmic/dash-desktop-wallet/releases/tag/v1.3.0',
      },
      {
        tag_name: 'v1.2.0-rc.1',
        draft: false,
        prerelease: true,
        html_url: 'https://github.com/pshenmic/dash-desktop-wallet/releases/tag/v1.2.0-rc.1',
      },
      {
        tag_name: 'v1.1.5',
        draft: false,
        prerelease: false,
        html_url: 'https://github.com/pshenmic/dash-desktop-wallet/releases/tag/v1.1.5',
      },
      {
        tag_name: 'v1.1.0-rc.1',
        draft: false,
        prerelease: true,
        html_url: 'https://github.com/pshenmic/dash-desktop-wallet/releases/tag/v1.1.0-rc.1',
      },
    ]

    expect(selectLatestUpdate(releases, '1.1.0-rc.2', 'stable')?.version).toBe('1.1.5')
    expect(selectLatestUpdate(releases, '1.1.0-rc.2', 'candidate')?.version).toBe('1.2.0-rc.1')
    expect(selectLatestUpdate(releases, '1.2.0', 'candidate')).toBeNull()
  })
})

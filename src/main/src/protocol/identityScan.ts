import {IDENTITY_SCAN_LIMIT} from '../constants/addresses'
import type {PlatformWorkerService} from '../services/platform/PlatformWorkerService'
import type {Network} from '../types/Network'

export async function findNextIdentityIndex(
  platform: Pick<PlatformWorkerService, 'request'>,
  seed: Uint8Array,
  startIndex: number,
  network: Network,
): Promise<number> {
  const {nextFreeIndex} = await platform.request('identityScan', network, {
    seed,
    startIndex,
    gapLimit: 1,
    scanLimit: IDENTITY_SCAN_LIMIT,
  })
  return nextFreeIndex
}

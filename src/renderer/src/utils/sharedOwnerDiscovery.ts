import { API } from '@renderer/api'
import type { GetAddressesResponse, SharedRegistrationFundingPreviewDto } from '@renderer/api/types'
import {
  refreshImportedMasternodeKeys,
  refreshMasternodes,
  refreshUnmatchedImportedMasternodeKeys,
} from '@renderer/hooks/useMasternodes'
import { recordPendingPreRegistrationKey } from '@renderer/utils/sharedRegistration'

export async function linkWalletShareOwnersForDiscovery(
  walletId: string,
  shares: SharedRegistrationFundingPreviewDto['shares'],
  password: string,
): Promise<void> {
  if (password.length === 0) return
  const [book, importedKeys] = await Promise.all([
    API.getAddresses(walletId),
    API.getImportedMasternodeKeys(walletId),
  ])
  const typedBook = book as GetAddressesResponse
  const walletAddressSet = new Set(
    [...(typedBook.receiving ?? []), ...(typedBook.change ?? [])].map(entry => entry.address),
  )
  const importedOwnerSet = new Set(
    importedKeys.filter(key => key.role === 'owner').map(key => key.publicKey),
  )
  const untrackedOwners = [...new Set(
    shares
      .map(share => share.ownerAddress)
      .filter(address => walletAddressSet.has(address) && !importedOwnerSet.has(address)),
  )]
  if (untrackedOwners.length === 0) return

  for (const address of untrackedOwners) {
    const { wif } = await API.exportKeyByAddress(walletId, address, password)
    await API.importMasternodeKey(walletId, 'owner', wif, password)
    recordPendingPreRegistrationKey(walletId, { role: 'owner', publicKey: address })
  }
  await Promise.all([
    refreshImportedMasternodeKeys(walletId),
    refreshUnmatchedImportedMasternodeKeys(walletId),
    refreshMasternodes(walletId),
  ]).catch(() => {})
}

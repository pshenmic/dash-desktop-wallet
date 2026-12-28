import {describe, it, expect, beforeEach, vi} from 'vitest'
import {GetWalletBalance} from '../../src/main/src/api/wallet/getWalletBalance'
import {GetTransactionsHandler} from '../../src/main/src/api/wallet/getTransactions'
import {CreateWalletHandler} from '../../src/main/src/api/wallet/createWallet'
import {WalletService} from '../../src/main/src/services/wallet/WalletService'
import {WalletProvider} from '../../src/main/src/providers/WalletProvider'
import {WalletProviderFactory} from '../../src/main/src/providers/WalletProviderFactory'
import {CoreDiscoveryProcess} from '../../src/main/src/processes/CoreDiscoveryProcess'
import {ApplicationService} from '../../src/main/src/services/app/ApplicationService'
import {PlatformHistoryService} from '../../src/main/src/services/platform/PlatformHistoryService'
import {ShieldedService} from '../../src/main/src/services/platform/ShieldedService'
import {harness, PASSWORD, VALID_SEEDPHRASE} from './harness'

const providerStub = (walletBalance: bigint): WalletProvider => ({
  getWalletBalance: async () => walletBalance,
  // Reaching this means the wallet total went back to summing whatever address
  // list the caller passed.
  getBalance: async () => { throw new Error('per-address balance is not the wallet total') },
  getWalletUtxos: async () => [],
  ensureReady: async () => undefined,
  ensureReadyToList: async () => undefined,
  getConnectionStatus: async () => 'online',
  scanAddressUsage: async () => null,
  getUsedAddresses: async () => [],
  getWalletTransactions: async () => [],
  getAddressInfos: async () => [],
  getTransactionByHash: async () => { throw new Error('unused') },
  getTxLockStatus: async () => ({instantLocked: false, chainlocked: false, confirmed: false}),
  nextUnusedAddress: async () => '',
  getMasternodes: async () => null,
  getMasternodeSnapshot: async () => null,
  getMasternodeHistory: async () => null,
  getRegisteredPlatformNodeIds: async () => null,
  watchMasternodes: async () => [],
  getProposals: async () => null,
  getProposalTally: async () => null,
  getProposalVotes: async () => null,
  refreshGovernance: async () => undefined,
})

describe('wallet balance', () => {
  let walletService: WalletService
  let providers: WalletProviderFactory
  let discovery: CoreDiscoveryProcess
  let applicationService: ApplicationService
  let createWalletHandler: CreateWalletHandler
  let balanceHandler: GetWalletBalance
  let transactionsHandler: GetTransactionsHandler
  let request: ReturnType<typeof vi.fn>
  let walletId: string

  beforeEach(async () => {
    const wired = await harness()
    walletService = wired.walletService
    providers = wired.providers
    discovery = wired.coreDiscovery
    applicationService = wired.applicationService
    createWalletHandler = wired.createWalletHandler
    request = wired.request
    const preferences = applicationService.preferences
    balanceHandler = new GetWalletBalance(walletService, wired.identityService, discovery, preferences)
    transactionsHandler = new GetTransactionsHandler(
      walletService,
      {getTransactions: async () => [], lastRefreshFailed: () => false} as unknown as PlatformHistoryService,
      {getAddresses: async () => []} as unknown as ShieldedService,
      discovery, preferences,
    )
    walletId = await createWalletHandler.handle(null as never, VALID_SEEDPHRASE, 'testnet', PASSWORD)
  })

  it('reports the provider total rather than a per-address sum', async () => {
    vi.spyOn(providers, 'forWallet').mockReturnValue(providerStub(4_820_046_182_581n))
    request.mockResolvedValue({infos: []})

    const balance = await balanceHandler.handle(null as never, walletId)

    expect(balance.dash.amount).toBe(4_820_046_182_581n)
    expect(balance.credits.amount).toBe(0n)
  })

  it('waits for xpub discovery before reading RPC balance and history', async () => {
    applicationService.preferences.general.connectionType = 'rpc'
    const order: string[] = []
    vi.spyOn(discovery, 'ensureXpubAddressWindow').mockImplementation(async () => {
      order.push('discovery')
    })
    vi.spyOn(providers, 'forWallet').mockImplementation(() => {
      order.push('provider')
      return providerStub(0n)
    })
    request.mockResolvedValue({infos: []})

    await balanceHandler.handle(null as never, walletId)
    await transactionsHandler.handle(null as never, walletId)

    expect(order).toEqual(['discovery', 'provider', 'discovery', 'provider'])
  })

  it('does not run xpub discovery for p2p reads', async () => {
    const ensureXpubAddressWindow = vi.spyOn(discovery, 'ensureXpubAddressWindow')
    vi.spyOn(providers, 'forWallet').mockReturnValue(providerStub(0n))
    request.mockResolvedValue({infos: []})

    await balanceHandler.handle(null as never, walletId)
    await transactionsHandler.handle(null as never, walletId)

    expect(ensureXpubAddressWindow).not.toHaveBeenCalled()
  })

  // A username costs a DPNS document search per identity, and the total never
  // reads one.
  it('does not pay for usernames it never reads', async () => {
    vi.spyOn(providers, 'forWallet').mockReturnValue(providerStub(0n))
    request.mockResolvedValue({infos: []})

    await balanceHandler.handle(null as never, walletId)

    expect(request).toHaveBeenCalledWith(
      'identityInfos',
      'testnet',
      expect.objectContaining({skipDPNS: true}),
    )
  })

  it('still adds identity credits alongside it', async () => {
    vi.spyOn(providers, 'forWallet').mockReturnValue(providerStub(1_000n))
    request.mockResolvedValue({infos: [{balance: 500n}, {balance: 250n}]})

    const balance = await balanceHandler.handle(null as never, walletId)

    expect(balance.dash.amount).toBe(1_000n)
    expect(balance.credits.amount).toBe(750n)
  })
})

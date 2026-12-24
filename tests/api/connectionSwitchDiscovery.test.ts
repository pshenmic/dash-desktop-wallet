import {describe, it, expect, beforeEach, vi} from 'vitest'
import {SetConnectionTypeHandler} from '../../src/main/src/api/setConnectionType'
import {CreateWalletHandler} from '../../src/main/src/api/wallet/createWallet'
import {SelectWallet} from '../../src/main/src/api/wallet/selectWallet'
import {WalletService} from '../../src/main/src/services/wallet/WalletService'
import {CoreDiscoveryService} from '../../src/main/src/services/core/CoreDiscoveryService'
import type {MasternodeService} from '../../src/main/src/services/core/MasternodeService'
import type {WalletConnectService} from '../../src/main/src/services/platform/WalletConnectService'
import {ApplicationService} from '../../src/main/src/services/app/ApplicationService'
import {WalletDAO} from '../../src/main/src/database/WalletDAO'
import {harness, PASSWORD, VALID_SEEDPHRASE} from './harness'

describe('connection type switch', () => {
  let walletService: WalletService
  let discovery: CoreDiscoveryService
  let applicationService: ApplicationService
  let createWalletHandler: CreateWalletHandler
  let walletDAO: WalletDAO
  let handler: SetConnectionTypeHandler
  let rediscover: ReturnType<typeof vi.spyOn>
  const rediscoverNodes = vi.fn().mockResolvedValue(undefined)

  beforeEach(async () => {
    const wired = await harness()
    walletService = wired.walletService
    discovery = wired.coreDiscoveryService
    applicationService = wired.applicationService
    createWalletHandler = wired.createWalletHandler
    walletDAO = wired.walletDAO
    // Discovery under 'rpc' would reach the Dashscan API.
    rediscover = vi.spyOn(discovery, 'rediscoverCoreAddresses').mockResolvedValue(undefined)
    rediscoverNodes.mockClear()
    handler = new SetConnectionTypeHandler(applicationService, walletService, discovery, {rediscover: rediscoverNodes} as unknown as MasternodeService)
  })

  it('refreshes nodes after loading the selected wallet addresses', async () => {
    const walletId = await createWalletHandler.handle(null as never, VALID_SEEDPHRASE, 'testnet', PASSWORD)
    const select = new SelectWallet(
      walletService,
      discovery,
      {rediscover: rediscoverNodes} as unknown as MasternodeService,
      {handleWalletSwitch: vi.fn().mockResolvedValue(undefined)} as unknown as WalletConnectService,
    )
    await select.handle(null as never, walletId)
    await vi.waitFor(() => expect(rediscoverNodes).toHaveBeenCalledWith(walletId))
  })

  it('rediscovers addresses for the selected wallet when the mode changes', async () => {
    const walletId = await createWalletHandler.handle(null as never, VALID_SEEDPHRASE, 'testnet', PASSWORD)
    await walletDAO.setSelectedWallet(walletId)

    await handler.handle(null as never, 'rpc')

    expect(applicationService.preferences.general.connectionType).toBe('rpc')
    expect(rediscover).toHaveBeenCalledWith(walletId)
    await vi.waitFor(() => expect(rediscoverNodes).toHaveBeenCalledWith(walletId))
  })

  it('does not rediscover when the mode is re-applied unchanged', async () => {
    const walletId = await createWalletHandler.handle(null as never, VALID_SEEDPHRASE, 'testnet', PASSWORD)
    await walletDAO.setSelectedWallet(walletId)

    await handler.handle(null as never, 'p2p')

    expect(rediscover).not.toHaveBeenCalled()
    expect(rediscoverNodes).not.toHaveBeenCalled()
  })

  it('still applies the preference with no wallet selected', async () => {
    await handler.handle(null as never, 'rpc')

    expect(applicationService.preferences.general.connectionType).toBe('rpc')
    expect(rediscover).not.toHaveBeenCalled()
    expect(rediscoverNodes).not.toHaveBeenCalled()
  })
})

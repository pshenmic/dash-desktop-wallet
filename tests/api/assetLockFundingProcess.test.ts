import {expect, it, vi} from 'vitest'
import {StartAssetLockFundingHandler} from '../../src/main/src/api/wallet/startAssetLockFunding'
import {GetAssetLockFundingStateHandler} from '../../src/main/src/api/wallet/getAssetLockFundingState'
import {ResumeAssetLockFundingHandler} from '../../src/main/src/api/wallet/resumeAssetLockFunding'
import {DismissAssetLockFundingHandler} from '../../src/main/src/api/wallet/dismissAssetLockFunding'
import {AssetLockDAO} from '../../src/main/src/database/AssetLockDAO'
import {AssetLockFundingStatus} from '../../src/main/src/enums/AssetLockFundingStatus'
import {AssetLockFundingProcess} from '../../src/main/src/processes/AssetLockFundingProcess'
import {AssetLockService} from '../../src/main/src/services/platform/AssetLockService'
import {IdentityRegistrationService} from '../../src/main/src/services/platform/IdentityRegistrationService'
import {encryptMnemonic} from '../../src/main/src/utils'
import * as core from '../../src/main/src/utils/coreSDK'
import {harness, PASSWORD, VALID_SEEDPHRASE} from './harness'

it('resumes an interrupted registration from SQLite without building or sending a second L1 transaction', async () => {
  const {knex, walletDAO, identityDAO, walletService, coreLockService, platformWorkerService, walletSyncService, providers, request} = await harness()
  const walletId = 'restored'
  const txid = 'ab'.repeat(32)
  const event = null as never
  try {
    await walletDAO.saveWallet(encryptMnemonic(VALID_SEEDPHRASE, PASSWORD, 1000), walletId, 'testnet', null)
    const build = vi.spyOn(coreLockService, 'buildAssetLock').mockResolvedValue({
      tx: {hex: () => '00'} as never, txid, inputAddresses: [],
      creditAddress: 'credit', creditDerivationPath: "m/9'/1'/5'/1'/3",
    })
    const send = vi.spyOn(walletSyncService, 'broadcastTransaction').mockRejectedValue(new Error('response lost'))
    vi.spyOn(core, 'coreSDK').mockReturnValue({getTransaction: async () => ({height: 42, confirmations: 1})} as never)
    request.mockImplementation(async (operation: string) => {
      switch (operation) {
        case 'identityScan': return {identities: [], nextFreeIndex: 3}
        case 'nodeStatus': return {chain: {coreChainLockedHeight: 42}}
        case 'identityCreateFromAssetLock': return {identifier: 'created', stHash: 'registered'}
        default: throw new Error(operation)
      }
    })
    const open = () => {
      const locks = new AssetLockService(walletDAO, new AssetLockDAO(knex), walletSyncService, platformWorkerService)
      const identities = new IdentityRegistrationService(identityDAO, platformWorkerService)
      return new AssetLockFundingProcess(
        walletService, locks, null as never, identities, null as never, null as never,
        {lockTransitionFee: async () => 1000n} as never, null as never, coreLockService, walletSyncService, providers,
      )
    }

    const first = open()
    await new StartAssetLockFundingHandler(first).handle(event, walletId, '', 200_000n, PASSWORD, 'identity')
    await vi.waitFor(async () => expect(await first.getState(walletId)).toMatchObject({phase: 'resumable', txid}))

    const restored = open()
    const read = new GetAssetLockFundingStateHandler(restored)
    expect(await read.handle(event, walletId)).toMatchObject({phase: 'resumable', kind: 'identity', txid})
    await expect(restored.start(walletId, PASSWORD, {kind: 'address', destination: 'other', amountDuffs: 1n}))
      .rejects.toThrow(/resume it first/)
    await new ResumeAssetLockFundingHandler(restored).handle(event, walletId, PASSWORD)
    await vi.waitFor(async () => {
      expect(await read.handle(event, walletId)).toMatchObject({
        phase: 'done', lockKind: 'chain', chainLockedHeight: 42, stHash: 'registered', identityIdentifier: 'created',
      })
    })
    expect(build).toHaveBeenCalledOnce()
    expect(send).toHaveBeenCalledOnce()
    expect(await identityDAO.getByIdentifier(walletId, 'created')).toMatchObject({identityIndex: 3, assetLockTxid: txid})
    await new DismissAssetLockFundingHandler(restored).handle(event, walletId)
    expect(await read.handle(event, walletId)).toMatchObject({phase: 'idle'})
    expect(await knex('asset_lock_fundings').where({wallet_id: walletId})).toMatchObject([
      {txid, status: AssetLockFundingStatus.Done, st_hash: 'registered'},
    ])
  } finally {
    vi.restoreAllMocks()
    await knex.destroy()
  }
})

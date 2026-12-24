import { describe, expect, it, vi } from 'vitest'
import { Output, PrivateKey, Transaction as SDKTransaction } from 'dash-core-sdk'
import { CONSOLE_CATEGORIES, CONSOLE_COMMANDS, RPC_ERROR_CODE, SENSITIVE_CONSOLE_COMMANDS } from '../../src/main/src/constants/console'
import { ConsoleService } from '../../src/main/src/services/app/ConsoleService'
import { encodeP2pkhAddress, hash160, signMessageHash } from '../../src/main/src/utils/messageSigning'
import { commonCommandPrefix, filterConsoleCommands, formatConsoleTranscript, stepConsoleHistory, tokenizeConsoleJson } from '../../src/renderer/src/utils/console'

function makeFixture() {
  const walletId = 'w1'
  const pk = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 1), 'testnet', true)
  const address = encodeP2pkhAddress(hash160(pk.getPublicKey().inner), 'testnet')
  const txid = '11'.repeat(32)
  const proTxHash = '22'.repeat(32)
  const proposalHash = '33'.repeat(32)

  const wallet = {
    walletId,
    network: 'testnet' as const,
    label: 'Primary',
    encryptedMnemonic: '',
    selected: true,
    platformXpub: null,
    coreXpub: null,
    dashPayXpub: null,
  }

  const syncStatus = {
    phase: 'synced' as const,
    network: 'testnet' as const,
    walletId,
    tipHeight: 12345,
    tipHash: 'aa'.repeat(32),
    estimatedChainHeight: 12345,
    cfheadersHeight: 12345,
    cfilterScanHeight: 12345,
    matchedBlocksPending: 0,
    peerCount: 2,
    filterCapablePeerCount: 1,
    lockPeerCount: 1,
    peerMode: 'dynamic' as const,
    phaseEtaMs: null,
    lastError: null,
    updatedAt: Date.now(),
  }

  const walletService = {
    getAllWallets: vi.fn(async () => [wallet]),
    getWalletById: vi.fn(async (id: string) => (id === walletId ? wallet : null)),
    getSelectedWallet: vi.fn(async () => wallet),
    getUtxos: vi.fn(async () => [
      { txid, vout: 0, satoshis: 150_000_000n, address, height: 12340, timestamp: new Date(1700000000_000), confirmations: 6, isLocked: false, collateral: false },
      { txid, vout: 1, satoshis: 25_000_000n, address, height: 0, timestamp: new Date(1700000000_000), confirmations: 0, isLocked: false, collateral: false },
      { txid, vout: 2, satoshis: 50_000_000n, address, height: 12330, timestamp: new Date(1700000000_000), confirmations: 16, isLocked: true, collateral: false },
    ]),
    setUtxoLocked: vi.fn(async () => {}),
    getTransactions: vi.fn(async () => ({
      core: [
        {
          address,
          type: 'CLASSIC',
          direction: 1,
          inAmount: 0n,
          outAmount: 150_000_000n,
          transferAmount: 150_000_000n,
          usdAmount: '0.0',
          date: new Date(1700000000_000),
          size: 225,
          blockHeight: 12340,
          status: 'Locked' as const,
          walletId,
          confirmations: 6,
          txid,
          vin: [],
          vout: [],
          instantLocked: true,
          chainlocked: true,
          isLocal: false,
        },
      ],
      platform: [],
      platformFailed: false,
    })),
    getTransactionByHash: vi.fn(async () => {
      throw new Error('not found')
    }),
    getAddressesByWalletId: vi.fn(async () => ({
      receiving: [{ walletId, accountId: 0, address, derivationPath: "m/44'/1'/0'/0/0", index: 0, isChange: false, isUsed: true, label: 'Main' }],
      change: [],
    })),
    addAddress: vi.fn(async () => address),
    setAddressLabel: vi.fn(async () => {}),
  }

  const mnList = [
    {
      proTxHash,
      type: 'Evo',
      status: 'ENABLED',
      posePenaltyScore: 0,
      collateralTxid: txid,
      collateralVout: 0,
      collateralAddress: address,
      serviceAddress: '127.0.0.1:19999',
      payeeAddress: address,
      ownerAddress: address,
      votingAddress: address,
      operatorPublicKey: '44'.repeat(48),
      platformNodeId: null,
      platformP2PPort: 36656,
      platformHttpPort: 1443,
      lastPaidBlock: 12300,
      lastPaidTime: 1700000000,
      registeredHeight: 12000,
      isShared: false,
      shares: null,
    },
  ]

  const walletSyncService = {
    getStatus: vi.fn(() => syncStatus),
    getConnectedPeers: vi.fn(async () => [
      { pool: 'sync', host: '1.2.3.4', port: 19999, userAgent: '/Dash Core:22.0.0/', pingMs: 42 },
    ]),
    getMasternodeList: vi.fn(() => mnList),
    broadcastTransaction: vi.fn(async () => ({ txid, peersDelivered: ['1.2.3.4:19999'] })),
  }

  const masternodeService = {
    getMasternodes: vi.fn(async () => mnList),
  }

  const governanceService = {
    getProposals: vi.fn(async () => [
      {
        hash: proposalHash,
        name: 'test-prop',
        url: 'https://dash.org',
        paymentAddress: address,
        paymentDuffs: 1_000_000_000n,
        startEpoch: 1700000000,
        endEpoch: 1702500000,
        createdAt: 1700000000,
        collateralHash: txid,
      },
    ]),
    getProposalTally: vi.fn(async () => ({ yes: 10, no: 2, abstain: 1 })),
  }

  const messageSigningService = {
    signMessage: vi.fn(async (_w: string, _a: string, message: string, password: string) => {
      if (password !== 'secret') throw new Error('Invalid wallet password')
      return signMessageHash(pk.bytes(), message, true)
    }),
    verifyMessage: vi.fn((addr: string, message: string, sig: string) => {
      const expected = signMessageHash(pk.bytes(), message, true)
      if (addr !== address) return { outcome: 'invalidAddress' as const, valid: false, recoveredAddress: null, message: 'Invalid address' }
      if (sig === expected) return { outcome: 'verified' as const, valid: true, recoveredAddress: address, message: 'Message verified.' }
      return { outcome: 'notSigned' as const, valid: false, recoveredAddress: address, message: 'Message verification failed.' }
    }),
  }

  const applicationService = {
    preferences: {
      general: { connectionType: 'p2p' as const, coreFeeMultiplier: 1 },
      network: { mode: 'dynamic' as const },
    },
  }

  const service = new ConsoleService(
    walletService as never,
    walletSyncService as never,
    masternodeService as never,
    governanceService as never,
    messageSigningService as never,
    applicationService as never,
  )

  return { service, walletId, address, txid, proTxHash, proposalHash, walletService, walletSyncService }
}

describe('ConsoleService', () => {
  it('keeps the command table sorted and categorized', () => {
    const names = CONSOLE_COMMANDS.map((c) => c.name)
    expect(names).toEqual([...names].sort())
    for (const cmd of CONSOLE_COMMANDS) {
      expect(CONSOLE_CATEGORIES).toContain(cmd.category)
      expect(cmd.sensitive).toBe(SENSITIVE_CONSOLE_COMMANDS.includes(cmd.name))
    }
  })

  it('answers help, help-console, clear, and refuses stop safely', async () => {
    const { service, walletId } = makeFixture()
    const help = await service.execute(walletId, 'help')
    expect(help.ok).toBe(true)
    if (help.ok) {
      expect(help.value).toContain('== Blockchain ==')
      expect(help.value).toContain('getwalletinfo')
    }
    expect((await service.execute(walletId, 'help-console')).ok).toBe(true)
    const cleared = await service.execute(walletId, 'clear')
    expect(cleared).toMatchObject({ ok: true, clear: true })

    const stopped = await service.execute(walletId, 'stop')
    expect(stopped).toMatchObject({ ok: false, kind: 'rpc', code: RPC_ERROR_CODE.MISC_ERROR })
  })

  it('dispatches blockchain, network, and wallet read commands', async () => {
    const { service, walletId, txid } = makeFixture()
    const chain = await service.execute(walletId, 'getblockchaininfo')
    expect(chain.ok && chain.isJson).toBe(true)
    if (chain.ok) {
      expect(chain.value).toContain('"chain": "test"')
      expect(chain.value).toContain('"blocks": 12345')
    }

    const bal = await service.execute(walletId, 'getbalance')
    expect(bal).toMatchObject({ ok: true, value: '1.50000000' })

    const bals = await service.execute(walletId, 'getbalances')
    expect(bals.ok && bals.value).toContain('"trusted": 1.50000000')
    expect(bals.ok && bals.value).toContain('"untrusted_pending": 0.25000000')
    expect(bals.ok && bals.value).toContain('"locked": 0.50000000')

    const fee = await service.execute(walletId, 'estimatesmartfee 2')
    expect(fee.ok && fee.value).toContain('"blocks": 2')

    const mnsync = await service.execute(walletId, 'mnsync status')
    expect(mnsync.ok && mnsync.value).toContain('"IsSynced": true')

    const confs = await service.execute(walletId, `gettransaction(${txid})[confirmations]`)
    expect(confs).toMatchObject({ ok: true, value: '6' })

    const labels = await service.execute(walletId, 'listlabels')
    expect(labels.ok && labels.value).toContain('Main')
  })

  it('handles authRequired and password verification on signmessage', async () => {
    const { service, walletId, address } = makeFixture()
    const needsAuth = await service.execute(walletId, `signmessage ${address} "hello"`)
    expect(needsAuth).toMatchObject({ ok: false, kind: 'authRequired', code: RPC_ERROR_CODE.WALLET_UNLOCK_NEEDED })

    const badPass = await service.execute(walletId, `signmessage ${address} "hello"`, 'wrong')
    expect(badPass).toMatchObject({ ok: false, kind: 'rpc', code: RPC_ERROR_CODE.WALLET_PASSPHRASE_INCORRECT })

    const signed = await service.execute(walletId, `signmessage ${address} "hello"`, 'secret')
    expect(signed.ok).toBe(true)
    if (signed.ok) {
      const verified = await service.execute(walletId, `verifymessage ${address} "${signed.value}" "hello"`)
      expect(verified).toMatchObject({ ok: true, value: 'true' })
    }
  })

  it('decodes raw transactions, handles PSBT stubs, and maps RPC error codes', async () => {
    const { service, walletId, address } = makeFixture()
    const tx = new SDKTransaction()
    tx.addOutput(Output.createP2PKH(100_000n, address))
    const decoded = await service.execute(walletId, `decoderawtransaction ${tx.hex()}`)
    expect(decoded.ok && decoded.isJson).toBe(true)
    if (decoded.ok) {
      expect(decoded.value).toContain(address)
      expect(decoded.value).toContain('"value": 0.00100000')
    }

    expect(await service.execute(walletId, 'decodepsbt abc')).toMatchObject({ ok: false, kind: 'rpc', code: RPC_ERROR_CODE.INVALID_PARAMETER })
    expect(await service.execute(walletId, 'combinepsbt []')).toMatchObject({ ok: false, kind: 'rpc', code: RPC_ERROR_CODE.INVALID_PARAMETER })
    expect(await service.execute(walletId, 'finalizepsbt abc')).toMatchObject({ ok: false, kind: 'rpc', code: RPC_ERROR_CODE.INVALID_PARAMETER })
    expect(await service.execute('missing', 'getbalance')).toMatchObject({ ok: false, kind: 'rpc', code: RPC_ERROR_CODE.WALLET_NOT_FOUND })
    expect(await service.execute(null, 'getaddressinfo bad-addr')).toMatchObject({ ok: false, kind: 'rpc', code: RPC_ERROR_CODE.INVALID_ADDRESS_OR_KEY })
  })

  it('dispatches protx and gobject commands', async () => {
    const { service, walletId, proTxHash, proposalHash } = makeFixture()
    const list = await service.execute(walletId, 'protx list')
    expect(list.ok && list.value).toContain(proTxHash)
    const info = await service.execute(walletId, `protx info ${proTxHash}`)
    expect(info.ok && info.value).toContain('"status": "ENABLED"')

    const count = await service.execute(walletId, 'gobject count')
    expect(count.ok && count.value).toContain('"proposals": 1')
    const gobj = await service.execute(walletId, `gobject get ${proposalHash}`)
    expect(gobj.ok && gobj.value).toContain('"YesCount": 10')
  })

  it('supports renderer console autocomplete, history, and JSON tokenization helpers', () => {
    const list = CONSOLE_COMMANDS.map((c) => ({ ...c }))
    expect(filterConsoleCommands(list, 'getbal').map((c) => c.name)).toEqual(['getbalance', 'getbalances'])
    expect(commonCommandPrefix(['getbalance', 'getbalances'])).toBe('getbalance')
    expect(stepConsoleHistory(['a', 'b'], null, 'up')).toEqual({ nextCursor: 1, value: 'b' })
    expect(stepConsoleHistory(['a', 'b'], 1, 'up')).toEqual({ nextCursor: 0, value: 'a' })
    expect(stepConsoleHistory(['a', 'b'], 0, 'down')).toEqual({ nextCursor: 1, value: 'b' })
    expect(stepConsoleHistory(['a', 'b'], 1, 'down')).toEqual({ nextCursor: null, value: '' })
    expect(formatConsoleTranscript([{ id: 1, kind: 'command', text: 'help', isJson: false }])).toBe('> help')
    const tokens = tokenizeConsoleJson('{"blocks": 123, "ok": true}')
    expect(tokens.some((t) => t.kind === 'key' && t.text === '"blocks"')).toBe(true)
    expect(tokens.some((t) => t.kind === 'number' && t.text === '123')).toBe(true)
    expect(tokens.some((t) => t.kind === 'boolean' && t.text === 'true')).toBe(true)
  })
})

import {PrivateKey} from 'dash-core-sdk'
import {KeyPairController} from 'dash-platform-sdk/src/keyPair/index.js'
import {MASTERNODE_KEY_WINDOW} from '../../constants/addresses'
import {VERIFY_MESSAGE_TEXT} from '../../constants/messageSigning'
import {AddressDAO} from '../../database/AddressDAO'
import {MasternodeKeyDAO} from '../../database/MasternodeKeyDAO'
import {WalletDAO} from '../../database/WalletDAO'
import {VerifyMessageResult} from '../../types/MessageSigning'
import {Network} from '../../types/Network'
import {SigningKey} from '../../types/SigningKey'
import {Wallet} from '../../types/Wallet'
import {derivePath256} from '../../utils/dashPayKeys'
import {decryptImportedKey} from '../../utils/importedKeyEncryption'
import {masternodeKeyDeriver} from '../../utils/masternodeKeys'
import {decodeDestination, signMessageHash, verifyMessage as verifySignedMessage} from '../../utils/messageSigning'
import {requireWallet} from '../../utils/requireWallet'
import {withUnlockedWallet} from '../../utils/walletSeed'

export class MessageSigningService {
  private walletDAO: WalletDAO
  private addressDAO: AddressDAO
  private masternodeKeyDAO: MasternodeKeyDAO
  private keyPair = new KeyPairController()

  constructor(walletDAO: WalletDAO, addressDAO: AddressDAO, masternodeKeyDAO: MasternodeKeyDAO) {
    this.walletDAO = walletDAO
    this.addressDAO = addressDAO
    this.masternodeKeyDAO = masternodeKeyDAO
  }

  async signMessage(walletId: string, address: string, message: string, password: string): Promise<string> {
    const trimmedAddress = address.trim()
    const wallet = await requireWallet(this.walletDAO, walletId)
    const dest = decodeDestination(trimmedAddress, wallet.network)
    if (dest.kind === 'invalid') {
      throw new Error(VERIFY_MESSAGE_TEXT.invalidAddress)
    }
    if (dest.kind === 'p2sh') {
      throw new Error(VERIFY_MESSAGE_TEXT.addressNoKey)
    }

    const signingKey = await this.findSigningKey(wallet, trimmedAddress)
    if (signingKey == null) {
      throw new Error('The private key for the entered address is not available in this wallet.')
    }

    return withUnlockedWallet(this.walletDAO, walletId, password, async ({seed}) => {
      if (signingKey.kind === 'imported') {
        const secret = await this.masternodeKeyDAO.getImportedKeySecret(walletId, signingKey.role, signingKey.address)
        if (secret == null) {
          throw new Error(`No stored private key for ${signingKey.address}`)
        }
        const privateKey = PrivateKey.fromWIF(decryptImportedKey(secret, seed))
        const keyBytes = Uint8Array.from(privateKey.bytes())
        try {
          return signMessageHash(keyBytes, message, privateKey.compressed)
        } finally {
          keyBytes.fill(0)
        }
      }

      const derived = derivePath256(this.keyPair.seedToHdKey(seed, wallet.network), signingKey.path)
      if (derived.privateKey == null) {
        throw new Error(`Failed to derive private key for ${trimmedAddress}`)
      }
      const keyBytes = Uint8Array.from(derived.privateKey)
      try {
        return signMessageHash(keyBytes, message, true)
      } finally {
        keyBytes.fill(0)
      }
    })
  }

  verifyMessage(address: string, message: string, signature: string, network: Network): VerifyMessageResult {
    return verifySignedMessage(address, message, signature, network)
  }

  private async findSigningKey(wallet: Wallet, address: string): Promise<SigningKey | null> {
    const [grouped, keys, imported] = await Promise.all([
      this.addressDAO.getAddressesByWalletId(wallet.walletId),
      this.walletDAO.getMasternodeKeys(wallet.walletId),
      this.masternodeKeyDAO.getImportedKeys(wallet.walletId),
    ])

    for (const row of [...grouped.receiving, ...grouped.change, ...(grouped.dashPay ?? [])]) {
      if (row.address === address) {
        return {kind: 'derived', address: row.address, path: row.derivationPath, role: 'wallet'}
      }
    }

    if (keys != null) {
      for (const role of ['owner', 'voting', 'collateral'] as const) {
        const deriver = masternodeKeyDeriver(keys, wallet.network, role)
        for (let index = 0; index < MASTERNODE_KEY_WINDOW.gapLimit; index++) {
          const derived = deriver.derive(index)
          if (derived.address === address) {
            return {kind: 'derived', address: derived.address, path: derived.derivationPath, role}
          }
        }
      }
    }

    for (const key of imported) {
      if (!key.hasPrivateKey || (key.role !== 'owner' && key.role !== 'voting')) continue
      if (key.publicKey === address) {
        return {kind: 'imported', address: key.publicKey, path: null, role: key.role}
      }
    }

    return null
  }
}

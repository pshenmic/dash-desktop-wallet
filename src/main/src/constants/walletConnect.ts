export const WC_DEFAULT_RELAY_URL = 'wss://relay.walletconnect.org'
export const WC_PROJECT_ID_ENV = 'WALLETCONNECT_PROJECT_ID'

export const WC_DASHEVO_NAMESPACE = 'dashevo'
export const WC_DASHEVO_MAINNET_CHAIN = 'dashevo:evo1'
export const WC_DASHEVO_TESTNET_CHAIN = 'dashevo:dash-testnet-51'

export const WC_BIP122_NAMESPACE = 'bip122'
export const WC_BIP122_MAINNET_CHAIN = 'bip122:00000ffd590b1485b3caadc19b22e637'
export const WC_BIP122_TESTNET_CHAIN = 'bip122:00000bafbc94add76cb75e2ec9289483'

export const WC_METHOD_GET_IDENTITIES = 'dashevo_getIdentities'
export const WC_METHOD_APP_CONNECT = 'dashevo_appConnect'
export const WC_SUPPORTED_DASHEVO_METHODS = [
  WC_METHOD_GET_IDENTITIES,
  WC_METHOD_APP_CONNECT,
] as const

export const WC_TAG_PAIRING_DELETE = 1000
export const WC_TAG_PAIRING_DELETE_RESP = 1001
export const WC_TAG_PAIRING_PING = 1002
export const WC_TAG_PAIRING_PING_RESP = 1003
export const WC_TAG_SESSION_PROPOSE = 1100
export const WC_TAG_SESSION_PROPOSE_RESP = 1101
export const WC_TAG_SESSION_SETTLE = 1102
export const WC_TAG_SESSION_SETTLE_RESP = 1103
export const WC_TAG_SESSION_REQUEST = 1108
export const WC_TAG_SESSION_REQUEST_RESP = 1109
export const WC_TAG_SESSION_DELETE = 1112
export const WC_TAG_SESSION_DELETE_RESP = 1113
export const WC_TAG_SESSION_PING = 1114
export const WC_TAG_SESSION_PING_RESP = 1115
export const WC_TAG_SESSION_PROPOSE_REJECT = 1120
export const WC_TAG_SESSION_PROPOSE_AUTO_REJECT = 1121

export const WC_TTL_PAIRING_DELETE = 86_400
export const WC_TTL_PAIRING_PING = 30
export const WC_TTL_PROPOSE = 300
export const WC_TTL_SETTLE = 300
export const WC_TTL_REQUEST = 900
export const WC_TTL_SESSION_DELETE = 86_400
export const WC_TTL_SESSION_PING = 86_400

export const WC_DEFAULT_PAIRING_EXPIRY_SECS = 30 * 86_400
export const WC_DEFAULT_SESSION_EXPIRY_SECS = 7 * 86_400
export const WC_DEFAULT_PROPOSAL_EXPIRY_SECS = 300
export const WC_APP_CONNECT_MIN_REMAINING_SECS = 30

export const WC_ERR_USER_REJECTED = 5000
export const WC_ERR_UNSUPPORTED_CHAINS = 5100
export const WC_ERR_UNSUPPORTED_METHODS = 5101
export const WC_ERR_UNSUPPORTED_EVENTS = 5102
export const WC_ERR_USER_DISCONNECTED = 6000
export const WC_ERR_EXPIRED = 8000

export const WC_MIN_RPC_ID = 1_000_000_000
export const WC_MAX_URI_BYTES = 4096
export const WC_MAX_WS_MESSAGE_BYTES = 64 * 1024
export const WC_CONNECT_TIMEOUT_MS = 15_000
export const WC_RPC_TIMEOUT_MS = 15_000
export const WC_JWT_TTL_SECS = 86_400

export const WC_MAX_PAIRINGS = 32
export const WC_MAX_SESSIONS = 32
export const WC_MAX_PROPOSALS = 16
export const WC_MAX_REQUESTS = 32
export const WC_MAX_SEEN_IDS_PER_TOPIC = 128

export const WC_MAX_METADATA_NAME = 128
export const WC_MAX_METADATA_TEXT = 512
export const WC_MAX_METADATA_ICONS = 4

export const WC_ENVELOPE_TYPE_0 = 0
export const WC_ENVELOPE_TYPE_1 = 1
export const WC_IV_LEN = 12
export const WC_PUBKEY_LEN = 32
export const WC_TAG_LEN = 16
export const WC_MULTICODEC_ED25519_PUB = new Uint8Array([0xed, 0x01])

export const WC_X25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b656e04220420', 'hex')
export const WC_X25519_SPKI_PREFIX = Buffer.from('302a300506032b656e032100', 'hex')
export const WC_ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex')
export const WC_ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')

export const WC_WALLET_METADATA = {
  name: 'Dash Desktop Wallet',
  description: 'Dash Desktop Wallet with WalletConnect v2',
  url: 'https://www.dash.org/',
  icons: ['https://www.dash.org/favicon.ico'],
} as const

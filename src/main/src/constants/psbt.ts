export const PSBT_MAGIC = Uint8Array.of(0x70, 0x73, 0x62, 0x74, 0xff)

export const MAX_PSBT_BYTES = 100 * 1024 * 1024

// Dash Core DEFAULT_MAX_RAW_TX_FEE_RATE: 0.1 DASH/kB.
export const MAX_BROADCAST_FEE_PER_KB = 10_000_000n

export const SIGHASH_ALL = 0x01
export const SIGHASH_NONE = 0x02
export const SIGHASH_SINGLE = 0x03
export const SIGHASH_ANYONECANPAY = 0x80

export const PSBT_GLOBAL_UNSIGNED_TX = 0x00
export const PSBT_GLOBAL_XPUB = 0x01
export const PSBT_GLOBAL_VERSION = 0xfb

export const PSBT_IN_NON_WITNESS_UTXO = 0x00
export const PSBT_IN_WITNESS_UTXO = 0x01
export const PSBT_IN_PARTIAL_SIG = 0x02
export const PSBT_IN_SIGHASH_TYPE = 0x03
export const PSBT_IN_REDEEM_SCRIPT = 0x04
export const PSBT_IN_WITNESS_SCRIPT = 0x05
export const PSBT_IN_BIP32_DERIVATION = 0x06
export const PSBT_IN_FINAL_SCRIPTSIG = 0x07

export const PSBT_OUT_REDEEM_SCRIPT = 0x00
export const PSBT_OUT_WITNESS_SCRIPT = 0x01
export const PSBT_OUT_BIP32_DERIVATION = 0x02

export const HARDENED_OFFSET = 0x80000000

// Core's dummy P2PKH scriptSig with a low-R signature: push 71 + push 33.
export const DUMMY_P2PKH_SCRIPTSIG_BYTES = 106

export const SCRIPT_OP_DUP = 0x76
export const SCRIPT_OP_HASH160 = 0xa9
export const SCRIPT_OP_EQUAL = 0x87
export const SCRIPT_OP_EQUALVERIFY = 0x88
export const SCRIPT_OP_CHECKSIG = 0xac
export const SCRIPT_OP_PUSHDATA1 = 0x4c
export const SCRIPT_OP_PUSHDATA2 = 0x4d
export const SCRIPT_OP_PUSHDATA4 = 0x4e
export const SCRIPT_HASH160_LEN = 20
export const P2PKH_SCRIPT_LEN = 25
export const P2SH_SCRIPT_LEN = 23

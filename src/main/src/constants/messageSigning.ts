export const MESSAGE_MAGIC = 'DarkCoin Signed Message:\n'

export const COMPACT_SIGNATURE_SIZE = 65

export const COMPACT_HEADER_BASE = 27
export const COMPACT_HEADER_COMPRESSED_FLAG = 4
export const COMPACT_HEADER_RECOVERY_MASK = 3
export const COMPACT_HEADER_FLAG_MASK = 7

export const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

export const VERIFY_MESSAGE_TEXT = {
  verified: 'Message verified.',
  invalidAddress: 'The entered address is invalid. Please check the address and try again.',
  addressNoKey: 'The entered address does not refer to a key. Please check the address and try again.',
  malformedSignature: 'The signature could not be decoded. Please check the signature and try again.',
  pubkeyNotRecovered: 'The signature did not match the message digest. Please check the signature and try again.',
  notSigned: 'Message verification failed.',
} as const

import crypto from 'node:crypto'
import fs from 'node:fs'
import zlib from 'node:zlib'
import type { ExploreSyncError } from '../types/Explore'

const EOCD_SIG = 0x06054b50
const ZIP64_EOCD_LOCATOR_SIG = 0x07064b50
const ZIP64_EOCD_SIG = 0x06064b50
const CD_HEADER_SIG = 0x02014b50
const LOCAL_HEADER_SIG = 0x04034b50
const EXTRA_ZIP64 = 0x0001
const EXTRA_WINZIP_AES = 0x9901

const MAX_EOCD_SEARCH = 65_557
const AES_AUTH_CODE_LEN = 10
const AES_PW_VERIFY_LEN = 2
const PBKDF2_ITERATIONS = 1000

const AES_STRENGTH: Record<number, { saltLen: number; keyLen: number; cipher: string }> = {
  1: { saltLen: 8, keyLen: 16, cipher: 'aes-128-ecb' },
  2: { saltLen: 12, keyLen: 24, cipher: 'aes-192-ecb' },
  3: { saltLen: 16, keyLen: 32, cipher: 'aes-256-ecb' },
}

export class WinZipAesError extends Error {
  readonly code: ExploreSyncError

  constructor(code: ExploreSyncError, message: string) {
    super(message)
    this.name = 'WinZipAesError'
    this.code = code
  }
}

export interface WinZipArchiveEntry {
  comment: string
  entryCount: number
  fileName: string
  encrypted: boolean
  uncompressedSize: number
  extract: (password: string, maxOutputBytes: number) => Buffer
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    }
    table[i] = c >>> 0
  }
  return table
})()

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function findEocdOffset(buf: Buffer): number {
  const minOffset = Math.max(0, buf.length - MAX_EOCD_SEARCH)
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      const commentLen = buf.readUInt16LE(i + 20)
      if (i + 22 + commentLen === buf.length) {
        return i
      }
    }
  }
  throw new WinZipAesError('corrupt', 'Missing ZIP end-of-central-directory record.')
}

function parseExtraFields(buf: Buffer, offset: number, length: number): Map<number, Buffer> {
  const map = new Map<number, Buffer>()
  const end = offset + length
  if (end > buf.length) {
    throw new WinZipAesError('corrupt', 'Truncated ZIP extra field.')
  }
  let pos = offset
  while (pos + 4 <= end) {
    const id = buf.readUInt16LE(pos)
    const size = buf.readUInt16LE(pos + 2)
    pos += 4
    if (pos + size > end) {
      throw new WinZipAesError('corrupt', 'Malformed ZIP extra field length.')
    }
    map.set(id, buf.subarray(pos, pos + size))
    pos += size
  }
  return map
}

function decryptWinZipCtr(
  ciphertext: Uint8Array,
  encKey: Buffer,
  cipherName: string,
): Buffer {
  const out = Buffer.allocUnsafe(ciphertext.length)
  const counter = Buffer.alloc(16, 0)
  const blockCount = Math.ceil(ciphertext.length / 16)
  const ecb = crypto.createCipheriv(cipherName, encKey, null)
  ecb.setAutoPadding(false)

  for (let block = 1; block <= blockCount; block++) {
    let val = block
    for (let i = 0; i < 8; i++) {
      counter[i] = val & 0xff
      val = Math.floor(val / 256)
    }
    const keystream = ecb.update(counter)
    const start = (block - 1) * 16
    const end = Math.min(start + 16, ciphertext.length)
    for (let j = start; j < end; j++) {
      out[j] = ciphertext[j] ^ keystream[j - start]
    }
  }
  ecb.final()
  return out
}

export function computeFileMd5(filePath: string): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('md5')
    const stream = fs.createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', () => resolve(new Uint8Array(hash.digest())))
    stream.on('error', reject)
  })
}

export function parseWinZipArchive(buf: Buffer): WinZipArchiveEntry {
  if (buf.length < 22) {
    throw new WinZipAesError('corrupt', 'Archive is too small to be a ZIP file.')
  }

  const eocdOffset = findEocdOffset(buf)
  const commentLen = buf.readUInt16LE(eocdOffset + 20)
  const comment = buf.subarray(eocdOffset + 22, eocdOffset + 22 + commentLen).toString('utf8')

  let entryCount = buf.readUInt16LE(eocdOffset + 10)
  let cdOffset = buf.readUInt32LE(eocdOffset + 16)

  if (entryCount === 0xffff || cdOffset === 0xffffffff) {
    const locatorOffset = eocdOffset - 20
    if (locatorOffset < 0 || buf.readUInt32LE(locatorOffset) !== ZIP64_EOCD_LOCATOR_SIG) {
      throw new WinZipAesError('corrupt', 'Missing ZIP64 EOCD locator.')
    }
    const zip64EocdOffset = Number(buf.readBigUInt64LE(locatorOffset + 8))
    if (zip64EocdOffset + 56 > buf.length || buf.readUInt32LE(zip64EocdOffset) !== ZIP64_EOCD_SIG) {
      throw new WinZipAesError('corrupt', 'Invalid ZIP64 EOCD record.')
    }
    entryCount = Number(buf.readBigUInt64LE(zip64EocdOffset + 32))
    cdOffset = Number(buf.readBigUInt64LE(zip64EocdOffset + 48))
  }

  if (entryCount !== 1) {
    throw new WinZipAesError('corrupt', `Expected 1 archive entry, found ${entryCount}.`)
  }

  if (cdOffset + 46 > buf.length || buf.readUInt32LE(cdOffset) !== CD_HEADER_SIG) {
    throw new WinZipAesError('corrupt', 'Invalid ZIP central directory header.')
  }

  const flags = buf.readUInt16LE(cdOffset + 8)
  const method = buf.readUInt16LE(cdOffset + 10)
  const expectedCrc = buf.readUInt32LE(cdOffset + 16)
  let compressedSize = buf.readUInt32LE(cdOffset + 20)
  let uncompressedSize = buf.readUInt32LE(cdOffset + 24)
  const nameLen = buf.readUInt16LE(cdOffset + 28)
  const cdExtraLen = buf.readUInt16LE(cdOffset + 30)
  const fileCommentLen = buf.readUInt16LE(cdOffset + 32)
  let localHeaderOffset = buf.readUInt32LE(cdOffset + 42)

  if (cdOffset + 46 + nameLen + cdExtraLen + fileCommentLen > buf.length) {
    throw new WinZipAesError('corrupt', 'Truncated ZIP central directory entry.')
  }

  const fileName = buf.subarray(cdOffset + 46, cdOffset + 46 + nameLen).toString('utf8')
  const cdExtras = parseExtraFields(buf, cdOffset + 46 + nameLen, cdExtraLen)

  const zip64Extra = cdExtras.get(EXTRA_ZIP64)
  if (zip64Extra) {
    let pos = 0
    if (uncompressedSize === 0xffffffff && pos + 8 <= zip64Extra.length) {
      uncompressedSize = Number(zip64Extra.readBigUInt64LE(pos))
      pos += 8
    }
    if (compressedSize === 0xffffffff && pos + 8 <= zip64Extra.length) {
      compressedSize = Number(zip64Extra.readBigUInt64LE(pos))
      pos += 8
    }
    if (localHeaderOffset === 0xffffffff && pos + 8 <= zip64Extra.length) {
      localHeaderOffset = Number(zip64Extra.readBigUInt64LE(pos))
    }
  }

  if (localHeaderOffset + 30 > buf.length || buf.readUInt32LE(localHeaderOffset) !== LOCAL_HEADER_SIG) {
    throw new WinZipAesError('corrupt', 'Invalid ZIP local file header.')
  }

  const localNameLen = buf.readUInt16LE(localHeaderOffset + 26)
  const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28)
  const dataOffset = localHeaderOffset + 30 + localNameLen + localExtraLen
  const dataEnd = dataOffset + compressedSize

  if (dataEnd > buf.length) {
    throw new WinZipAesError('corrupt', 'Truncated ZIP entry payload.')
  }

  const localExtras = parseExtraFields(buf, localHeaderOffset + 30 + localNameLen, localExtraLen)
  const aesExtra = localExtras.get(EXTRA_WINZIP_AES) ?? cdExtras.get(EXTRA_WINZIP_AES)
  const encrypted = (flags & 0x01) !== 0 && method === 99 && aesExtra != null

  return {
    comment,
    entryCount,
    fileName,
    encrypted,
    uncompressedSize,
    extract: (password: string, maxOutputBytes: number): Buffer => {
      if (!encrypted || !aesExtra) {
        throw new WinZipAesError('checksum', 'Archive entry is not WinZip AES encrypted.')
      }
      if (uncompressedSize > maxOutputBytes) {
        throw new WinZipAesError('tooLarge', 'Uncompressed database exceeds the maximum allowed size.')
      }
      if (aesExtra.length < 7) {
        throw new WinZipAesError('corrupt', 'Invalid WinZip AES extra field.')
      }
      const aesVersion = aesExtra.readUInt16LE(0)
      const vendor = aesExtra.subarray(2, 4).toString('ascii')
      const strengthByte = aesExtra.readUInt8(4)
      const actualMethod = aesExtra.readUInt16LE(5)
      const strength = AES_STRENGTH[strengthByte]

      if (vendor !== 'AE' || (aesVersion !== 1 && aesVersion !== 2) || !strength) {
        throw new WinZipAesError('corrupt', 'Unsupported WinZip AES header.')
      }
      if (actualMethod !== 0 && actualMethod !== 8) {
        throw new WinZipAesError('corrupt', `Unsupported compression method ${actualMethod}.`)
      }

      const payload = buf.subarray(dataOffset, dataEnd)
      const overhead = strength.saltLen + AES_PW_VERIFY_LEN + AES_AUTH_CODE_LEN
      if (payload.length < overhead) {
        throw new WinZipAesError('corrupt', 'WinZip AES payload is truncated.')
      }

      const salt = payload.subarray(0, strength.saltLen)
      const storedPwVerify = payload.subarray(strength.saltLen, strength.saltLen + AES_PW_VERIFY_LEN)
      const ciphertext = payload.subarray(strength.saltLen + AES_PW_VERIFY_LEN, payload.length - AES_AUTH_CODE_LEN)
      const storedAuth = payload.subarray(payload.length - AES_AUTH_CODE_LEN)

      const derived = crypto.pbkdf2Sync(
        Buffer.from(password, 'utf8'),
        salt,
        PBKDF2_ITERATIONS,
        strength.keyLen * 2 + AES_PW_VERIFY_LEN,
        'sha1',
      )
      const encKey = derived.subarray(0, strength.keyLen)
      const macKey = derived.subarray(strength.keyLen, strength.keyLen * 2)
      const pwVerify = derived.subarray(strength.keyLen * 2)

      if (!crypto.timingSafeEqual(pwVerify, storedPwVerify)) {
        throw new WinZipAesError('checksum', 'Invalid archive password.')
      }

      const computedAuth = crypto.createHmac('sha1', macKey).update(ciphertext).digest().subarray(0, AES_AUTH_CODE_LEN)
      if (!crypto.timingSafeEqual(computedAuth, storedAuth)) {
        throw new WinZipAesError('corrupt', 'Archive authentication tag mismatch.')
      }

      const compressed = decryptWinZipCtr(ciphertext, encKey, strength.cipher)
      let output: Buffer
      try {
        output = actualMethod === 8
          ? zlib.inflateRawSync(compressed, { maxOutputLength: maxOutputBytes })
          : compressed
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        if (message.includes('maxOutputLength') || message.includes('buffer length')) {
          throw new WinZipAesError('tooLarge', 'Uncompressed database exceeds the maximum allowed size.')
        }
        throw new WinZipAesError('corrupt', 'Failed to inflate archive database.')
      }

      if (output.length > maxOutputBytes) {
        throw new WinZipAesError('tooLarge', 'Uncompressed database exceeds the maximum allowed size.')
      }
      if (output.length !== uncompressedSize) {
        throw new WinZipAesError('corrupt', 'Uncompressed database length mismatch.')
      }
      if (aesVersion === 1 && crc32(output) !== expectedCrc) {
        throw new WinZipAesError('corrupt', 'Uncompressed database CRC-32 mismatch.')
      }
      return output
    },
  }
}

export function extractExploreDatabase(
  archivePath: string,
  password: string,
  expectedTimestamp: number,
  expectedEntryName: string,
  maxDbBytes: number,
): Buffer {
  const archiveBytes = fs.readFileSync(archivePath)
  const entry = parseWinZipArchive(archiveBytes)
  const hashIndex = entry.comment.trim().indexOf('#')
  if (hashIndex < 0) {
    throw new WinZipAesError('checksum', 'Archive comment is missing timestamp#checksum.')
  }
  const stampText = entry.comment.trim().slice(0, hashIndex)
  const commentChecksum = entry.comment.trim().slice(hashIndex + 1)
  const stamp = /^\d+$/.test(stampText) ? Number(stampText) : NaN
  if (stamp !== expectedTimestamp || commentChecksum !== password) {
    throw new WinZipAesError('checksum', 'Archive comment does not match published metadata.')
  }
  if (entry.fileName !== expectedEntryName) {
    throw new WinZipAesError('corrupt', `Unexpected archive entry ${entry.fileName}.`)
  }
  return entry.extract(password, maxDbBytes)
}

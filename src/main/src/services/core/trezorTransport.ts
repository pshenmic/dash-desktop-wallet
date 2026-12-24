import dgram from 'node:dgram'
import {
  TREZOR_EMULATOR_HOST,
  TREZOR_EMULATOR_PORT,
  TREZOR_EMULATOR_PROBE_MS,
  TREZOR_MSG,
  TREZOR_PACKET_SIZE,
  TREZOR_USB_NOTICE,
} from '../../constants/trezor'
import type { TrezorDeviceInfo, TrezorLink, TrezorTransport } from '../../types/Trezor'
import {
  TrezorError,
  checkTrezorFeatures,
  dechunkPackets,
  decodeFeatures,
  encodeInitialize,
  frameMessage,
  trezorModelLabel,
} from '../../utils/trezorProto'

class UdpEmulatorLink implements TrezorLink {
  private readonly queue: Uint8Array[] = []
  private readonly waiters: Array<{
    resolve: (packet: Uint8Array) => void
    reject: (err: Error) => void
    timer: ReturnType<typeof setTimeout>
  }> = []
  private closed = false

  constructor(
    private readonly socket: dgram.Socket,
    private readonly host: string,
    private readonly port: number,
  ) {
    socket.on('message', (msg) => {
      const packet = new Uint8Array(msg.buffer, msg.byteOffset, msg.byteLength).slice()
      const waiter = this.waiters.shift()
      if (waiter) {
        clearTimeout(waiter.timer)
        waiter.resolve(packet)
      } else {
        this.queue.push(packet)
      }
    })
    socket.on('error', (err) => {
      this.failWaiters(new TrezorError('transport', err.message))
    })
    socket.on('close', () => {
      this.closed = true
      this.failWaiters(new TrezorError('transport', 'Trezor emulator disconnected.'))
    })
  }

  private failWaiters(error: Error): void {
    while (this.waiters.length > 0) {
      const waiter = this.waiters.shift()!
      clearTimeout(waiter.timer)
      waiter.reject(error)
    }
  }

  send(packet: Uint8Array, _timeoutMs: number): Promise<void> {
    if (this.closed) {
      return Promise.reject(new TrezorError('transport'))
    }
    if (packet.length !== TREZOR_PACKET_SIZE) {
      return Promise.reject(new TrezorError('protocol', 'Trezor packet must be exactly 64 bytes.'))
    }
    return new Promise((resolve, reject) => {
      this.socket.send(Buffer.from(packet), this.port, this.host, (err) => {
        if (err) reject(new TrezorError('transport', err.message))
        else resolve()
      })
    })
  }

  receive(timeoutMs: number): Promise<Uint8Array> {
    const queued = this.queue.shift()
    if (queued) return Promise.resolve(queued)
    if (this.closed) return Promise.reject(new TrezorError('transport'))
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex(w => w.timer === timer)
        if (idx >= 0) this.waiters.splice(idx, 1)
        reject(new TrezorError('transport', 'Timed out waiting for Trezor emulator response.'))
      }, timeoutMs)
      this.waiters.push({ resolve, reject, timer })
    })
  }

  async close(): Promise<void> {
    if (this.closed) return
    this.closed = true
    this.failWaiters(new TrezorError('cancelled'))
    await new Promise<void>(resolve => {
      try {
        this.socket.close(() => resolve())
      } catch {
        resolve()
      }
    })
  }
}

export class UdpEmulatorTransport implements TrezorTransport {
  readonly kind = 'emulator' as const
  // Native HID driver (node-hid / nusb) is not bundled so Windows builds remain zero-native-dep.
  readonly usbDriverAvailable = false
  readonly notice = TREZOR_USB_NOTICE

  constructor(
    private readonly host = TREZOR_EMULATOR_HOST,
    private readonly port = TREZOR_EMULATOR_PORT,
  ) {}

  async open(_deviceId?: string): Promise<TrezorLink> {
    const socket = dgram.createSocket('udp4')
    await new Promise<void>((resolve, reject) => {
      socket.once('error', reject)
      socket.bind(0, '127.0.0.1', () => {
        socket.removeListener('error', reject)
        resolve()
      })
    })
    return new UdpEmulatorLink(socket, this.host, this.port)
  }

  async listDevices(): Promise<TrezorDeviceInfo[]> {
    let link: TrezorLink | null = null
    try {
      link = await this.open()
      const packets = frameMessage(TREZOR_MSG.INITIALIZE, encodeInitialize(null))
      for (const packet of packets) {
        await link.send(packet, TREZOR_EMULATOR_PROBE_MS)
      }
      const received: Uint8Array[] = []
      const first = await link.receive(TREZOR_EMULATOR_PROBE_MS)
      received.push(first)
      const view = new DataView(first.buffer, first.byteOffset, first.byteLength)
      if (first.length < 9 || first[0] !== 0x3f || first[1] !== 0x23 || first[2] !== 0x23) {
        return []
      }
      const expectedLen = view.getUint32(5, false)
      let collected = Math.max(0, first.length - 9)
      while (collected < expectedLen) {
        const next = await link.receive(TREZOR_EMULATOR_PROBE_MS)
        received.push(next)
        collected += Math.max(0, next.length - 1)
      }
      const { kind, payload } = dechunkPackets(received)
      if (kind !== TREZOR_MSG.FEATURES) return []
      const features = decodeFeatures(payload)
      const model = checkTrezorFeatures(features, false, true)
      return [
        {
          id: `emulator:${this.host}:${this.port}`,
          model,
          modelLabel: trezorModelLabel(model),
          transport: 'emulator',
          firmwareVersion: `${features.majorVersion}.${features.minorVersion}.${features.patchVersion}`,
          initialized: features.initialized,
          locked: !features.unlocked,
          fingerprint: null,
        },
      ]
    } catch {
      return []
    } finally {
      await link?.close()
    }
  }
}

export const BIP70_MAX_MESSAGE_BYTES = 50_000
export const BIP70_REQUEST_MEDIA_TYPE = 'application/dash-paymentrequest'
export const BIP70_PAYMENT_MEDIA_TYPE = 'application/dash-payment'
export const BIP70_ACK_MEDIA_TYPE = 'application/dash-paymentack'
export const BIP70_MAX_OUTPUTS = 64
export const BIP70_MAX_CLOCK_AHEAD_SECS = 24 * 60 * 60
export const BIP70_MAX_EXPIRY_AHEAD_SECS = 366 * 24 * 60 * 60
export const BIP70_MAX_MEMO_CHARS = 1_000
export const BIP70_MAX_CERTIFICATES = 10
export const BIP70_MAX_NAME_CHARS = 128
export const BIP70_MAX_REDIRECTS = 3
export const BIP70_FETCH_TIMEOUT_MS = 30_000
export const BIP70_MAX_MONEY_DUFFS = 21_000_000n * 100_000_000n
export const BIP70_MAX_OPEN_REQUESTS = 16
export const BIP70_DUST_RELAY_FEE_PER_KB = 3_000n

export const BIP21_REQUIRED_KEYS = new Set(['label', 'IS', 'message', 'amount'])
export const BIP21_MAX_URI_LENGTH = 255

export const QR_MAX_IMAGE_BYTES = 20 * 1024 * 1024
export const QR_ALLOWED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'bmp']
export const QR_MAX_IMAGE_PIXELS = 40_000_000
export const QR_SCREEN_MAX_WIDTH = 1920
export const QR_SCREEN_MAX_HEIGHT = 1080

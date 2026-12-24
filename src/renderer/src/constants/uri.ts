import type { Bip70FailureReason, PaymentUriRejectionReason } from '@renderer/api/types'
import type { QrScanTab } from '@renderer/types/Uri'

export const QR_SCAN_TABS: ReadonlyArray<{ id: QrScanTab; label: string }> = [
  { id: 'image', label: 'Upload / Paste' },
  { id: 'screen', label: 'Capture Screen' },
  { id: 'camera', label: 'Camera' },
]

export const URI_REJECTION_MESSAGES: Record<PaymentUriRejectionReason, string> = {
  doubleSlash: "'dash://' is not a valid payment URI. Use 'dash:' instead.",
  notDashUri: 'Enter a valid dash: or pay: payment URI.',
  unparsable: 'This URI could not be parsed. Check its parameters and try again.',
  invalidAddress: 'The address in this URI is not valid for the active network.',
  invalidAmount: 'The amount in this URI is invalid or exceeds the maximum supply.',
}

export const BIP70_FAILURE_MESSAGES: Record<Bip70FailureReason, string> = {
  invalidLink: 'This link is not a valid BIP-70 payment request.',
  insecureUrl: 'Only HTTPS payment request URLs are allowed.',
  fetchFailed: 'Could not fetch the payment request from the merchant server.',
  tooLarge: 'The payment request exceeds the 50 KB safety limit.',
  malformed: 'The merchant returned a malformed payment request.',
  unsupportedSignature: 'The payment request uses an unsupported signature type.',
  badSignature: 'The merchant signature on this payment request is invalid.',
  untrustedCertificate: 'The merchant certificate could not be verified against trusted roots.',
  expired: 'This payment request has expired.',
  wrongNetwork: 'This payment request is for a different Dash network.',
  unsupportedOutput: 'This payment request contains an unsupported or duplicate output.',
  invalidAmount: 'This payment request contains a zero, dust, or invalid amount.',
}

export const QR_MODAL_COPY = {
  title: 'Scan QR Code',
  subtitle: 'Scan a Dash address or payment URI from an image, screen capture, or camera.',
  uploadHint: 'Drop an image here, paste with Ctrl+V, or choose a PNG, JPEG, or BMP file.',
  chooseImage: 'Choose Image',
  captureScreen: 'Capture Screen',
  recaptureScreen: 'Retake Screenshot',
  scanRegion: 'Scan Selected Region',
  scanFullScreen: 'Scan Full Screen',
  screenHint: 'Click and drag on the screenshot to select the QR code region.',
  cameraStarting: 'Starting camera…',
  cameraHint: 'Hold a Dash QR code in front of your camera.',
  noCameraTitle: 'No camera available',
  noCameraBody: 'No video camera was detected on this device. You can still upload an image or capture your screen.',
  cameraDeniedTitle: 'Camera access denied',
  cameraDeniedBody: 'Allow camera access in your system settings to scan QR codes directly.',
  retryCamera: 'Try Again',
} as const

export const OPEN_URI_MODAL_COPY = {
  title: 'Open Payment URI',
  description: 'Paste a dash: or pay: payment URI, or scan a QR code to open it in Send.',
  placeholder: 'dash:X... or dash:?r=https://...',
  scanQr: 'Scan QR',
  open: 'Open URI',
  cancel: 'Cancel',
} as const

export const URI_BANNER_COPY = {
  title: 'Payment URI Details',
  dismiss: 'Dismiss',
  labelField: 'Label',
  messageField: 'Message',
  memoField: 'Shielded Memo',
  userField: 'Username',
} as const

export const DUPLICATE_RECIPIENTS_COPY = {
  title: 'Duplicate recipients detected',
  description: 'The same address appears more than once in this transaction. Confirm that you intend to send multiple separate outputs to these addresses.',
  confirm: 'Send Anyway',
  cancel: 'Review Recipients',
} as const

export const DEEP_LINK_URI_STATE_KEY = 'paymentUri'
export const QR_CAMERA_SCAN_INTERVAL_MS = 200
export const QR_ACCEPTED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/bmp', 'image/webp'])
export const URI_ROUTE_STORAGE_PREFIX = 'dash-uri-pending'
export const TAB_CLASS_ACTIVE = "relative pb-2.5 text-sm font-medium transition-colors cursor-pointer text-dash-primary-dark-blue dark:text-white after:content-[''] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-dash-brand dark:after:bg-dash-mint"
export const TAB_CLASS_IDLE = 'relative pb-2.5 text-sm font-medium transition-colors cursor-pointer text-dash-primary-dark-blue/45 dark:text-white/45 hover:text-dash-primary-dark-blue/75 dark:hover:text-white/75'

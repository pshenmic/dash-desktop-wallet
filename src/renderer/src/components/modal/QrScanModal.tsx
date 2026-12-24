import { useCallback, useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { Button, Text } from '@renderer/components/dash-ui-kit-extended'
import { ErrorIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import Spinner from '@renderer/components/ui/Spinner'
import { API } from '@renderer/api'
import type { ScreenCaptureResult } from '@renderer/api/types'
import {
  QR_ACCEPTED_IMAGE_TYPES,
  QR_CAMERA_SCAN_INTERVAL_MS,
  QR_MODAL_COPY,
  QR_SCAN_TABS,
  TAB_CLASS_ACTIVE,
  TAB_CLASS_IDLE,
} from '@renderer/constants/uri'
import { SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { QrScanModalProps, QrScanTab, ScreenSelectionRect } from '@renderer/types/Uri'
import { getErrorMessage } from '@renderer/utils/error'

export default function QrScanModal({
  open,
  onClose,
  onResult,
  initialTab = 'image',
}: QrScanModalProps): React.JSX.Element {
  const [tab, setTab] = useState<QrScanTab>(initialTab)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [capture, setCapture] = useState<ScreenCaptureResult | null>(null)
  const [selection, setSelection] = useState<ScreenSelectionRect | null>(null)
  const dragStartRef = useRef<{ x: number; y: number } | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)

  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'live' | 'noCamera' | 'denied'>('idle')
  const [cameraAttempt, setCameraAttempt] = useState(0)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const stopCamera = useCallback((): void => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop()
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }, [])

  useEffect(() => {
    if (open) {
      setTab(initialTab)
      setError(null)
      setCapture(null)
      setSelection(null)
    } else {
      stopCamera()
      setCameraState('idle')
    }
  }, [open, initialTab, stopCamera])

  const emitResult = useCallback((text: string): void => {
    stopCamera()
    onResult(text)
    onClose()
  }, [stopCamera, onResult, onClose])

  const decodeBytes = useCallback(async (bytes: Uint8Array): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const result = await API.scanQrFromImage(bytes)
      const first = result.texts[0]
      if (!first) {
        setError('No QR code found in the image.')
        return
      }
      emitResult(first)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }, [emitResult])

  const handleChooseFile = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const result = await API.scanQrFromFile()
      if (!result) return
      const first = result.texts[0]
      if (!first) {
        setError('No QR code found in the selected image.')
        return
      }
      emitResult(first)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleImageFile = useCallback(async (file: File): Promise<void> => {
    if (!QR_ACCEPTED_IMAGE_TYPES.has(file.type) && !/\.(png|jpe?g|bmp|webp)$/i.test(file.name)) {
      setError('Unsupported file format. Please use a PNG, JPEG, or BMP image.')
      return
    }
    const buffer = await file.arrayBuffer()
    await decodeBytes(new Uint8Array(buffer))
  }, [decodeBytes])

  useEffect(() => {
    if (!open || tab !== 'image') return
    const handlePaste = (event: ClipboardEvent): void => {
      const items = event.clipboardData?.items
      if (!items) return
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) {
            event.preventDefault()
            void handleImageFile(file)
            return
          }
        }
      }
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [open, tab, handleImageFile])

  const handleCaptureScreen = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    setSelection(null)
    try {
      const result = await API.captureScreenForQr()
      if (!result) {
        setError('Screen capture is unavailable on this device.')
        return
      }
      setCapture(result)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const getRelativePoint = (event: React.MouseEvent<HTMLDivElement>): { x: number; y: number } | null => {
    const img = imgRef.current
    if (!img) return null
    const rect = img.getBoundingClientRect()
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left))
    const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top))
    return { x, y }
  }

  const handleMouseDown = (event: React.MouseEvent<HTMLDivElement>): void => {
    const point = getRelativePoint(event)
    if (!point) return
    dragStartRef.current = point
    setSelection({ x: point.x, y: point.y, width: 0, height: 0 })
  }

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>): void => {
    const start = dragStartRef.current
    if (!start) return
    const point = getRelativePoint(event)
    if (!point) return
    setSelection({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    })
  }

  const handleMouseUp = (): void => {
    dragStartRef.current = null
  }

  const scanCaptured = async (useSelection: boolean): Promise<void> => {
    const img = imgRef.current
    if (!capture || !img) return
    setBusy(true)
    setError(null)
    try {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas is unavailable')

      if (useSelection && selection && selection.width > 12 && selection.height > 12) {
        const displayRect = img.getBoundingClientRect()
        const scaleX = img.naturalWidth / displayRect.width
        const scaleY = img.naturalHeight / displayRect.height
        const sx = Math.floor(selection.x * scaleX)
        const sy = Math.floor(selection.y * scaleY)
        const sw = Math.max(1, Math.floor(selection.width * scaleX))
        const sh = Math.max(1, Math.floor(selection.height * scaleY))
        canvas.width = sw
        canvas.height = sh
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh)
      } else {
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        ctx.drawImage(img, 0, 0)
      }

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('Could not encode captured image')
      await decodeBytes(new Uint8Array(await blob.arrayBuffer()))
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!open || tab !== 'camera') {
      stopCamera()
      return
    }
    let cancelled = false
    let scanTimer: number | null = null
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })

    const start = async (): Promise<void> => {
      setError(null)
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState('noCamera')
        return
      }
      setCameraState('starting')
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        })
        if (cancelled) {
          for (const track of stream.getTracks()) track.stop()
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play().catch(() => {})
        }
        setCameraState('live')

        scanTimer = window.setInterval(() => {
          const el = videoRef.current
          if (!el || !ctx || el.readyState < 2 || el.videoWidth === 0 || el.videoHeight === 0) return
          canvas.width = el.videoWidth
          canvas.height = el.videoHeight
          ctx.drawImage(el, 0, 0, el.videoWidth, el.videoHeight)
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          })
          if (decoded?.data) {
            emitResult(decoded.data)
          }
        }, QR_CAMERA_SCAN_INTERVAL_MS)
      } catch (err) {
        if (cancelled) return
        const name = err instanceof DOMException ? err.name : ''
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraState('denied')
        } else {
          setCameraState('noCamera')
        }
      }
    }

    void start()
    return () => {
      cancelled = true
      if (scanTimer !== null) window.clearInterval(scanTimer)
      stopCamera()
    }
  }, [open, tab, cameraAttempt, stopCamera, emitResult])

  const hasValidSelection = selection !== null && selection.width > 12 && selection.height > 12

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={QR_MODAL_COPY.title}
      description={QR_MODAL_COPY.subtitle}
      size={ModalSize.Md}
    >
      <div className="mt-4 flex flex-col gap-4">
        <div role="tablist" aria-label="QR code scan source" className="flex items-center gap-6 border-b border-dash-primary-dark-blue/10 dark:border-white/10">
          {QR_SCAN_TABS.map((item) => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(item.id)
                  setError(null)
                }}
                className={active ? TAB_CLASS_ACTIVE : TAB_CLASS_IDLE}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        {error && (
          <Alert
            tone={AlertTone.Warning}
            icon={<ErrorIcon size={16} color="currentColor" />}
            title={error}
          />
        )}

        {tab === 'image' && (
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              const file = e.dataTransfer.files?.[0]
              if (file) void handleImageFile(file)
            }}
            className={`flex min-h-48 flex-col items-center justify-center gap-4 rounded-2xl border border-dashed p-6 text-center transition-colors ${
              dragOver
                ? 'border-dash-brand bg-dash-brand/8 dark:border-dash-mint dark:bg-dash-mint/8'
                : 'border-dash-primary-dark-blue/20 dark:border-white/20 dash-block'
            }`}
          >
            <Text size={12} weight="medium" color="brand" opacity={60} className="max-w-sm leading-[145%]">
              {QR_MODAL_COPY.uploadHint}
            </Text>
            <Button
              type="button"
              colorScheme="primary"
              size="sm"
              disabled={busy}
              onClick={() => { void handleChooseFile() }}
              className="gap-2 rounded-xl"
            >
              {busy && <Spinner size={14} className="text-current" />}
              {QR_MODAL_COPY.chooseImage}
            </Button>
          </div>
        )}

        {tab === 'screen' && (
          <div className="flex flex-col gap-3">
            {!capture ? (
              <div className={`${SURFACE_SECTION} flex min-h-48 flex-col items-center justify-center gap-4 text-center`}>
                <Text size={12} weight="medium" color="brand" opacity={60} className="max-w-sm leading-[145%]">
                  {QR_MODAL_COPY.screenHint}
                </Text>
                <Button
                  type="button"
                  colorScheme="primary"
                  size="sm"
                  disabled={busy}
                  onClick={() => { void handleCaptureScreen() }}
                  className="gap-2 rounded-xl"
                >
                  {busy && <Spinner size={14} className="text-current" />}
                  {QR_MODAL_COPY.captureScreen}
                </Button>
              </div>
            ) : (
              <>
                <Text size={12} weight="medium" color="brand" opacity={50}>
                  {QR_MODAL_COPY.screenHint}
                </Text>
                <div
                  className="relative select-none overflow-hidden rounded-2xl border border-dash-primary-dark-blue/15 dark:border-white/15 bg-black/5 cursor-crosshair"
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                >
                  <img
                    ref={imgRef}
                    src={capture.dataUrl}
                    alt="Screen capture for QR scanning"
                    draggable={false}
                    className="block max-h-72 w-full object-contain"
                  />
                  {selection && selection.width > 2 && selection.height > 2 && (
                    <div
                      className="pointer-events-none absolute border-2 border-dash-brand dark:border-dash-mint bg-dash-brand/15 dark:bg-dash-mint/15"
                      style={{
                        left: selection.x,
                        top: selection.y,
                        width: selection.width,
                        height: selection.height,
                      }}
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    colorScheme="primary-light"
                    size="sm"
                    disabled={busy}
                    onClick={() => { void handleCaptureScreen() }}
                    className="rounded-xl"
                  >
                    {QR_MODAL_COPY.recaptureScreen}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    colorScheme="primary-light"
                    size="sm"
                    disabled={busy}
                    onClick={() => { void scanCaptured(false) }}
                    className="rounded-xl"
                  >
                    {QR_MODAL_COPY.scanFullScreen}
                  </Button>
                  <Button
                    type="button"
                    colorScheme="primary"
                    size="sm"
                    disabled={busy || !hasValidSelection}
                    onClick={() => { void scanCaptured(true) }}
                    className="ml-auto gap-2 rounded-xl"
                  >
                    {busy && <Spinner size={14} className="text-current" />}
                    {QR_MODAL_COPY.scanRegion}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'camera' && (
          <div className={`${SURFACE_ROW} flex min-h-56 flex-col items-center justify-center gap-3 p-4`}>
            <video
              ref={videoRef}
              muted
              playsInline
              className={`max-h-64 w-full rounded-xl bg-black object-cover ${cameraState === 'live' ? '' : 'hidden'}`}
            />
            {cameraState === 'live' && (
              <Text size={12} weight="medium" color="brand" opacity={60}>
                {QR_MODAL_COPY.cameraHint}
              </Text>
            )}
            {cameraState === 'starting' && (
              <div className="flex items-center gap-2 py-8">
                <Spinner size={16} className="dash-text-primary" />
                <Text size={12} weight="medium" color="brand" opacity={60}>
                  {QR_MODAL_COPY.cameraStarting}
                </Text>
              </div>
            )}
            {(cameraState === 'noCamera' || cameraState === 'denied') && (
              <div className="flex flex-col items-center gap-2 py-6 text-center">
                <Text size={14} weight="extrabold" color="brand">
                  {cameraState === 'denied' ? QR_MODAL_COPY.cameraDeniedTitle : QR_MODAL_COPY.noCameraTitle}
                </Text>
                <Text size={12} weight="medium" color="brand" opacity={50} className="max-w-xs leading-[145%]">
                  {cameraState === 'denied' ? QR_MODAL_COPY.cameraDeniedBody : QR_MODAL_COPY.noCameraBody}
                </Text>
                <Button
                  type="button"
                  variant="outline"
                  colorScheme="primary-light"
                  size="sm"
                  onClick={() => setCameraAttempt((n) => n + 1)}
                  className="mt-2 rounded-xl"
                >
                  {QR_MODAL_COPY.retryCamera}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}

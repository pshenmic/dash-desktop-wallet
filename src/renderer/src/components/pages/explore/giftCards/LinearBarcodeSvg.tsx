import { useMemo } from 'react'
import QRCode from 'react-qr-code'
import type { GiftCardBarcodeFormat } from '@renderer/api/types'
import { encodeLinearBarcode, isLinearBarcodeFormat } from '@renderer/utils/linearBarcode'

interface LinearBarcodeSvgProps {
  format: GiftCardBarcodeFormat
  content: string
  height?: number
}

export default function LinearBarcodeSvg({
  format,
  content,
  height = 88,
}: LinearBarcodeSvgProps): React.JSX.Element {
  const encoded = useMemo(() => {
    if (isLinearBarcodeFormat(format)) {
      return encodeLinearBarcode(format, content)
    }
    if (format !== 'qr') {
      return encodeLinearBarcode('code128', content)
    }
    return null
  }, [format, content])

  if (format === 'qr' || !encoded) {
    return (
      <div className={'inline-flex flex-col items-center gap-2 rounded-2xl bg-white p-4 shadow-sm'}>
        <QRCode value={content} size={168} level={'M'} bgColor={'#FFFFFF'} fgColor={'#000000'} />
        <span className={'font-mono text-xs tracking-wider text-black break-all text-center max-w-[220px]'}>
          {content}
        </span>
      </div>
    )
  }

  return (
    <div className={'flex w-full flex-col items-center gap-2 rounded-2xl bg-white px-5 py-4 shadow-sm'}>
      <svg
        role={'img'}
        aria-label={`${format.toUpperCase()} barcode`}
        viewBox={`0 0 ${encoded.totalWidth} ${height}`}
        preserveAspectRatio={'xMidYMid meet'}
        shapeRendering={'crispEdges'}
        className={'h-[88px] w-full max-w-[340px]'}
      >
        <rect x={0} y={0} width={encoded.totalWidth} height={height} fill={'#FFFFFF'} />
        {encoded.bars.map((bar, idx) => (
          <rect
            key={`${bar.x}-${idx}`}
            x={bar.x}
            y={0}
            width={bar.width}
            height={height}
            fill={'#000000'}
          />
        ))}
      </svg>
      <span className={'font-mono text-xs font-medium tracking-[0.18em] text-black break-all text-center'}>
        {content}
      </span>
    </div>
  )
}

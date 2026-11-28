import { useEffect, useRef, useState } from 'react'
import { TooltipBubble } from '@renderer/components/dash-ui-kit-extended'
import { CLIPBOARD_COPY, COPY_TOOLTIP_DURATION_MS } from '@renderer/constants/clipboard'
import type { CopyOnContextMenuProps } from '@renderer/types/CopyOnContextMenu'

export default function CopyOnContextMenu({
  text,
  title,
  className = '',
  children,
}: CopyOnContextMenuProps): React.JSX.Element {
  const [copiedRect, setCopiedRect] = useState<DOMRect | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const handleContextMenu = (event: React.MouseEvent<HTMLSpanElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    void Promise.resolve(navigator.clipboard.writeText(text)).catch(() => {})
    const rect = event.currentTarget.getBoundingClientRect()
    const anchor = event.clientX > 0
      ? ({
          left: event.clientX,
          right: event.clientX,
          top: rect.top,
          bottom: rect.bottom,
          width: 0,
          height: rect.height,
        } as DOMRect)
      : rect
    setCopiedRect(anchor)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopiedRect(null), COPY_TOOLTIP_DURATION_MS)
  }

  return (
    <>
      <span
        onContextMenu={handleContextMenu}
        title={title}
        className={className}
      >
        {children}
      </span>
      {copiedRect && <TooltipBubble rect={copiedRect} label={CLIPBOARD_COPY.copiedTooltip} animate />}
    </>
  )
}

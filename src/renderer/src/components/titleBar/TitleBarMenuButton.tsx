import {
  TITLE_BAR_BUTTON_ACTIVE_CLASS,
  TITLE_BAR_BUTTON_BASE_CLASS,
  TITLE_BAR_BUTTON_IDLE_CLASS,
} from '@renderer/constants/appMenu'
import type { TitleBarMenuButtonProps } from '@renderer/types/AppMenu'
import { parseMnemonicLabel } from '@renderer/utils/appMenu'

export default function TitleBarMenuButton({
  item,
  active,
  showMnemonic,
  buttonRef,
  onOpen,
  onFocus,
  onBlur,
  onKeyDown,
}: TitleBarMenuButtonProps): React.JSX.Element {
  const { before, key, after } = parseMnemonicLabel(item.label)

  return (
    <button
      ref={buttonRef}
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      aria-expanded={active}
      tabIndex={-1}
      onClick={() => onOpen(item.id)}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      className={`${TITLE_BAR_BUTTON_BASE_CLASS} ${active ? TITLE_BAR_BUTTON_ACTIVE_CLASS : TITLE_BAR_BUTTON_IDLE_CLASS}`}
    >
      <span>
        {before}
        {key && <span className={showMnemonic ? 'underline underline-offset-2' : undefined}>{key}</span>}
        {after}
      </span>
    </button>
  )
}

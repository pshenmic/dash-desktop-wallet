import type { NavGroup, NavItem } from '@renderer/constants/navigation'
import { ABOUT_MODAL_COPY } from '@renderer/constants/appMenu'
import type { AppInfo, AppMenuCommand, MnemonicLabelParts } from '@renderer/types/AppMenu'

export function parseMnemonicLabel(label: string): MnemonicLabelParts {
  let before = ''
  let i = 0

  while (i < label.length) {
    if (label[i] !== '&') {
      before += label[i]
      i += 1
      continue
    }
    if (label[i + 1] === '&') {
      before += '&'
      i += 2
      continue
    }
    if (i + 1 < label.length) {
      const key = label[i + 1]
      const after = label.slice(i + 2).replace(/&&/g, '&')
      return { before, key, after, mnemonic: key.toLowerCase() }
    }
    i += 1
  }

  return { before, key: '', after: '', mnemonic: null }
}

export function isNavItemVisible(item: Pick<NavItem, 'debugOnly'>, debugMode: boolean): boolean {
  return !item.debugOnly || debugMode
}

export function deriveHiddenMenuCommands(
  groups: readonly NavGroup[],
  commandByNavId: Partial<Record<string, AppMenuCommand>>,
  debugMode: boolean,
): AppMenuCommand[] {
  const hidden = new Set<AppMenuCommand>()
  for (const group of groups) {
    for (const item of group.items) {
      if (isNavItemVisible(item, debugMode)) continue
      const command = commandByNavId[item.id]
      if (command) hidden.add(command)
    }
  }
  return [...hidden]
}

export function formatDiagnosticsText(info: AppInfo | null, network: string | null): string {
  const name = info?.name || ABOUT_MODAL_COPY.fallbackProductName
  const version = info?.version ?? ABOUT_MODAL_COPY.unavailableValue
  const lines = [
    `${name} ${version}`,
    `${ABOUT_MODAL_COPY.networkLabel}: ${network ?? ABOUT_MODAL_COPY.unavailableValue}`,
    `${ABOUT_MODAL_COPY.electronLabel}: ${info?.electron ?? ABOUT_MODAL_COPY.unavailableValue}`,
    `${ABOUT_MODAL_COPY.chromeLabel}: ${info?.chrome ?? ABOUT_MODAL_COPY.unavailableValue}`,
    `${ABOUT_MODAL_COPY.nodeLabel}: ${info?.node ?? ABOUT_MODAL_COPY.unavailableValue}`,
    `${ABOUT_MODAL_COPY.osLabel}: ${info ? `${info.os} (${info.arch})` : ABOUT_MODAL_COPY.unavailableValue}`,
    `Build: ${info ? (info.packaged ? 'Packaged' : 'Development') : ABOUT_MODAL_COPY.unavailableValue}`,
  ]
  return lines.join('\n')
}

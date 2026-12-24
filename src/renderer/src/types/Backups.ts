import type {BackupFileInspectionDto, Network} from '@renderer/api/types'

export interface BackupsSectionProps {
  walletId: string | null
  network: Network | null
}

export interface CreateBackupModalProps {
  open: boolean
  walletId: string | null
  onClose: () => void
  onCreated: () => void
}

export interface RestoreBackupModalProps {
  open: boolean
  inspection: BackupFileInspectionDto | null
  network: Network | null
  onClose: () => void
  onRestored: (walletId: string) => void
}

export interface ImportCoreModalProps {
  open: boolean
  network: Network | null
  onClose: () => void
  onImported: (walletId: string) => void
}

export interface ExportCoreModalProps {
  open: boolean
  walletId: string | null
  onClose: () => void
}

import type {BackupFileKind, CoreExportFormat} from '@renderer/api/types'

export const BACKUP_KEEP_OPTIONS = [0, 1, 2, 3, 5, 10] as const

export const BACKUP_KIND_LABELS: Record<BackupFileKind, string> = {
  dwBackup: '.dwbackup',
  walletDatBdb: 'wallet.dat (BDB)',
  walletDatSqlite: 'wallet.dat (SQLite)',
  dumpWallet: 'dumpwallet',
  importDescriptorsJson: 'importdescriptors',
  psbt: 'PSBT',
  unknown: 'Unknown',
}

export const CORE_EXPORT_FORMATS: Array<{
  value: CoreExportFormat
  title: string
  subtitle: string
  extension: string
}> = [
  {
    value: 'dumpWallet',
    title: 'dumpwallet',
    subtitle: 'Legacy WIF text export',
    extension: '.txt',
  },
  {
    value: 'importDescriptorsJson',
    title: 'importdescriptors',
    subtitle: 'Descriptor JSON with checksums',
    extension: '.json',
  },
]

export const BACKUPS_COPY = {
  sectionBackups: 'Backups',
  sectionCore: 'Dash Core',
  encryptedTitle: 'Encrypted backup',
  encryptedAction: 'Create backup',
  restoreTitle: 'Restore backup',
  restoreAction: 'Restore…',
  autoTitle: 'Automatic backups',
  autoKeepLabel: 'Keep per wallet',
  autoFolderAction: 'Open folder',
  autoEmpty: 'No automatic backups yet.',
  autoFailedTitle: 'Backup failed',
  autoFailedAction: 'Back up now',
  importTitle: 'Import wallet',
  importAction: 'Import…',
  exportTitle: 'Export for Dash Core',
  exportAction: 'Export…',
  exportCaution: 'Unencrypted private keys. Store offline and delete after import.',
  tileSelectedClass: 'border-dash-brand bg-dash-brand/6 dark:border-dash-mint dark:bg-dash-mint/8',
  tileIdleClass: 'border-dash-primary-dark-blue/10 bg-transparent hover:border-dash-primary-dark-blue/25 dark:border-white/12 dark:hover:border-white/25',
  tileIconSelectedClass: 'bg-dash-brand text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue',
  tileIconIdleClass: 'bg-dash-primary-dark-blue/6 dash-text-default dark:bg-white/8',
  checkSelectedClass: 'border-dash-brand bg-dash-brand text-white dark:border-dash-mint dark:bg-dash-mint dark:text-dash-primary-dark-blue',
  checkIdleClass: 'border-dash-primary-dark-blue/20 dark:border-white/20',
} as const

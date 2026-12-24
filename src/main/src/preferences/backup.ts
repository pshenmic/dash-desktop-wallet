import {z} from 'zod'
import {BACKUP_KEEP_DEFAULT, BACKUP_KEEP_MAX, BACKUP_KEEP_MIN} from '../constants/backup'

export const BackupFailureSchema = z.object({
  walletId: z.string(),
  failedAt: z.number(),
  reason: z.string(),
})

export const BackupPreferencesSchema = z.object({
  keep: z.number().int().min(BACKUP_KEEP_MIN).max(BACKUP_KEEP_MAX).default(BACKUP_KEEP_DEFAULT),
  failures: z.array(BackupFailureSchema).default([]),
  exportStagingPaths: z.array(z.string()).default([]),
})

export type BackupFailureJSON = z.infer<typeof BackupFailureSchema>
export type BackupPreferencesJSON = z.infer<typeof BackupPreferencesSchema>

export class BackupPreferences {
  keep: number
  failures: BackupFailureJSON[]
  exportStagingPaths: string[]

  constructor(
    keep: number,
    failures: BackupFailureJSON[] = [],
    exportStagingPaths: string[] = [],
  ) {
    this.keep = keep
    this.failures = failures
    this.exportStagingPaths = exportStagingPaths
  }

  toJSON(): BackupPreferencesJSON {
    return {
      keep: this.keep,
      failures: this.failures.map(f => ({...f})),
      exportStagingPaths: [...this.exportStagingPaths],
    }
  }

  static fromObject(value: unknown): BackupPreferences {
    const parsed = BackupPreferencesSchema.parse(value ?? {})
    return new BackupPreferences(parsed.keep, parsed.failures, parsed.exportStagingPaths)
  }

  static default(): BackupPreferences {
    return new BackupPreferences(BACKUP_KEEP_DEFAULT, [], [])
  }
}

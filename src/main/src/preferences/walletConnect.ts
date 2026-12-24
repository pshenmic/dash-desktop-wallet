import { z } from 'zod'

export const WalletConnectPreferencesSchema = z.object({
  enabled: z.boolean().default(false),
  projectId: z.string().nullable().default(null),
})

export type WalletConnectPreferencesJSON = z.infer<typeof WalletConnectPreferencesSchema>

export class WalletConnectPreferences {
  enabled: boolean
  projectId: string | null

  constructor(enabled: boolean = false, projectId: string | null = null) {
    this.enabled = enabled
    this.projectId = projectId
  }

  toJSON(): WalletConnectPreferencesJSON {
    return {
      enabled: this.enabled,
      projectId: this.projectId,
    }
  }

  static fromObject(value: unknown): WalletConnectPreferences {
    const parsed = WalletConnectPreferencesSchema.parse(value ?? {})
    const trimmed = parsed.projectId?.trim() || null
    return new WalletConnectPreferences(parsed.enabled, trimmed)
  }

  static default(): WalletConnectPreferences {
    return new WalletConnectPreferences(false, null)
  }
}

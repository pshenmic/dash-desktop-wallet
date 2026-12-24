import { z } from 'zod'
import { DEFAULT_GIFT_CARD_ENABLED } from '../constants/giftCards'

export const GiftCardEnabledSchema = z.object({
  ctx: z.boolean().default(DEFAULT_GIFT_CARD_ENABLED.ctx),
  piggy: z.boolean().default(DEFAULT_GIFT_CARD_ENABLED.piggy),
  cardsrelay: z.boolean().default(DEFAULT_GIFT_CARD_ENABLED.cardsrelay),
  bitrefill: z.boolean().default(DEFAULT_GIFT_CARD_ENABLED.bitrefill),
})

export const GiftCardPreferencesSchema = z.object({
  enabledProviders: GiftCardEnabledSchema.default(() => ({ ...DEFAULT_GIFT_CARD_ENABLED })),
})

export type GiftCardPreferencesJSON = z.infer<typeof GiftCardPreferencesSchema>

export class GiftCardPreferences {
  enabledProviders: Record<'ctx' | 'piggy' | 'cardsrelay' | 'bitrefill', boolean>

  constructor(enabledProviders: Record<'ctx' | 'piggy' | 'cardsrelay' | 'bitrefill', boolean>) {
    this.enabledProviders = { ...enabledProviders }
  }

  toJSON(): GiftCardPreferencesJSON {
    return {
      enabledProviders: { ...this.enabledProviders },
    }
  }

  static fromObject(value: unknown): GiftCardPreferences {
    const parsed = GiftCardPreferencesSchema.parse(value ?? {})
    return new GiftCardPreferences(parsed.enabledProviders)
  }

  static default(): GiftCardPreferences {
    return new GiftCardPreferences({ ...DEFAULT_GIFT_CARD_ENABLED })
  }
}

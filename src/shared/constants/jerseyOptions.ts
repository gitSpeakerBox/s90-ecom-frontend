/**
 * Jersey option surcharges (catalog base currency, QAR). Single source for the
 * product page and Admin › Orders › Manual Order; values unchanged from the
 * product page, where they were previously defined inline.
 */
export const JERSEY_OPTION_PRICES = {
  /** Authentic (player) version instead of Stadium. */
  authentic: 26,
  /** Name / number personalisation. */
  personalisation: 25,
  /** Matching shorts. */
  shorts: 132,
} as const

export type JerseyVersion = 'stadium' | 'authentic'

/** Optional jersey add-on (one per item), priced per product in Admin › Products. */
export type JerseyAddOn = 'shorts' | 'track'

// Badges customers can add to a jersey are the jersey's own badges from Admin › Badges
// (image, name and saved price): see selectableBadgesFor in shared/services/badgeService.

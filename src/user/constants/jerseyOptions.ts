/**
 * Jersey option surcharges (catalog base currency, QAR). Single source for the
 * product page and Admin › Orders › Manual Order; values unchanged from the
 * product page, where they were previously defined inline.
 */
export const JERSEY_OPTION_PRICES = {
  /** Authentic (player) version instead of Stadium. */
  authentic: 26,
  /** Each competition badge selected on the product page. */
  competitionBadge: 11,
  /** Name / number personalisation. */
  personalisation: 25,
  /** Matching shorts. */
  shorts: 132,
} as const

export type JerseyVersion = 'stadium' | 'authentic'

/** Optional jersey add-on (one per item), priced per product in Admin › Products. */
export type JerseyAddOn = 'shorts' | 'track'

/**
 * Competition badges customers can add to a jersey (each at
 * JERSEY_OPTION_PRICES.competitionBadge). The sample names were removed; this
 * list is filled from the backend / Admin once real badges are configured.
 * The product page hides the badge selector while it is empty.
 */
export const COMPETITION_BADGE_OPTIONS: string[] = []

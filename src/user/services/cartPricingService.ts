import { apiRequest } from '../../shared/api/client'
import type { JerseyAddOn, JerseyVersion } from '../../shared/constants/jerseyOptions'

/**
 * Server-side cart pricing (`POST /api/checkout/quote`).
 *
 * Only the customer's choices are sent (product, size, quantity, jersey
 * version, Shorts/Track add-on, name & number, badges). The backend reads every
 * price from the product and badge records stored in MongoDB; a price from the
 * browser is never sent or trusted.
 */

export interface CartSelection {
  version?: JerseyVersion
  addOn?: JerseyAddOn
  nameNumber?: { name?: string; number?: string }
  /** Chosen badges (the product's badges from Admin › Badges), by ID. */
  badgeIds?: string[]
}

export interface QuoteLineInput {
  productId: string
  size: string
  quantity: number
  selection?: CartSelection
}

export type QuoteLine =
  | {
      ok: true
      productId: string
      /** Price of one item with its options (QAR). */
      itemPrice: number
      lineTotal: number
      options: { code: string; label: string; value?: string; price: number }[]
      badges?: { id: string; type: 'normal' | 'sponsor'; name: { en: string; ar: string }; price: number }[]
    }
  | { ok: false; productId: string; code: string; message: string }

export async function quoteCartLines(lines: QuoteLineInput[], signal?: AbortSignal): Promise<{ items: QuoteLine[]; subtotal: number }> {
  const res = await apiRequest<{ data: { items: QuoteLine[]; subtotal: number } }>('/api/checkout/quote', {
    method: 'POST',
    body: {
      items: lines.map((l) => ({
        productId: l.productId,
        size: l.size,
        quantity: l.quantity,
        ...(l.selection?.version ? { version: l.selection.version } : {}),
        ...(l.selection?.addOn ? { addOn: l.selection.addOn } : {}),
        ...(l.selection?.nameNumber && (l.selection.nameNumber.name || l.selection.nameNumber.number)
          ? {
              nameNumber: {
                ...(l.selection.nameNumber.name ? { name: l.selection.nameNumber.name } : {}),
                ...(l.selection.nameNumber.number ? { number: l.selection.nameNumber.number } : {}),
              },
            }
          : {}),
        ...(l.selection?.badgeIds?.length ? { badgeIds: l.selection.badgeIds } : {}),
      })),
    },
    signal,
  })
  return res.data
}

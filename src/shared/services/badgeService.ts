/**
 * Badge registry — ONE data source for both badge types (Normal Badge and
 * Sponsor Badge), backed by the Badges API and the MongoDB `badges` collection:
 *   GET    /api/admin/badges        every badge (with its product count)
 *   POST   /api/admin/badges        create (JSON, or multipart with an `image` file)
 *   PATCH  /api/admin/badges/:id    update (same body; `removeImage: true` clears the image)
 *   DELETE /api/admin/badges/:id    delete (also removed from the products that carry it)
 *
 * The list below is only a cache of the last server answer: it is refilled by
 * loadAdminBadges() when Admin pages open and after every change, so nothing
 * depends on browser state. Products reference badges by ID (`badgeIds`).
 * On the storefront, products arrive with their active badges resolved
 * (`resolvedBadges`), so the storefront needs no registry.
 */

import { apiRequest } from '../api/client'
import type { Product } from '../types/product'
import type { BadgeDefinition, BadgeStyle, BadgeType, SponsorBadge } from '../types/badge'

/** The two badge types — the only options of the Add / Edit Badge form. */
export const BADGE_TYPES: BadgeType[] = ['Normal Badge', 'Sponsor Badge']

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Cache of the badges last loaded from the server. */
let badges: BadgeDefinition[] = []

/* ─────────────────────────────── API ─────────────────────────────── */

type ApiBadgeType = 'normal' | 'sponsor'

interface ApiBadge {
  id: string
  type: ApiBadgeType
  name: { en: string; ar: string }
  image?: { url: string; publicId?: string }
  price: number
  style: BadgeStyle
  isActive: boolean
  createdAt?: string
  productCount?: number
}

const TYPE_FROM_API: Record<ApiBadgeType, BadgeType> = { normal: 'Normal Badge', sponsor: 'Sponsor Badge' }
const TYPE_TO_API: Record<BadgeType, ApiBadgeType> = { 'Normal Badge': 'normal', 'Sponsor Badge': 'sponsor' }

function fromApi(b: ApiBadge): BadgeDefinition {
  return {
    id: b.id,
    name: b.name.en,
    nameAr: b.name.ar ?? '',
    price: b.price,
    type: TYPE_FROM_API[b.type] ?? 'Normal Badge',
    image: b.image?.url ?? '',
    label: { en: b.name.en, ar: b.name.ar ?? '' },
    style: b.style,
    active: b.isActive,
    builtIn: false,
    productCount: b.productCount ?? 0,
    ...(b.createdAt ? { createdAt: b.createdAt } : {}),
  }
}

/** Loads every badge from the server into the registry and returns it. */
export async function loadAdminBadges(): Promise<BadgeDefinition[]> {
  const res = await apiRequest<{ data: ApiBadge[] }>('/api/admin/badges', { scope: 'admin' })
  badges = res.data.map(fromApi)
  return badges
}

/* ─────────────────────────────── Queries ─────────────────────────────── */

/** All badges, or only those of one type. */
export function listBadges(type: BadgeType | 'all' = 'all'): BadgeDefinition[] {
  return type === 'all' ? badges : badges.filter((b) => b.type === type)
}

export function getBadgeById(id: string): BadgeDefinition | undefined {
  return badges.find((b) => b.id === id)
}

export function getBadgeByName(name: string): BadgeDefinition | undefined {
  return badges.find((b) => b.name.toLowerCase() === name.toLowerCase())
}

/** Registry badges a product carries: by ID (`badgeIds`), then by name for older data. */
function registryBadgesOf(product: Product): { name: string; def?: BadgeDefinition }[] {
  const out: { name: string; def?: BadgeDefinition }[] = []
  const seen = new Set<string>()
  for (const id of product.badgeIds ?? []) {
    const def = getBadgeById(id)
    if (def && !seen.has(def.id)) {
      seen.add(def.id)
      out.push({ name: def.name, def })
    }
  }
  for (const name of product.badges) {
    const def = getBadgeByName(name)
    if (def && seen.has(def.id)) continue
    if (def) seen.add(def.id)
    out.push({ name, def })
  }
  return out
}

/**
 * Normal Badges a customer should see on a product, in the product's own
 * order. Names without a registry entry are treated as active Normal Badges,
 * preserving the previous behaviour for any unexpected data.
 */
export function visibleBadgesFor(product: Product): BadgeDefinition[] {
  if (product.resolvedBadges) {
    return product.resolvedBadges
      .filter((b) => b.type === 'normal')
      .map((b) => ({
        id: b.id,
        name: b.name.en,
        nameAr: b.name.ar ?? '',
        price: b.price,
        type: 'Normal Badge',
        image: b.image?.url ?? '',
        label: { en: b.name.en, ar: b.name.ar ?? '' },
        style: b.style,
        active: true,
        builtIn: false,
      }))
  }
  const result: BadgeDefinition[] = []
  for (const { name, def } of registryBadgesOf(product)) {
    if (!def) {
      result.push({
        id: `badge-${slug(name)}`,
        name,
        nameAr: '',
        price: 0,
        type: 'Normal Badge',
        image: '',
        label: { en: '', ar: '' },
        style: 'light',
        active: true,
        builtIn: false,
      })
    } else if (def.active && def.type === 'Normal Badge') {
      result.push(def)
    }
  }
  return result
}

/** Active Sponsor Badges (with an image) to show as logos on a product. */
export function visibleSponsorsFor(product: Product): SponsorBadge[] {
  if (product.resolvedBadges) {
    return product.resolvedBadges
      .filter((b) => b.type === 'sponsor' && Boolean(b.image?.url))
      .map((b) => ({
        id: b.id,
        name: b.name.en,
        logo: b.image?.url ?? '',
        active: true,
      }))
  }
  const result: SponsorBadge[] = []
  for (const { def } of registryBadgesOf(product)) {
    if (def && def.type === 'Sponsor Badge' && def.active && def.image) {
      result.push({ id: def.id, name: def.name, logo: def.image, active: def.active })
    }
  }
  return result
}

/** A badge the customer can add to a jersey on the product page (priced by the server). */
export interface SelectableBadge {
  id: string
  type: 'normal' | 'sponsor'
  name: { en: string; ar?: string }
  price: number
  image: string
}

/**
 * Badges a customer can add to this product: a jersey's active badges (as sent
 * by the storefront API) that have an image. Text-only badges are product
 * labels, not patches, and are not offered. The server applies the same rule
 * and the saved prices (POST /api/checkout/quote).
 */
export function selectableBadgesFor(product: Product | null | undefined): SelectableBadge[] {
  if (!product || product.productType !== 'jersey' || !product.resolvedBadges) return []
  return product.resolvedBadges
    .filter((b) => Boolean(b.image?.url))
    .map((b) => ({ id: b.id, type: b.type, name: b.name, price: b.price, image: b.image?.url ?? '' }))
}

/** Badge name in the shopper's language (English when no Arabic name is saved). */
export function badgeDisplayName(badge: { name: { en: string; ar?: string } }, language: string): string {
  return (language === 'ar' && badge.name.ar) || badge.name.en
}

/* ───────────────────────────── Add / Edit ───────────────────────────── */

/** Fields of the Add / Edit Badge form. */
export interface BadgeInput {
  name: string
  nameAr: string
  /** Raw text from the price input (validated, then parsed). */
  price: string
  type: BadgeType
  /** Image shown in the form: the saved image URL, a preview of a new file, or '' for none. */
  image: string
  /** A newly chosen image file (uploaded on save), or null. */
  imageFile: File | null
}

const ARABIC_LETTERS = /\p{Script=Arabic}/u
const PRICE_PATTERN = /^\d+(\.\d{1,2})?$/
export const BADGE_NAME_MAX = 40
export const BADGE_PRICE_MAX = 100000

/** Field-keyed validation messages (empty object = valid). */
export function validateBadge(input: BadgeInput, editing?: BadgeDefinition): Partial<Record<keyof BadgeInput, string>> {
  const errors: Partial<Record<keyof BadgeInput, string>> = {}
  const name = input.name.trim()
  const nameAr = input.nameAr.trim()
  const price = input.price.trim()

  if (!name) errors.name = 'Enter the badge name in English.'
  else if (name.length > BADGE_NAME_MAX) errors.name = `Use ${BADGE_NAME_MAX} characters or fewer.`
  else if (badges.some((b) => b.id !== editing?.id && b.name.toLowerCase() === name.toLowerCase())) {
    errors.name = `A badge named “${name}” already exists.`
  }

  if (!nameAr) errors.nameAr = 'Enter the badge name in Arabic.'
  else if (nameAr.length > BADGE_NAME_MAX) errors.nameAr = `Use ${BADGE_NAME_MAX} characters or fewer.`
  else if (!ARABIC_LETTERS.test(nameAr)) errors.nameAr = 'Use Arabic characters for the Arabic name.'

  if (!price) errors.price = 'Enter a price (0 for free).'
  else if (price.startsWith('-')) errors.price = 'Price cannot be negative.'
  else if (!PRICE_PATTERN.test(price)) errors.price = 'Enter a number with up to 2 decimal places, e.g. 11 or 11.50.'
  else if (Number(price) > BADGE_PRICE_MAX) errors.price = `Price must be ${BADGE_PRICE_MAX.toLocaleString('en')} or less.`

  if (!BADGE_TYPES.includes(input.type)) errors.type = 'Choose Normal Badge or Sponsor Badge.'
  else if (input.type === 'Sponsor Badge' && !input.image) errors.image = 'A Sponsor Badge needs an image (shown as the sponsor logo).'

  return errors
}

function requestBody(fields: Record<string, unknown>, file: File | null): FormData | Record<string, unknown> {
  if (!file) return fields
  const form = new FormData()
  form.append('data', JSON.stringify(fields))
  form.append('image', file)
  return form
}

/**
 * Creates (no `existing`) or updates a badge on the server from validated form
 * input, then reloads the registry. Resolves with the saved badge only after
 * MongoDB confirmed the save; rejects with the server's error otherwise.
 */
export async function saveBadge(input: BadgeInput, existing?: BadgeDefinition): Promise<BadgeDefinition> {
  const fields: Record<string, unknown> = {
    type: TYPE_TO_API[input.type],
    name: { en: input.name.trim(), ar: input.nameAr.trim() },
    price: Math.round(Number(input.price.trim()) * 100) / 100,
  }
  if (existing && !input.image && !input.imageFile && existing.image) fields.removeImage = true
  const res = await apiRequest<{ data: ApiBadge }>(existing ? `/api/admin/badges/${encodeURIComponent(existing.id)}` : '/api/admin/badges', {
    method: existing ? 'PATCH' : 'POST',
    scope: 'admin',
    body: requestBody(fields, input.imageFile),
  })
  await loadAdminBadges().catch(() => {
    // Saved; the list is refreshed again when the page reloads.
  })
  return fromApi(res.data)
}

/** Deletes the badge on the server (it is also removed from every product), then reloads the registry. */
export async function deleteBadge(badge: BadgeDefinition): Promise<{ removedFromProducts: number }> {
  const res = await apiRequest<{ data: { removedFromProducts: number } }>(`/api/admin/badges/${encodeURIComponent(badge.id)}`, {
    method: 'DELETE',
    scope: 'admin',
  })
  await loadAdminBadges().catch(() => {})
  return res.data
}

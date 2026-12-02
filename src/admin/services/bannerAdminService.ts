import { apiRequest } from '../../shared/api/client'
import type { ApiBanner, HeroPlacement, SubPlacement } from '../../shared/services/bannerService'
import { ALL_COLLECTION_CONFIGS } from '../../user/data/collections'
import { collectionName, typeLabel } from './collectionAdminService'
import { isCollectionActive } from '../../shared/services/collectionAvailability'

/**
 * Admin › Hero Banners and Sub Banners, backed by the Banner API
 * (`/api/admin/banners`, stored in MongoDB, images in Cloudinary).
 *
 * The form's Banner Type (+ Home Placement for Home banners) is saved as the
 * banner's `placement`, which the storefront uses to pick the section:
 *
 *   Hero  Home + Jerseys → home-jerseys   (Home page, jerseys slider)
 *   Hero  Home + Shoes   → home-shoes     (Home page, shoes slider)
 *   Hero  Jerseys        → jerseys-page   (/jerseys hero)
 *   Hero  Shoes          → shoes-page     (/shoes hero)
 *   Sub   Home + Jerseys → home-jerseys-strip, Home + Shoes → home-shoes-strip
 *   Sub   Jerseys        → jerseys-page-cards, Shoes → shoes-page-cards
 *
 * Every change is saved through the API first and the list is then reloaded;
 * nothing is kept only in the browser.
 */

let adminBanners: ApiBanner[] = []

/** Loads every banner (active and blocked) from the backend. */
export async function loadAdminBanners(): Promise<void> {
  const res = await apiRequest<{ data: ApiBanner[] }>('/api/admin/banners', { scope: 'admin' })
  adminBanners = res.data
}

/** Category slug (form value) → MongoDB category ID. */
function categoryIdOf(slug: string): string {
  const id = ALL_COLLECTION_CONFIGS.find((c) => c.slug === slug)?.id
  if (!id) throw new Error('Choose a category from the list.')
  return id
}

/** JSON, or multipart (fields in `data` + the `image` file) when an image is uploaded. */
function bannerBody(fields: Record<string, unknown>, file?: File): FormData | Record<string, unknown> {
  if (!file) return fields
  const form = new FormData()
  form.append('data', JSON.stringify(fields))
  form.append('image', file)
  return form
}

async function saveBanner(id: string | null, fields: Record<string, unknown>, file?: File): Promise<void> {
  await apiRequest<{ data: ApiBanner }>(id ? `/api/admin/banners/${encodeURIComponent(id)}` : '/api/admin/banners', {
    method: id ? 'PATCH' : 'POST',
    body: bannerBody(fields, file),
    scope: 'admin',
  })
  await loadAdminBanners()
}

async function setBannerActive(id: string, active: boolean): Promise<void> {
  await saveBanner(id, { isActive: active })
}

async function removeBanner(id: string): Promise<void> {
  await apiRequest<void>(`/api/admin/banners/${encodeURIComponent(id)}`, { method: 'DELETE', scope: 'admin' })
  await loadAdminBanners()
}

const bannerName = (b: ApiBanner) => b.category?.name.en || b.id

/* ───────────────────────────── Hero banners ───────────────────────────── */

/** Storefront section a hero banner appears in. */
export type HeroBannerType = 'Home' | 'Jerseys' | 'Shoes'

export const HERO_BANNER_TYPES: HeroBannerType[] = ['Home', 'Jerseys', 'Shoes']

/** Section of the Home page a Home banner (hero or sub) appears in. */
export type HomePlacement = 'Jerseys' | 'Shoes'

export const HOME_PLACEMENTS: HomePlacement[] = ['Jerseys', 'Shoes']

const HOME_PLACEMENT_ERROR = 'Choose the Home page section: Jerseys or Shoes.'

/** Form selection → saved placement. */
export function heroPlacementFor(type: HeroBannerType, homePlacement: HomePlacement | ''): HeroPlacement {
  if (type === 'Jerseys') return 'jerseys-page'
  if (type === 'Shoes') return 'shoes-page'
  return homePlacement === 'Shoes' ? 'home-shoes' : 'home-jerseys'
}

/** Saved placement → form selection. */
function heroSelectionOf(placement: ApiBanner['placement']): { type: HeroBannerType; homePlacement: HomePlacement | null } {
  if (placement === 'jerseys-page') return { type: 'Jerseys', homePlacement: null }
  if (placement === 'shoes-page') return { type: 'Shoes', homePlacement: null }
  return { type: 'Home', homePlacement: placement === 'home-shoes' ? 'Shoes' : 'Jerseys' }
}

export interface HeroBannerView {
  key: string
  id: string
  banner: ApiBanner
  /** Creation date (sorting: newest first). */
  slide: { createdAt?: string }
  type: HeroBannerType
  homePlacement: HomePlacement | null
  active: boolean
  image: string
  /** The linked category's name (English) — the banner's headline. */
  name: string
}

export function listHeroBanners(): HeroBannerView[] {
  return adminBanners
    .filter((b) => b.kind === 'hero')
    .map((b) => {
      const sel = heroSelectionOf(b.placement)
      return {
        key: b.id,
        id: b.id,
        banner: b,
        slide: { createdAt: b.createdAt },
        type: sel.type,
        homePlacement: sel.homePlacement,
        active: b.isActive,
        image: b.image.url,
        name: bannerName(b),
      }
    })
}

export function setHeroBannerActive(row: HeroBannerView, active: boolean): Promise<void> {
  return setBannerActive(row.id, active)
}

export function deleteHeroBanner(row: HeroBannerView): Promise<void> {
  return removeBanner(row.id)
}

/** Fields of the Add / Edit Hero Banner form. */
export interface HeroBannerInput {
  type: HeroBannerType | ''
  /** Home page section; required (and only kept) when type is Home. */
  homePlacement: HomePlacement | ''
  /** Supporting text shown under the headline (English). */
  text: string
  /** Supporting text shown under the headline (Arabic). */
  textAr: string
  /** Category (slug) the banner links to; its name is the banner's headline. '' until chosen. */
  category: string
  /** Preview: the saved Cloudinary image or a local preview of `imageFile`. */
  image: string
  /** New image chosen in the form, uploaded on save. */
  imageFile?: File
}

export interface HeroCategoryOption {
  value: string
  label: string
  type: 'Jerseys' | 'Shoes'
  active: boolean
}

/** Category options for the banner form: every category in Admin › Categories (from MongoDB). */
export function heroCategoryOptions(): HeroCategoryOption[] {
  return ALL_COLLECTION_CONFIGS.filter((c) => Boolean(c.id)).map((c) => ({
    value: c.slug,
    label: collectionName(c, 'en'),
    type: typeLabel(c.type),
    active: isCollectionActive(c.slug),
  }))
}

/** Storefront page of a category (the existing collection listing route). */
export function categoryPath(slug: string): string {
  return `/collection/${slug}`
}

export const HERO_TEXT_MAX = 160
const ARABIC_LETTERS = /\p{Script=Arabic}/u

/** Form values for an existing banner. */
export function heroBannerValues(row: HeroBannerView): HeroBannerInput {
  const slug = row.banner.category?.slug ?? ''
  return {
    type: row.type,
    homePlacement: row.homePlacement ?? '',
    text: row.banner.content?.text?.en ?? '',
    textAr: row.banner.content?.text?.ar ?? '',
    // Previously selected category, if it still exists.
    category: ALL_COLLECTION_CONFIGS.some((c) => c.slug === slug) ? slug : '',
    image: row.image,
  }
}

export function validateHeroBanner(input: HeroBannerInput): Partial<Record<keyof HeroBannerInput, string>> {
  const errors: Partial<Record<keyof HeroBannerInput, string>> = {}
  if (!input.type || !HERO_BANNER_TYPES.includes(input.type)) errors.type = 'Choose Home, Jerseys or Shoes.'
  else if (input.type === 'Home' && !HOME_PLACEMENTS.includes(input.homePlacement as HomePlacement)) errors.homePlacement = HOME_PLACEMENT_ERROR
  // Banner text is optional in both languages; checked only when entered.
  const text = input.text.trim()
  const textAr = input.textAr.trim()
  if (text.length > HERO_TEXT_MAX) errors.text = `Use ${HERO_TEXT_MAX} characters or fewer.`
  if (textAr.length > HERO_TEXT_MAX) errors.textAr = `Use ${HERO_TEXT_MAX} characters or fewer.`
  else if (textAr && !ARABIC_LETTERS.test(textAr)) errors.textAr = 'Use Arabic characters for the Arabic banner text.'
  if (!input.category) errors.category = 'Choose the category this banner links to.'
  else if (!ALL_COLLECTION_CONFIGS.some((c) => c.slug === input.category && c.id)) errors.category = 'Choose a category from the list.'
  if (!input.image && !input.imageFile) errors.image = 'Add a banner image.'
  return errors
}

function heroFields(input: HeroBannerInput): Record<string, unknown> {
  const text = { ...(input.text.trim() ? { en: input.text.trim() } : {}), ...(input.textAr.trim() ? { ar: input.textAr.trim() } : {}) }
  return {
    kind: 'hero',
    placement: heroPlacementFor(input.type as HeroBannerType, input.homePlacement),
    categoryId: categoryIdOf(input.category),
    // Replaces the stored content: cleared text is removed.
    content: Object.keys(text).length ? { text } : {},
  }
}

/** Creates an active banner in the selected section (saved in MongoDB, image uploaded to Cloudinary). */
export function createHeroBanner(input: HeroBannerInput): Promise<void> {
  return saveBanner(null, heroFields(input), input.imageFile)
}

/** Updates a banner; a new type or Home placement moves it to that section (its Active state is kept). */
export function updateHeroBanner(row: HeroBannerView, input: HeroBannerInput): Promise<void> {
  return saveBanner(row.id, heroFields(input), input.imageFile)
}

/* ───────────────────────────── Sub banners ────────────────────────────── */

/** Storefront section a sub banner appears in. */
export type SubBannerType = 'home' | 'jerseys' | 'shoes'

/** Type options of the Add / Edit form. */
export const SUB_BANNER_TYPE_OPTIONS: { value: SubBannerType; label: string }[] = [
  { value: 'home', label: 'Home' },
  { value: 'jerseys', label: 'Jerseys' },
  { value: 'shoes', label: 'Shoes' },
]

/** Type as shown in the listing table. */
export const SUB_BANNER_TYPE_LABEL: Record<SubBannerType, string> = {
  home: 'Home',
  jerseys: 'Jersey Home',
  shoes: 'Shoes Home',
}

/** Form selection → saved placement. */
export function subPlacementFor(type: SubBannerType, homePlacement: HomePlacement | ''): SubPlacement {
  if (type === 'jerseys') return 'jerseys-page-cards'
  if (type === 'shoes') return 'shoes-page-cards'
  return homePlacement === 'Shoes' ? 'home-shoes-strip' : 'home-jerseys-strip'
}

function subSelectionOf(placement: ApiBanner['placement']): { type: SubBannerType; homePlacement: HomePlacement | null } {
  if (placement === 'jerseys-page-cards') return { type: 'jerseys', homePlacement: null }
  if (placement === 'shoes-page-cards') return { type: 'shoes', homePlacement: null }
  return { type: 'home', homePlacement: placement === 'home-shoes-strip' ? 'Shoes' : 'Jerseys' }
}

export interface SubBannerView {
  key: string
  id: string
  banner: ApiBanner
  /** Creation date (sorting: newest first). */
  record: { item: { createdAt?: string } }
  type: SubBannerType
  homePlacement: HomePlacement | null
  /** Selected category's name (English) — the name customers see on the banner. */
  name: string
  image: string
  active: boolean
}

export function listSubBanners(): SubBannerView[] {
  return adminBanners
    .filter((b) => b.kind === 'sub')
    .map((b) => {
      const sel = subSelectionOf(b.placement)
      return {
        key: b.id,
        id: b.id,
        banner: b,
        record: { item: { createdAt: b.createdAt } },
        type: sel.type,
        homePlacement: sel.homePlacement,
        name: bannerName(b),
        image: b.image.url,
        active: b.isActive,
      }
    })
}

export function setSubBannerActive(row: SubBannerView, active: boolean): Promise<void> {
  return setBannerActive(row.id, active)
}

export function deleteSubBanner(row: SubBannerView): Promise<void> {
  return removeBanner(row.id)
}

/** Fields of the Add / Edit Sub Banner form. */
export interface SubBannerInput {
  type: SubBannerType | ''
  /** Home page section; required (and only kept) when type is Home. */
  homePlacement: HomePlacement | ''
  /** Category (slug); '' until chosen. */
  category: string
  /** Preview: the saved Cloudinary image or a local preview of `imageFile`. */
  image: string
  /** New image chosen in the form, uploaded on save. */
  imageFile?: File
}

/** Form values for an existing banner. */
export function subBannerValues(row: SubBannerView): SubBannerInput {
  const slug = row.banner.category?.slug ?? ''
  return {
    type: row.type,
    homePlacement: row.homePlacement ?? '',
    category: ALL_COLLECTION_CONFIGS.some((c) => c.slug === slug) ? slug : '',
    image: row.image,
  }
}

export function validateSubBanner(input: SubBannerInput): Partial<Record<keyof SubBannerInput, string>> {
  const errors: Partial<Record<keyof SubBannerInput, string>> = {}
  if (!SUB_BANNER_TYPE_OPTIONS.some((o) => o.value === input.type)) errors.type = 'Choose Home, Jerseys or Shoes.'
  else if (input.type === 'home' && !HOME_PLACEMENTS.includes(input.homePlacement as HomePlacement)) errors.homePlacement = HOME_PLACEMENT_ERROR
  if (!input.category) errors.category = 'Choose the category this banner links to.'
  else if (!ALL_COLLECTION_CONFIGS.some((c) => c.slug === input.category && c.id)) errors.category = 'Choose a category from the list.'
  if (!input.image && !input.imageFile) errors.image = 'Add a banner image.'
  return errors
}

function subFields(input: SubBannerInput): Record<string, unknown> {
  return {
    kind: 'sub',
    placement: subPlacementFor(input.type as SubBannerType, input.homePlacement),
    categoryId: categoryIdOf(input.category),
  }
}

/** Creates an active banner in the selected section. */
export function createSubBanner(input: SubBannerInput): Promise<void> {
  return saveBanner(null, subFields(input), input.imageFile)
}

/** Updates a banner; a new type or Home placement moves it to that section, keeping its Active state. */
export function updateSubBanner(row: SubBannerView, input: SubBannerInput): Promise<void> {
  return saveBanner(row.id, subFields(input), input.imageFile)
}

/** Every banner image already stored (for the image picker). */
export function bannerImagePaths(): string[] {
  return Array.from(new Set(adminBanners.map((b) => b.image.url).filter(Boolean)))
}

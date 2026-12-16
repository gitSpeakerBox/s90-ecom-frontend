import { apiRequest } from '../../shared/api/client'
import type { ApiBanner, HeroPlacement, SubPlacement } from '../../shared/services/bannerService'
import type { ProductType } from '../../shared/types/product'
import { ALL_COLLECTION_CONFIGS } from '../../shared/data/collections'
import { collectionName, typeLabel } from './collectionAdminService'
import { isCollectionActive } from '../../shared/services/collectionAvailability'

/**
 * Admin › Hero Banners and Sub Banners, backed by the Banner API
 * (`/api/admin/banners`, stored in MongoDB, images in Cloudinary).
 *
 * Hero form: Banner Type (+ Product Type for Home banners) → `placement`.
 * Sub form: Section → `placement` (one option per placement).
 *
 *   Hero  Home + Jersey   → home-jerseys   (Home slider; opens /jerseys)
 *   Hero  Home + Shoes    → home-shoes     (Home slider; opens /shoes)
 *   Hero  Home + Clothes  → home-clothes   (Home slider; opens /clothes)
 *   Hero  Jerseys         → jerseys-page   (/jerseys hero; opens its Jersey category)
 *   Hero  Shoes           → shoes-page     (/shoes hero; opens its Shoes category)
 *   Hero  Clothes         → clothes-page   (/clothes hero; opens its Clothes category)
 *   Sub   Home Jerseys   → home-jerseys-strip   (Home page jerseys row; Jersey categories)
 *   Sub   Home Shoes     → home-shoes-strip     (Home page shoes row; Shoes categories)
 *   Sub   Home Clothes   → home-clothes-strip   (Home page clothes row; Clothes categories)
 *   Sub   Jerseys page   → jerseys-page-cards, Shoes page → shoes-page-cards,
 *         Clothes page   → clothes-page-cards   (/clothes cards; Clothes categories)
 *
 * Home hero banners have no category: the backend resolves their page from the
 * product type (`href`). Destinations are never typed by hand.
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

const bannerName = (b: ApiBanner) => b.content?.title?.en || b.category?.name.en || b.link || b.id

/* ───────────────────────────── Hero banners ───────────────────────────── */

/** Storefront section a hero banner appears in. */
export type HeroBannerType = 'Home' | 'Jerseys' | 'Shoes' | 'Clothes'

export const HERO_BANNER_TYPES: HeroBannerType[] = ['Home', 'Jerseys', 'Shoes', 'Clothes']

/** Product Type of a Home hero banner (stored as the placement). */
export type HomePlacement = 'Jerseys' | 'Shoes' | 'Clothes'

export const HOME_PLACEMENTS: HomePlacement[] = ['Jerseys', 'Shoes', 'Clothes']

/** Product Type option labels of a Home hero banner. */
export const HOME_PRODUCT_TYPE_LABEL: Record<HomePlacement, string> = {
  Jerseys: 'Jersey',
  Shoes: 'Shoes',
  Clothes: 'Clothes',
}

/** Page a Home hero banner opens (resolved by the backend from the product type, shown for reference). */
export const HOME_PRODUCT_TYPE_PATH: Record<HomePlacement, string> = {
  Jerseys: '/jerseys',
  Shoes: '/shoes',
  Clothes: '/clothes',
}

const HOME_PRODUCT_TYPE_ERROR = 'Choose the product type: Jersey, Shoes or Clothes.'

const HOME_HERO_PLACEMENT: Record<HomePlacement, HeroPlacement> = {
  Jerseys: 'home-jerseys',
  Shoes: 'home-shoes',
  Clothes: 'home-clothes',
}

/** Section hero banner → product type of the categories it may link to. */
const SECTION_PRODUCT_TYPE: Record<Exclude<HeroBannerType, 'Home'>, ProductType> = {
  Jerseys: 'jersey',
  Shoes: 'shoe',
  Clothes: 'clothes',
}

/** Saved Home placement → form selection (explicit; unknown placements are not guessed). */
function homePlacementOf(placement: ApiBanner['placement']): HomePlacement | null {
  for (const p of HOME_PLACEMENTS) {
    if (HOME_HERO_PLACEMENT[p] === placement) return p
  }
  return null
}

/** Form selection → saved placement. */
export function heroPlacementFor(type: HeroBannerType, homePlacement: HomePlacement | ''): HeroPlacement {
  if (type === 'Jerseys') return 'jerseys-page'
  if (type === 'Shoes') return 'shoes-page'
  if (type === 'Clothes') return 'clothes-page'
  if (type === 'Home') {
    if (!homePlacement) throw new Error(HOME_PRODUCT_TYPE_ERROR)
    return HOME_HERO_PLACEMENT[homePlacement]
  }
  throw new Error('Choose Home, Jerseys, Shoes or Clothes.')
}

/** Saved placement → form selection. */
function heroSelectionOf(placement: ApiBanner['placement']): { type: HeroBannerType; homePlacement: HomePlacement | null } {
  if (placement === 'jerseys-page') return { type: 'Jerseys', homePlacement: null }
  if (placement === 'shoes-page') return { type: 'Shoes', homePlacement: null }
  if (placement === 'clothes-page') return { type: 'Clothes', homePlacement: null }
  return { type: 'Home', homePlacement: homePlacementOf(placement) }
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
  /** Home banners: "Home · {product type}"; section banners: their category's name (English). */
  name: string
  /** English caption, if any. */
  caption: string
}

function heroName(b: ApiBanner, sel: { type: HeroBannerType; homePlacement: HomePlacement | null }): string {
  if (sel.type === 'Home') return sel.homePlacement ? `Home · ${HOME_PRODUCT_TYPE_LABEL[sel.homePlacement]}` : 'Home'
  return b.category?.name.en || bannerName(b)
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
        name: heroName(b, sel),
        caption: b.content?.text?.en ?? '',
      }
    })
}

export function setHeroBannerActive(row: HeroBannerView, active: boolean): Promise<void> {
  return setBannerActive(row.id, active)
}

export function deleteHeroBanner(row: HeroBannerView): Promise<void> {
  return removeBanner(row.id)
}

/**
 * Fields of the Add / Edit Hero Banner form.
 *   Home:                     Product Type + captions + image (no category; opens /jerseys, /shoes or /clothes)
 *   Jerseys / Shoes / Clothes: Category of that type + captions + image (opens the category page)
 */
export interface HeroBannerInput {
  type: HeroBannerType | ''
  /** Product Type of a Home banner; required (and only kept) when type is Home. */
  homePlacement: HomePlacement | ''
  /** Caption shown on the slide (English). Optional. */
  text: string
  /** Caption shown on the slide (Arabic). Optional. */
  textAr: string
  /** Category (slug) the banner opens. Required for Jerseys / Shoes / Clothes; never sent for Home. */
  category: string
  /** Preview: the saved Cloudinary image or a local preview of `imageFile`. */
  image: string
  /** New image chosen in the form, uploaded on save. */
  imageFile?: File
}

export interface HeroCategoryOption {
  value: string
  label: string
  type: ReturnType<typeof typeLabel>
  active: boolean
}

/**
 * Category options for the banner forms (categories from Admin › Categories, stored in MongoDB).
 * With a section type, only that product type's categories; for Home (or no type), none / all as noted.
 */
export function heroCategoryOptions(type?: HeroBannerType | ''): HeroCategoryOption[] {
  if (type === 'Home') return []
  const productType = type ? SECTION_PRODUCT_TYPE[type] : null
  return ALL_COLLECTION_CONFIGS.filter((c) => Boolean(c.id) && (!productType || c.type === productType)).map((c) => ({
    value: c.slug,
    label: collectionName(c, 'en'),
    type: typeLabel(c.type),
    active: isCollectionActive(c.slug),
  }))
}

/** True when the category (slug) exists and belongs to the section's product type. */
export function heroCategoryMatches(type: HeroBannerType | '', slug: string): boolean {
  if (!type || type === 'Home' || !slug) return false
  return ALL_COLLECTION_CONFIGS.some((c) => c.slug === slug && Boolean(c.id) && c.type === SECTION_PRODUCT_TYPE[type])
}

export const HERO_TEXT_MAX = 160
const ARABIC_LETTERS = /\p{Script=Arabic}/u

/** Form values for an existing banner (stored captions, product type / category and image). */
export function heroBannerValues(row: HeroBannerView): HeroBannerInput {
  const slug = row.banner.category?.slug ?? ''
  const c = row.banner.content ?? {}
  return {
    type: row.type,
    homePlacement: row.type === 'Home' ? (row.homePlacement ?? '') : '',
    text: c.text?.en ?? '',
    textAr: c.text?.ar ?? '',
    // Section banners: the saved category if it still exists and matches the section.
    category: heroCategoryMatches(row.type, slug) ? slug : '',
    image: row.image,
  }
}

export function validateHeroBanner(input: HeroBannerInput): Partial<Record<keyof HeroBannerInput, string>> {
  const errors: Partial<Record<keyof HeroBannerInput, string>> = {}
  if (!input.type || !HERO_BANNER_TYPES.includes(input.type)) errors.type = 'Choose Home, Jerseys, Shoes or Clothes.'
  else if (input.type === 'Home') {
    if (!HOME_PLACEMENTS.includes(input.homePlacement as HomePlacement)) errors.homePlacement = HOME_PRODUCT_TYPE_ERROR
  } else if (!input.category) errors.category = `Choose the ${input.type} category this banner opens.`
  else if (!heroCategoryMatches(input.type, input.category)) errors.category = `Choose a ${input.type} category from the list.`
  // Captions are optional in both languages; checked only when entered.
  const en = input.text.trim()
  const ar = input.textAr.trim()
  if (en.length > HERO_TEXT_MAX) errors.text = `Use ${HERO_TEXT_MAX} characters or fewer.`
  if (ar.length > HERO_TEXT_MAX) errors.textAr = `Use ${HERO_TEXT_MAX} characters or fewer.`
  else if (ar && !ARABIC_LETTERS.test(ar)) errors.textAr = 'Use Arabic characters for the Arabic caption.'
  if (!input.image && !input.imageFile) errors.image = 'Add a banner image.'
  return errors
}

function heroFields(input: HeroBannerInput): Record<string, unknown> {
  const type = input.type as HeroBannerType
  const en = input.text.trim()
  const ar = input.textAr.trim()
  const text = { ...(en ? { en } : {}), ...(ar ? { ar } : {}) }
  return {
    kind: 'hero',
    placement: heroPlacementFor(type, input.homePlacement),
    // Home banners have no category (their page comes from the product type); section banners require one.
    categoryId: type === 'Home' ? null : categoryIdOf(input.category),
    // Replaces the stored content: only the caption is edited here.
    content: Object.keys(text).length ? { text } : {},
  }
}

/** Creates an active banner in the selected section (saved in MongoDB, image uploaded to Cloudinary). */
export function createHeroBanner(input: HeroBannerInput): Promise<void> {
  return saveBanner(null, heroFields(input), input.imageFile)
}

/** Updates a banner; a new section or product type moves it (its Active state and, unless replaced, its image are kept). */
export function updateHeroBanner(row: HeroBannerView, input: HeroBannerInput): Promise<void> {
  return saveBanner(row.id, heroFields(input), input.imageFile)
}

/* ───────────────────────────── Sub banners ────────────────────────────── */

/**
 * Sections a sub banner can be shown in (one form choice = one saved placement),
 * each with the product type of the categories it may link to.
 */
export const SUB_BANNER_SECTIONS: { placement: SubPlacement; label: string; productType: ProductType }[] = [
  { placement: 'home-jerseys-strip', label: 'Home Jerseys', productType: 'jersey' },
  { placement: 'home-shoes-strip', label: 'Home Shoes', productType: 'shoe' },
  { placement: 'home-clothes-strip', label: 'Home Clothes', productType: 'clothes' },
  { placement: 'jerseys-page-cards', label: 'Jerseys page', productType: 'jersey' },
  { placement: 'shoes-page-cards', label: 'Shoes page', productType: 'shoe' },
  { placement: 'clothes-page-cards', label: 'Clothes page', productType: 'clothes' },
]

const subSectionOf = (placement: ApiBanner['placement'] | '') => SUB_BANNER_SECTIONS.find((s) => s.placement === placement) ?? null

/** Section label of a saved placement (the raw placement if it is not a known sub placement). */
export function subSectionLabel(placement: ApiBanner['placement']): string {
  return subSectionOf(placement)?.label ?? placement
}

export interface SubBannerView {
  key: string
  id: string
  banner: ApiBanner
  /** Creation date (sorting: newest first). */
  record: { item: { createdAt?: string } }
  /** Saved placement (the section). */
  placement: ApiBanner['placement']
  /** Selected category's name (English) — the name customers see on the banner. */
  name: string
  image: string
  active: boolean
}

export function listSubBanners(): SubBannerView[] {
  return adminBanners
    .filter((b) => b.kind === 'sub')
    .map((b) => ({
      key: b.id,
      id: b.id,
      banner: b,
      record: { item: { createdAt: b.createdAt } },
      placement: b.placement,
      name: bannerName(b),
      image: b.image.url,
      active: b.isActive,
    }))
}

export function setSubBannerActive(row: SubBannerView, active: boolean): Promise<void> {
  return setBannerActive(row.id, active)
}

export function deleteSubBanner(row: SubBannerView): Promise<void> {
  return removeBanner(row.id)
}

/** Fields of the Add / Edit Sub Banner form. */
export interface SubBannerInput {
  /** Section (saved placement); '' until chosen. */
  placement: SubPlacement | ''
  /** Category (slug) of the section's product type; '' until chosen. */
  category: string
  /** Preview: the saved Cloudinary image or a local preview of `imageFile`. */
  image: string
  /** New image chosen in the form, uploaded on save. */
  imageFile?: File
}

/** Category options of a section: only categories of its product type (none until a section is chosen). */
export function subCategoryOptions(placement: SubBannerInput['placement']): HeroCategoryOption[] {
  const section = subSectionOf(placement)
  if (!section) return []
  return ALL_COLLECTION_CONFIGS.filter((c) => Boolean(c.id) && c.type === section.productType).map((c) => ({
    value: c.slug,
    label: collectionName(c, 'en'),
    type: typeLabel(c.type),
    active: isCollectionActive(c.slug),
  }))
}

/** True when the category (slug) exists and belongs to the section's product type. */
export function subCategoryMatches(placement: SubBannerInput['placement'], slug: string): boolean {
  const section = subSectionOf(placement)
  return Boolean(section && slug && ALL_COLLECTION_CONFIGS.some((c) => c.slug === slug && Boolean(c.id) && c.type === section.productType))
}

/** Form values for an existing banner: its own placement and category (kept even if they no longer match, so nothing changes silently). */
export function subBannerValues(row: SubBannerView): SubBannerInput {
  const slug = row.banner.category?.slug ?? ''
  const section = subSectionOf(row.placement)
  return {
    placement: section ? section.placement : '',
    category: ALL_COLLECTION_CONFIGS.some((c) => c.slug === slug) ? slug : '',
    image: row.image,
  }
}

export function validateSubBanner(input: SubBannerInput): Partial<Record<keyof SubBannerInput, string>> {
  const errors: Partial<Record<keyof SubBannerInput, string>> = {}
  const section = subSectionOf(input.placement)
  if (!section) errors.placement = 'Choose the section: Home Jerseys, Home Shoes, Home Clothes, Jerseys page, Shoes page or Clothes page.'
  if (!input.category) errors.category = 'Choose the category this banner links to.'
  else if (section && !subCategoryMatches(input.placement, input.category)) {
    errors.category = `Choose a ${typeLabel(section.productType)} category for ${section.label}.`
  }
  if (!input.image && !input.imageFile) errors.image = 'Add a banner image.'
  return errors
}

function subFields(input: SubBannerInput): Record<string, unknown> {
  if (!subSectionOf(input.placement)) throw new Error('Choose the section this banner appears in.')
  return {
    kind: 'sub',
    placement: input.placement,
    categoryId: categoryIdOf(input.category),
  }
}

/** Creates an active banner in the selected section. */
export function createSubBanner(input: SubBannerInput): Promise<void> {
  return saveBanner(null, subFields(input), input.imageFile)
}

/** Updates a banner in its selected section, keeping its Active state (and its image unless replaced). */
export function updateSubBanner(row: SubBannerView, input: SubBannerInput): Promise<void> {
  return saveBanner(row.id, subFields(input), input.imageFile)
}

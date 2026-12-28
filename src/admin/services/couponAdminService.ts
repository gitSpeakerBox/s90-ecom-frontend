import { apiRequest } from '../../shared/api/client'
import { formatPrice } from '../../shared/utils/formatters'
import { ALL_COLLECTION_CONFIGS } from '../../shared/data/collections'
import { isCollectionActive } from '../../shared/services/collectionAvailability'
import { collectionName } from './collectionAdminService'

/**
 * Admin › Coupons, backed by the Coupon API (`/api/admin/coupons`, stored in
 * MongoDB). Every change is saved through the API first and the list is then
 * reloaded; nothing is kept only in the browser. Coupons have no image any
 * more; an image saved with an older coupon stays on its record untouched.
 *
 * Coupons created before Admin › Coupons existed are discount codes only (no
 * name or product type). They are listed with their code and are not announced
 * on the storefront until they are given a name and product type.
 */

export type CouponProductType = 'jersey' | 'shoe' | 'clothes'
export type CouponDiscountType = 'percentage' | 'fixed'
/**
 * Product type choice of the form: one type, Jerseys & Shoes ('both', as saved
 * before Clothes existed), or every product type ('all': Jerseys, Shoes and Clothes).
 */
export type CouponAudience = 'jersey' | 'shoe' | 'clothes' | 'both' | 'all'

/** A single-type audience (a category can be chosen). */
export const isSingleAudience = (a: CouponAudience | ''): a is CouponProductType => a === 'jersey' || a === 'shoe' || a === 'clothes'

const ALL_COUPON_TYPES: CouponProductType[] = ['jersey', 'shoe', 'clothes']

export interface ApiAdminCoupon {
  id: string
  code?: string
  name?: { en: string; ar: string }
  productTypes?: CouponProductType[]
  categoryId?: string | null
  category: { id: string; slug: string; name: { en: string; ar: string }; type: CouponProductType; isActive: boolean } | null
  discountType: CouponDiscountType
  value: number
  /** Minimum eligible order amount (QAR); null / unset = any order. */
  minSubtotal?: number | null
  /** Image saved with an older coupon (no longer uploaded). */
  image?: { url: string; publicId?: string }
  isActive: boolean
  createdAt?: string
  updatedAt?: string
  /** A customer's loyalty voucher: it can only be switched on or off. */
  reward?: {
    milestone: number
    customer: { name: string; email: string | null } | null
    status: 'available' | 'reserved' | 'redeemed' | 'expired' | 'unavailable'
  }
}

/** Smallest (and default) minimum eligible order amount of a flat discount, in QAR. */
export const FLAT_MIN_ORDER = 200

export const AUDIENCE_OPTIONS: { value: CouponAudience; label: string }[] = [
  { value: 'jersey', label: 'Jerseys' },
  { value: 'shoe', label: 'Shoes' },
  { value: 'clothes', label: 'Clothes' },
  { value: 'both', label: 'Jerseys & Shoes' },
  { value: 'all', label: 'All product types' },
]
export const DISCOUNT_TYPE_LABEL: Record<CouponDiscountType, string> = { percentage: 'Percentage (%)', fixed: 'Flat discount' }

const TYPE_LABEL: Record<CouponProductType, string> = { jersey: 'Jerseys', shoe: 'Shoes', clothes: 'Clothes' }

/**
 * The form choice for saved product types. Each combination is matched exactly;
 * a combination the form does not offer (e.g. Shoes & Clothes) shows no choice,
 * so it is never changed silently on save.
 */
export function audienceOf(types: CouponProductType[] | undefined): CouponAudience | '' {
  const set = new Set(types ?? [])
  if (set.size === 0) return ''
  if (ALL_COUPON_TYPES.every((t) => set.has(t))) return 'all'
  if (set.size === 2 && set.has('jersey') && set.has('shoe')) return 'both'
  if (set.size === 1) return [...set][0]
  return ''
}

export function typesOfAudience(audience: CouponAudience | ''): CouponProductType[] {
  switch (audience) {
    case 'all':
      return [...ALL_COUPON_TYPES]
    case 'both':
      return ['jersey', 'shoe']
    case 'jersey':
    case 'shoe':
    case 'clothes':
      return [audience]
    default:
      return []
  }
}

/** "Jerseys", "Shoes", "Clothes", "Jerseys & Shoes", … */
export const productTypesLabel = (types: CouponProductType[] | undefined) => (types ?? []).map((t) => TYPE_LABEL[t]).join(' & ')

export async function fetchAdminCoupons(): Promise<ApiAdminCoupon[]> {
  return (await apiRequest<{ data: ApiAdminCoupon[] }>('/api/admin/coupons', { scope: 'admin' })).data
}

/** Name shown in the Admin: English name, or the code of a code-only coupon. */
export const couponLabel = (c: ApiAdminCoupon) => c.name?.en || c.code || c.id

/** A promotion has what the storefront needs: a name and product type. */
export const isPromotion = (c: ApiAdminCoupon) => Boolean(c.name && c.productTypes?.length)

const qar = (amount: number) => formatPrice(amount, 'en', 'QAR')

/** "20%" or "QAR 50.00" (fixed amounts are stored in QAR; customers see their own currency). */
export function discountText(c: Pick<ApiAdminCoupon, 'discountType' | 'value'>): string {
  return c.discountType === 'percentage' ? `${c.value}%` : qar(c.value)
}

/** Saved minimum eligible order amount, e.g. "QAR 200.00" (amounts are stored in QAR); null when there is none. */
export function minimumAmountText(c: Pick<ApiAdminCoupon, 'minSubtotal'>): string | null {
  return c.minSubtotal ? qar(c.minSubtotal) : null
}

/* ───────────── Form ───────────── */

export interface CouponCategoryOption {
  /** MongoDB ID. */
  value: string
  label: string
  active: boolean
}

/** Categories of a single product type (Admin › Categories, loaded from MongoDB); none for Both. */
export function couponCategoryOptions(audience: CouponAudience | ''): CouponCategoryOption[] {
  if (!isSingleAudience(audience)) return []
  return ALL_COLLECTION_CONFIGS.filter((c) => c.id && c.type === audience).map((c) => ({
    value: c.id as string,
    label: collectionName(c, 'en'),
    active: isCollectionActive(c.slug),
  }))
}

/**
 * Form values. Percentage and flat amounts are kept apart, so switching the
 * coupon type and back keeps what was typed; only the selected type is saved.
 */
export interface CouponInput {
  nameEn: string
  nameAr: string
  /** Code customers can type at checkout (optional; letters, numbers, - or _). */
  code: string
  audience: CouponAudience | ''
  /** Category ID; '' = the whole product type. Only with Jerseys or Shoes. */
  categoryId: string
  discountType: CouponDiscountType
  /** Discount percentage, as typed. */
  percentValue: string
  /** Minimum eligible order amount for the percentage (optional), as typed. */
  percentMin: string
  /** Flat discount amount (QAR), as typed. */
  flatValue: string
  /** Minimum eligible order amount for the flat discount (QAR, at least 200), as typed. */
  flatMin: string
  isActive: boolean
}

export const COUPON_NAME_MAX = 160
const PRICE_MAX = 100_000
const ARABIC_LETTERS = /\p{Script=Arabic}/u
const MONEY = /^\d+(\.\d{1,2})?$/
/** Same rule as the API (saved upper-case). */
export const COUPON_CODE = /^[A-Za-z0-9_-]{3,40}$/

export function emptyCouponInput(): CouponInput {
  return {
    nameEn: '',
    nameAr: '',
    code: '',
    audience: '',
    categoryId: '',
    discountType: 'percentage',
    percentValue: '',
    percentMin: '',
    flatValue: '',
    flatMin: String(FLAT_MIN_ORDER),
    isActive: true,
  }
}

const amountText = (n: number | null | undefined) => (typeof n === 'number' && n > 0 ? String(n) : '')

/** Form values of a saved coupon. */
export function couponValues(c: ApiAdminCoupon): CouponInput {
  const audience = audienceOf(c.productTypes)
  const categoryKnown = c.categoryId && couponCategoryOptions(audience).some((x) => x.value === c.categoryId)
  const percentage = c.discountType === 'percentage'
  return {
    ...emptyCouponInput(),
    nameEn: c.name?.en ?? '',
    nameAr: c.name?.ar ?? '',
    code: c.code ?? '',
    audience,
    categoryId: categoryKnown ? (c.categoryId as string) : '',
    discountType: c.discountType,
    percentValue: percentage ? String(c.value) : '',
    percentMin: percentage ? amountText(c.minSubtotal) : '',
    flatValue: percentage ? '' : String(c.value),
    flatMin: percentage ? String(FLAT_MIN_ORDER) : amountText(c.minSubtotal) || String(FLAT_MIN_ORDER),
    isActive: c.isActive,
  }
}

function moneyError(raw: string, label: string): string | undefined {
  if (!MONEY.test(raw)) return Number.isFinite(Number(raw)) ? `${label}: use at most 2 decimals.` : `${label}: enter a number.`
  if (Number(raw) > PRICE_MAX) return `${label}: enter ${PRICE_MAX.toLocaleString('en')} or less.`
  return undefined
}

export function validateCoupon(input: CouponInput): Partial<Record<keyof CouponInput, string>> {
  const errors: Partial<Record<keyof CouponInput, string>> = {}
  const en = input.nameEn.trim()
  const ar = input.nameAr.trim()
  if (!en) errors.nameEn = 'Enter the English name.'
  else if (en.length > COUPON_NAME_MAX) errors.nameEn = `Use ${COUPON_NAME_MAX} characters or fewer.`
  if (!ar) errors.nameAr = 'Enter the Arabic name.'
  else if (ar.length > COUPON_NAME_MAX) errors.nameAr = `Use ${COUPON_NAME_MAX} characters or fewer.`
  else if (!ARABIC_LETTERS.test(ar)) errors.nameAr = 'Use Arabic characters for the Arabic name.'
  const code = input.code.trim()
  if (code && !COUPON_CODE.test(code)) errors.code = 'Use 3–40 letters, numbers, - or _ (no spaces).'
  if (!input.audience) errors.audience = 'Choose the product type(s).'
  else if (input.categoryId && !couponCategoryOptions(input.audience).some((o) => o.value === input.categoryId)) {
    errors.categoryId = 'Choose a category of this product type.'
  }

  if (input.discountType === 'percentage') {
    const raw = input.percentValue.trim()
    if (!raw) errors.percentValue = 'Enter the discount percentage.'
    else if (!/^\d+(\.\d{1,2})?$/.test(raw)) errors.percentValue = 'Enter a number with at most 2 decimals.'
    else if (Number(raw) <= 0) errors.percentValue = 'The percentage must be greater than 0.'
    else if (Number(raw) > 100) errors.percentValue = 'A percentage cannot be more than 100.'
    const min = input.percentMin.trim()
    if (min) errors.percentMin = moneyError(min, 'Minimum order amount')
  } else {
    const raw = input.flatValue.trim()
    const min = input.flatMin.trim()
    if (!raw) errors.flatValue = 'Enter the discount amount.'
    else errors.flatValue = moneyError(raw, 'Discount amount') ?? (Number(raw) <= 0 ? 'The discount amount must be greater than 0.' : undefined)
    if (!min) errors.flatMin = 'Enter the minimum eligible order amount.'
    else errors.flatMin = moneyError(min, 'Minimum order amount') ?? (Number(min) < FLAT_MIN_ORDER ? `The minimum order amount must be at least QAR ${FLAT_MIN_ORDER}.` : undefined)
    if (!errors.flatValue && !errors.flatMin && Number(raw) > Number(min)) errors.flatValue = 'The discount cannot be more than the minimum order amount.'
  }
  for (const key of Object.keys(errors) as (keyof CouponInput)[]) if (!errors[key]) delete errors[key]
  return errors
}

function couponFields(input: CouponInput): Record<string, unknown> {
  const percentage = input.discountType === 'percentage'
  const min = percentage ? input.percentMin.trim() : input.flatMin.trim()
  return {
    name: { en: input.nameEn.trim(), ar: input.nameAr.trim() },
    // Optional checkout code; null removes it.
    code: input.code.trim() ? input.code.trim().toUpperCase() : null,
    productTypes: typesOfAudience(input.audience),
    // A category only with a single product type.
    categoryId: isSingleAudience(input.audience) && input.categoryId ? input.categoryId : null,
    discountType: input.discountType,
    value: Number((percentage ? input.percentValue : input.flatValue).trim()),
    // Saved separately from the discount; cleared when a percentage has no minimum.
    minSubtotal: min && Number(min) > 0 ? Number(min) : null,
    isActive: input.isActive,
  }
}

/** Creates a coupon (saved in MongoDB). */
export async function createCoupon(input: CouponInput): Promise<ApiAdminCoupon> {
  return (await apiRequest<{ data: ApiAdminCoupon }>('/api/admin/coupons', { method: 'POST', body: couponFields(input), scope: 'admin' })).data
}

/** Updates a coupon (an image saved earlier is kept as it is). */
export async function updateCoupon(id: string, input: CouponInput): Promise<ApiAdminCoupon> {
  return (
    await apiRequest<{ data: ApiAdminCoupon }>(`/api/admin/coupons/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: couponFields(input),
      scope: 'admin',
    })
  ).data
}

export async function setCouponActive(id: string, isActive: boolean): Promise<void> {
  await apiRequest(`/api/admin/coupons/${encodeURIComponent(id)}`, { method: 'PATCH', body: { isActive }, scope: 'admin' })
}

export async function deleteCoupon(id: string): Promise<void> {
  await apiRequest<void>(`/api/admin/coupons/${encodeURIComponent(id)}`, { method: 'DELETE', scope: 'admin' })
}

import { apiRequest } from '../../shared/api/client'
import { PRODUCT_TYPES, type ProductType } from '../../shared/types/product'
import { REELS_PER_PRODUCT_PAGE, type Reel } from '../../shared/types/reel'

/**
 * Admin › Reels Management. An item is a category (a product type) and one
 * uploaded image or video; every change is saved through the API
 * (`/api/admin/reels`, file in Cloudinary) before the page shows it as done.
 */

/** Category options: the product types, labelled as in the storefront menu. */
export const REEL_CATEGORY_LABEL: Record<ProductType, string> = {
  jersey: 'Jerseys',
  shoe: 'Shoes',
  clothes: 'Clothes',
}
export const REEL_CATEGORIES: readonly ProductType[] = PRODUCT_TYPES

/** Accepted files (the server re-checks the real type from the file's bytes). */
export const REEL_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
export const REEL_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime']
export const REEL_ACCEPT = [...REEL_IMAGE_TYPES, ...REEL_VIDEO_TYPES].join(',')
export const REEL_IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const REEL_VIDEO_MAX_BYTES = 50 * 1024 * 1024
/** Files chosen in one go (each is uploaded as its own media item). */
export const REEL_FILES_MAX = 20

/** The file's kind from its declared type (the server checks the bytes). */
export function fileMediaType(file: File): 'image' | 'video' | null {
  if (REEL_IMAGE_TYPES.includes(file.type)) return 'image'
  if (REEL_VIDEO_TYPES.includes(file.type)) return 'video'
  return null
}

/** Problem with a chosen file, or null. */
export function fileProblem(file: File): string | null {
  const type = fileMediaType(file)
  if (!type) return 'Use a JPG, PNG, WebP or AVIF image, or an MP4, WebM or MOV video.'
  if (type === 'image' && file.size > REEL_IMAGE_MAX_BYTES) return 'Images must be 5 MB or smaller.'
  if (type === 'video' && file.size > REEL_VIDEO_MAX_BYTES) return 'Videos must be 50 MB or smaller.'
  return null
}

/**
 * IDs of the items a product page shows: per category, the newest active
 * ones, one row (the same rule as `GET /api/reels`; the list is newest first).
 */
export function shownOnProductPages(reels: readonly Reel[]): Set<string> {
  const shown = new Set<string>()
  const counts = new Map<ProductType, number>()
  for (const r of reels) {
    if (!r.isActive || !r.category) continue
    const n = counts.get(r.category) ?? 0
    if (n < REELS_PER_PRODUCT_PAGE) shown.add(r.id)
    counts.set(r.category, n + 1)
  }
  return shown
}

/** JSON, or multipart (fields in `data` + the `media` file) when a file is uploaded. */
function bodyOf(fields: Record<string, unknown>, file?: File): FormData | Record<string, unknown> {
  if (!file) return fields
  const form = new FormData()
  form.append('data', JSON.stringify(fields))
  form.append('media', file)
  return form
}

export async function listAdminReels(): Promise<Reel[]> {
  const res = await apiRequest<{ data: Reel[] }>('/api/admin/reels', { scope: 'admin' })
  return res.data
}

/** One media item: a category and one image or video (active right away). */
export async function createAdminReel(category: ProductType, file: File): Promise<Reel> {
  const res = await apiRequest<{ data: Reel }>('/api/admin/reels', { method: 'POST', body: bodyOf({ category }, file), scope: 'admin' })
  return res.data
}

/** New category and/or a replacement file. */
export async function updateAdminReel(id: string, category: ProductType, file?: File): Promise<Reel> {
  const res = await apiRequest<{ data: Reel }>(`/api/admin/reels/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: bodyOf({ category }, file),
    scope: 'admin',
  })
  return res.data
}

export async function setAdminReelActive(id: string, isActive: boolean): Promise<Reel> {
  const res = await apiRequest<{ data: Reel }>(`/api/admin/reels/${encodeURIComponent(id)}`, { method: 'PATCH', body: { isActive }, scope: 'admin' })
  return res.data
}

export async function deleteAdminReel(id: string): Promise<void> {
  await apiRequest<void>(`/api/admin/reels/${encodeURIComponent(id)}`, { method: 'DELETE', scope: 'admin' })
}

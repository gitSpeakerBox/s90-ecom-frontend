import { apiRequest } from '../../shared/api/client'
import type { CartSelection } from './cartPricingService'

/**
 * The signed-in customer's cart, saved on the server (`/api/cart`, cookie
 * session + CSRF): the same cart on every browser and device. The server
 * takes the owner from the session only. Prices sent are the price shown, for
 * display; quotes and orders are always priced by the server.
 */

/** A cart line as the server stores it. */
export interface ServerCartLine {
  productSlug: string
  productId?: string
  size: string
  quantity: number
  selection?: CartSelection
  options?: string[]
  price: number
  name?: string
  image?: string
  brandOrTeam?: string
  addedAt: number
}

/** Identifies a line: product, size and option notes. */
export interface CartLineRef {
  productSlug: string
  size?: string | number
  options?: string[]
}

export interface NewCartLine extends CartLineRef {
  productId?: string
  selection?: CartSelection
  quantity: number
  price: number
  name?: string
  image?: string
  brandOrTeam?: string
  addedAt?: number
}

type CartResponse = { data: { items: ServerCartLine[] } }

const ref = (line: CartLineRef) => ({ productSlug: line.productSlug, size: String(line.size ?? ''), options: line.options ?? [] })

export async function fetchCart(): Promise<ServerCartLine[]> {
  return (await apiRequest<CartResponse>('/api/cart')).data.items
}

export async function addCartLine(line: NewCartLine): Promise<ServerCartLine[]> {
  const body = {
    ...ref(line),
    ...(line.productId ? { productId: line.productId } : {}),
    ...(line.selection ? { selection: line.selection } : {}),
    quantity: line.quantity,
    price: line.price,
    ...(line.name ? { name: line.name } : {}),
    ...(line.image ? { image: line.image } : {}),
    ...(line.brandOrTeam ? { brandOrTeam: line.brandOrTeam } : {}),
    ...(line.addedAt ? { addedAt: line.addedAt } : {}),
  }
  return (await apiRequest<CartResponse>('/api/cart/items', { method: 'POST', body })).data.items
}

/** Sets a line's quantity; 0 removes the line. */
export async function setCartLineQuantity(line: CartLineRef, quantity: number): Promise<ServerCartLine[]> {
  return (await apiRequest<CartResponse>('/api/cart/items', { method: 'PATCH', body: { ...ref(line), quantity } })).data.items
}

export async function clearServerCart(): Promise<ServerCartLine[]> {
  return (await apiRequest<CartResponse>('/api/cart', { method: 'DELETE' })).data.items
}

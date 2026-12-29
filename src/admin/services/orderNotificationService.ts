import type { Order } from '../../shared/types/order'
import { LOADED_ORDERS } from '../../shared/data/orders'
import { listNewOrders } from './orderAdminService'
import { fetchReportOrders, toOrders } from './orderReportService'
import { apiRequest } from '../../shared/api/client'
import type { ApiCustomerOrder } from '../../shared/services/orderMapping'

/**
 * New-order notifications with per-order read/unread tracking.
 *
 * - "New" orders come from orderAdminService.listNewOrders() (status
 *   Processing — there is no unread flag in the order data).
 * - Read state is tracked by ORDER ID in a separate set, so marking an order
 *   as read never touches the order record, its payment or fulfilment status.
 * - The set is persisted in localStorage under an admin-only key (not used by
 *   the storefront), so read orders stay read after a page reload.
 *
 * Backend integration: replace the two storage functions below (and keep
 * listUnreadOrders / markOrdersRead as the interface) once an API exists.
 *
 * Which orders can be new: every Processing order placed since this browser's
 * starting point (see loadNewOrderNotifications), loaded from the server over
 * the whole order history, so a new order is never missed because it is not
 * among the newest 500.
 */

const STORAGE_KEY = 's90_admin_read_order_ids'

function loadReadIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [])
  } catch {
    return new Set()
  }
}

function saveReadIds(ids: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(ids)))
  } catch {
    // Storage unavailable (private mode / quota): read state stays in memory.
  }
}

const readIds = loadReadIds()

/** This browser's starting point for new-order notifications: an ISO time, '' for "all orders". */
const SINCE_KEY = 's90_admin_new_orders_since'
let memorySince: string | null = null
/** The lookup in progress, shared by loads that overlap (one request). */
let pendingSince: Promise<string> | null = null

/**
 * The first time notifications load in a browser, they start where the old
 * order list ended: at the 500th newest order (the oldest one the Admin used
 * to load), or with every order when there are fewer. Older orders were never
 * shown as new and do not become new now; every order placed after the
 * starting point can be.
 */
async function newOrdersSince(background: boolean): Promise<string> {
  let stored: string | null = memorySince
  try {
    stored = localStorage.getItem(SINCE_KEY) ?? stored
  } catch {
    // Storage unavailable: kept in memory for this visit.
  }
  if (stored !== null) return stored
  pendingSince ??= fetchReportOrders({ range: null }, { page: 500, limit: 1, sort: 'date', dir: 'desc', background })
    .then((page) => {
      const since = page.orders[0]?.createdAt ?? ''
      memorySince = since
      try {
        localStorage.setItem(SINCE_KEY, since)
      } catch {
        // See above.
      }
      return since
    })
    .finally(() => {
      pendingSince = null
    })
  return pendingSince
}

/** New orders already downloaded, by order number, with the version of each. */
const held = new Map<string, { updatedAt: string; order: Order }>()
const DETAILS_PER_REQUEST = 100

/**
 * Loads the orders that can be new — every Processing order placed since the
 * starting point, over the whole order history — into the order store the
 * badges read. GET /api/admin/orders/new answers their numbers; only orders not
 * held yet, or changed since, are then downloaded. A load that is not a timed
 * check downloads them all again. Rejects on failure; the orders already loaded
 * are then kept.
 * `background` marks a timed check, which does not extend the session.
 */
export async function loadNewOrderNotifications({ background = false } = {}): Promise<void> {
  const since = await newOrdersSince(background)
  // A timed check is not user activity: it must not keep the Admin session alive.
  const flags = background ? { headers: { 'X-Background-Request': '1' } } : {}
  const { data: current } = await apiRequest<{ data: { orderNumber: string; updatedAt: string }[] }>('/api/admin/orders/new', {
    scope: 'admin',
    query: { since: since ? new Date(since).toISOString() : undefined },
    ...flags,
  })
  const wanted = current.filter((o) => !background || held.get(o.orderNumber)?.updatedAt !== o.updatedAt)
  const versions = new Map(wanted.map((o) => [o.orderNumber, o.updatedAt]))
  for (let i = 0; i < wanted.length; i += DETAILS_PER_REQUEST) {
    const res = await apiRequest<{ data: ApiCustomerOrder[] }>('/api/admin/orders/new/details', {
      scope: 'admin',
      query: { numbers: wanted.slice(i, i + DETAILS_PER_REQUEST).map((o) => o.orderNumber).join(',') },
      ...flags,
    })
    for (const order of toOrders(res.data)) held.set(order.id, { updatedAt: versions.get(order.id) ?? '', order })
  }
  const listed = new Set(current.map((o) => o.orderNumber))
  for (const number of held.keys()) if (!listed.has(number)) held.delete(number)
  LOADED_ORDERS.splice(0, LOADED_ORDERS.length, ...current.flatMap((o) => held.get(o.orderNumber)?.order ?? []))
}

/** New orders the admin has not seen yet (de-duplicated by order ID). */
export function listUnreadOrders(): Order[] {
  return listNewOrders().filter((o) => !readIds.has(o.id))
}

/**
 * Marks the given orders as read. Returns true when anything changed, so
 * callers only trigger a re-render when needed.
 */
export function markOrdersRead(orderIds: string[]): boolean {
  let changed = false
  for (const id of orderIds) {
    if (!readIds.has(id)) {
      readIds.add(id)
      changed = true
    }
  }
  if (changed) saveReadIds(readIds)
  return changed
}

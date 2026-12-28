import type { Order } from '../../shared/types/order'
import { LOADED_ORDERS } from '../../shared/data/orders'
import { listNewOrders, NEW_ORDER_STATUS } from './orderAdminService'
import { fetchAllReportOrders, fetchReportOrders } from './orderReportService'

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

/**
 * Loads the orders that can be new — every Processing order placed since the
 * starting point, from the whole order history (GET /api/admin/reports/orders,
 * page by page) — into the order store the badges read. Rejects on failure;
 * the orders already loaded are then kept.
 * `background` marks a timed check, which does not extend the session.
 */
export async function loadNewOrderNotifications({ background = false } = {}): Promise<void> {
  const since = await newOrdersSince(background)
  const sinceTime = since ? new Date(since).getTime() : 0
  // The server filters by calendar day; a day earlier covers any time zone, the exact time is checked below.
  const start = new Date(sinceTime - 24 * 60 * 60 * 1000)
  const orders = await fetchAllReportOrders({ range: since ? { start, end: new Date(Date.now() + 24 * 60 * 60 * 1000) } : null, status: NEW_ORDER_STATUS }, 'date', 'desc', background)
  const candidates = orders.filter((o) => !o.createdAt || new Date(o.createdAt).getTime() >= sinceTime)
  LOADED_ORDERS.splice(0, LOADED_ORDERS.length, ...candidates)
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

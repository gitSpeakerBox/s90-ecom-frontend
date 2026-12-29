import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { errorMessage } from '../../shared/api/client'
import { fetchAdminProducts } from '../services/productAdminService'
import { loadAdminCategories } from '../../shared/services/categoryService'
import { loadAdminBanners } from '../services/bannerAdminService'
import { loadShippingSettings } from '../../shared/services/shippingService'
import { loadAdminBadges } from '../../shared/services/badgeService'
import { loadNewOrderNotifications } from '../services/orderNotificationService'
import { listNewOrders } from '../services/orderAdminService'
import { forgetReused } from '../services/reuse'

/** New-order check: every 30 s while the tab is visible, every 60 s while it is hidden. */
const POLL_VISIBLE_MS = 30_000
const POLL_HIDDEN_MS = 60_000

const newOrderKey = () => listNewOrders().map((o) => o.id).join()

/**
 * Categories first (products show their category names), then products. A
 * category failure is reported, but products still load. `loadOrders` runs
 * after products and reports its own result (it never rejects).
 */
async function loadCatalog(loadOrders: () => Promise<void>): Promise<void> {
  // Badges (Admin › Badges) are offered by the product form and resolve the products' badgeIds.
  const [categories] = await Promise.all([
    loadAdminCategories().then(
      () => null,
      (err: unknown) => err
    ),
    loadAdminBadges().catch(() => {
      // Admin › Badges shows its own load error; products still load.
    }),
  ])
  // Banners show their category names, so they load after categories too; a banner failure does not block products.
  // Shipping charges are used by Admin › Orders › Manual Order totals.
  void loadShippingSettings().catch(() => {})
  const [products, banners] = await Promise.allSettled([fetchAdminProducts(), loadAdminBanners()])
  // New-order notifications (after products: order lines link to their product pages).
  // They load even when products fail; a failure keeps the orders already loaded
  // and is reported in ordersError. Order lists and reports load their own pages.
  await loadOrders()
  if (products.status === 'rejected') throw products.reason
  if (categories) throw categories
  if (banners.status === 'rejected') throw banners.reason
}

/**
 * Admin data context.
 *
 * Products and categories are loaded from and persisted to the backend
 * (`/api/admin/products`, `/api/admin/categories`).
 * Other admin sections whose backend APIs are not implemented yet continue to
 * use `commit()` until their endpoints are ready.
 */

export type NoticeTone = 'success' | 'error'

interface Notice {
  id: number
  message: string
  tone: NoticeTone
}

interface AdminDataContextValue {
  revision: number
  commit: (mutation: () => void, message?: string) => void
  /** Bumped whenever orders change (status, payment, new manual order, refresh): order lists and reports load again. */
  ordersRevision: number
  /** After saving an order change: re-renders, reloads order lists and reports, and shows the message. */
  commitOrders: (message?: string) => void
  notify: (message: string, tone?: NoticeTone) => void
  notice: Notice | null
  dismissNotice: () => void
  productsLoading: boolean
  productsError: string | null
  refreshProducts: () => Promise<void>
  /** True while the new-order notifications are being (re)loaded from the backend. */
  ordersLoading: boolean
  /** Why the last notification load failed (null once a load succeeds). */
  ordersError: string | null
  /** True once the notifications have loaded successfully at least once. */
  ordersLoaded: boolean
  /** Loads the notifications again and reloads order lists and reports; never rejects. */
  refreshOrders: () => Promise<void>
}

const AdminDataContext = createContext<AdminDataContextValue | null>(null)

export function AdminDataProvider({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0)
  const [ordersRevision, setOrdersRevision] = useState(0)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [productsLoading, setProductsLoading] = useState(true)
  const [productsError, setProductsError] = useState<string | null>(null)
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [ordersError, setOrdersError] = useState<string | null>(null)
  const [ordersLoaded, setOrdersLoaded] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const fetchSeq = useRef(0)
  const ordersSeq = useRef(0)

  const notify = useCallback((message: string, tone: NoticeTone = 'success') => {
    setNotice({ id: Date.now(), message, tone })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setNotice(null), tone === 'error' ? 5000 : 3600)
  }, [])

  const commit = useCallback(
    (mutation: () => void, message?: string) => {
      mutation()
      setRevision((r) => r + 1)
      if (message) notify(message, 'success')
    },
    [notify]
  )

  const commitOrders = useCallback(
    (message?: string) => {
      forgetReused()
      setRevision((r) => r + 1)
      setOrdersRevision((r) => r + 1)
      if (message) notify(message, 'success')
    },
    [notify]
  )

  /**
   * Loads the orders; only the latest load updates the state. A failure keeps
   * the orders already loaded and is reported in ordersError. Callers set the
   * loading state first (the first load starts from "loading, no error").
   */
  const loadOrders = useCallback(async () => {
    const seq = ++ordersSeq.current
    try {
      await loadNewOrderNotifications()
      if (seq === ordersSeq.current) {
        setOrdersError(null)
        setOrdersLoaded(true)
      }
    } catch (err) {
      if (seq === ordersSeq.current) setOrdersError(errorMessage(err))
    } finally {
      if (seq === ordersSeq.current) setOrdersLoading(false)
    }
  }, [])

  const markOrdersLoading = useCallback(() => {
    setOrdersLoading(true)
    setOrdersError(null)
  }, [])

  const refreshOrders = useCallback(async () => {
    markOrdersLoading()
    await loadOrders()
    forgetReused()
    setRevision((r) => r + 1)
    setOrdersRevision((r) => r + 1)
  }, [loadOrders, markOrdersLoading])

  const refreshProducts = useCallback(async () => {
    const seq = ++fetchSeq.current
    setProductsLoading(true)
    setProductsError(null)
    markOrdersLoading()
    try {
      await loadCatalog(loadOrders)
      if (seq === fetchSeq.current) {
        setRevision((r) => r + 1)
      }
    } catch (err) {
      if (seq === fetchSeq.current) {
        setProductsError(errorMessage(err))
        // The orders may have loaded even though the catalog failed.
        setRevision((r) => r + 1)
      }
      throw err
    } finally {
      if (seq === fetchSeq.current) {
        setProductsLoading(false)
      }
    }
  }, [loadOrders, markOrdersLoading])

  useEffect(() => {
    const seq = ++fetchSeq.current
    loadCatalog(loadOrders)
      .then(() => {
        if (seq === fetchSeq.current) {
          setRevision((r) => r + 1)
        }
      })
      .catch((err: unknown) => {
        if (seq === fetchSeq.current) {
          setProductsError(errorMessage(err))
          setRevision((r) => r + 1)
        }
      })
      .finally(() => {
        if (seq === fetchSeq.current) {
          setProductsLoading(false)
        }
      })
  }, [loadOrders])

  // Keeps the notifications current through the same loader as above (one timer,
  // one request at a time). A failed check keeps the orders already shown.
  useEffect(() => {
    let stopped = false
    let busy = false
    let next: ReturnType<typeof setTimeout> | undefined

    const schedule = () => {
      clearTimeout(next)
      if (!stopped) next = setTimeout(check, document.visibilityState === 'visible' ? POLL_VISIBLE_MS : POLL_HIDDEN_MS)
    }
    const check = async () => {
      if (busy) return
      busy = true
      clearTimeout(next)
      const before = newOrderKey()
      try {
        await loadNewOrderNotifications({ background: true })
        if (stopped) return
        setOrdersError(null)
        setOrdersLoaded(true)
        // Re-render only when the set of new orders changed.
        if (newOrderKey() !== before) {
          forgetReused()
          setRevision((r) => r + 1)
        }
      } catch (err) {
        if (!stopped) setOrdersError(errorMessage(err))
      } finally {
        busy = false
        schedule()
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void check()
      else schedule()
    }

    schedule()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stopped = true
      clearTimeout(next)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const dismissNotice = useCallback(() => setNotice(null), [])

  useEffect(() => () => clearTimeout(timer.current), [])

  const value = useMemo(
    () => ({
      revision,
      commit,
      ordersRevision,
      commitOrders,
      notify,
      notice,
      dismissNotice,
      productsLoading,
      productsError,
      refreshProducts,
      ordersLoading,
      ordersError,
      ordersLoaded,
      refreshOrders,
    }),
    [revision, commit, ordersRevision, commitOrders, notify, notice, dismissNotice, productsLoading, productsError, refreshProducts, ordersLoading, ordersError, ordersLoaded, refreshOrders]
  )
  return <AdminDataContext.Provider value={value}>{children}</AdminDataContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export function useAdminData(): AdminDataContextValue {
  const ctx = useContext(AdminDataContext)
  if (!ctx) throw new Error('useAdminData must be used inside <AdminDataProvider>')
  return ctx
}

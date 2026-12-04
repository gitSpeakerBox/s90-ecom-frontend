import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { errorMessage } from '../../shared/api/client'
import { fetchAdminProducts } from '../services/productAdminService'
import { loadAdminCategories } from '../../shared/services/categoryService'
import { loadAdminBanners } from '../services/bannerAdminService'
import { loadShippingSettings } from '../../shared/services/shippingService'
import { loadAdminBadges } from '../../shared/services/badgeService'
import { loadAdminOrders } from '../services/orderAdminService'

/**
 * Categories first (products show their category names), then products. A
 * category failure is reported, but products still load.
 */
async function loadCatalog(): Promise<void> {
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
  const [, banners] = await Promise.allSettled([fetchAdminProducts(), loadAdminBanners()]).then((r) => {
    if (r[0].status === 'rejected') throw r[0].reason
    return r
  })
  // Orders saved in MongoDB (after products: order lines link to their product pages).
  // A failure leaves the Orders list as it was and does not block the catalog.
  await loadAdminOrders().catch(() => {})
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
  notify: (message: string, tone?: NoticeTone) => void
  notice: Notice | null
  dismissNotice: () => void
  productsLoading: boolean
  productsError: string | null
  refreshProducts: () => Promise<void>
}

const AdminDataContext = createContext<AdminDataContextValue | null>(null)

export function AdminDataProvider({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [productsLoading, setProductsLoading] = useState(true)
  const [productsError, setProductsError] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const fetchSeq = useRef(0)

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

  const refreshProducts = useCallback(async () => {
    const seq = ++fetchSeq.current
    setProductsLoading(true)
    setProductsError(null)
    try {
      await loadCatalog()
      if (seq === fetchSeq.current) {
        setRevision((r) => r + 1)
      }
    } catch (err) {
      if (seq === fetchSeq.current) {
        setProductsError(errorMessage(err))
      }
      throw err
    } finally {
      if (seq === fetchSeq.current) {
        setProductsLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    const seq = ++fetchSeq.current
    loadCatalog()
      .then(() => {
        if (seq === fetchSeq.current) {
          setRevision((r) => r + 1)
        }
      })
      .catch((err: unknown) => {
        if (seq === fetchSeq.current) {
          setProductsError(errorMessage(err))
        }
      })
      .finally(() => {
        if (seq === fetchSeq.current) {
          setProductsLoading(false)
        }
      })
  }, [])

  const dismissNotice = useCallback(() => setNotice(null), [])

  useEffect(() => () => clearTimeout(timer.current), [])

  const value = useMemo(
    () => ({
      revision,
      commit,
      notify,
      notice,
      dismissNotice,
      productsLoading,
      productsError,
      refreshProducts,
    }),
    [revision, commit, notify, notice, dismissNotice, productsLoading, productsError, refreshProducts]
  )
  return <AdminDataContext.Provider value={value}>{children}</AdminDataContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export function useAdminData(): AdminDataContextValue {
  const ctx = useContext(AdminDataContext)
  if (!ctx) throw new Error('useAdminData must be used inside <AdminDataProvider>')
  return ctx
}

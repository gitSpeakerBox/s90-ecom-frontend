/* oxlint-disable react/only-export-components */
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import {
  ensureStorefrontProducts,
  findProductBySlug,
  getProductLookupVersion,
  isStorefrontProductLookupFailed,
  isStorefrontProductMissing,
  isStorefrontProductPending,
  subscribeProductLookups,
} from '../services/productService'
import {
  getProductAvailabilityVersion,
  subscribeProductAvailability,
} from '../../shared/services/productAvailability'
import { useToast } from './ToastContext'
import { useProductRefreshSignal } from '../hooks/useProductRefreshSignal'

export interface WishlistContextType {
  /** Saved products that can be shown now. */
  items: string[]
  /** Saved products the store does not offer at the moment (kept until the customer removes them). */
  unavailableItems: string[]
  /** Last known name of a saved product, when this browser has seen it. */
  savedName: (slug: string) => { en: string; ar: string } | undefined
  wishlistCount: number
  isInWishlist: (slug: string) => boolean
  addToWishlist: (slug: string, index?: number) => void
  removeFromWishlist: (slug: string) => void
  toggleWishlist: (slug: string) => void
  clearWishlist: () => void
  removeEntry: (slug: string) => void
  /** True while saved entries are still being loaded from the server. */
  isLoading: boolean
  /** True when some saved entries could not be loaded (offline / server error). */
  loadFailed: boolean
  /** Requests the entries that could not be loaded again. */
  retryLoad: () => void
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined)

export const STORAGE_KEY_WISHLIST = 's90_wishlist_items'
/** Names of saved products, so an unavailable one can still be recognised. */
const STORAGE_KEY_WISHLIST_NAMES = 's90_wishlist_names'

type SavedNames = Record<string, { en: string; ar: string }>

function readSavedNames(): SavedNames {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY_WISHLIST_NAMES) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as SavedNames) : {}
  } catch {
    return {}
  }
}

export const WishlistProvider = ({ children }: { children: ReactNode }) => {
  const { showToast } = useToast()

  const [items, setItems] = useState<string[]>(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = localStorage.getItem(STORAGE_KEY_WISHLIST)
        if (saved) {
          const parsed: unknown = JSON.parse(saved)
          if (Array.isArray(parsed)) {
            const slugs: string[] = parsed
              .map((item: unknown) => {
                if (typeof item === 'string') return item
                if (item && typeof item === 'object' && 'slug' in item) {
                  return String((item as { slug: string }).slug)
                }
                return ''
              })
              .filter(Boolean)
            return slugs
          }
        }
      }
    } catch {
      // localStorage unavailable (e.g. incognito)
    }
    return []
  })

  // Persist items to localStorage whenever they change
  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_WISHLIST, JSON.stringify(items))
      }
    } catch {
      // ignore
    }
  }, [items])

  const isInWishlist = useCallback(
    (slug: string): boolean => items.includes(slug),
    [items]
  )

  const addToWishlist = useCallback(
    (slug: string, index?: number) => {
      if (!slug) return
      if (items.includes(slug)) return
      setItems((prev) => {
        if (prev.includes(slug)) return prev
        if (index !== undefined && index >= 0 && index <= prev.length) {
          const next = [...prev]
          next.splice(index, 0, slug)
          return next
        }
        return [slug, ...prev]
      })
      showToast('toast.wishlistAdded')
    },
    [items, showToast]
  )

  const removeFromWishlist = useCallback(
    (slug: string) => {
      if (!slug) return
      if (!items.includes(slug)) return
      setItems((prev) => prev.filter((s) => s !== slug))
      showToast('toast.wishlistRemoved')
    },
    [items, showToast]
  )

  const removeEntry = useCallback((slug: string) => {
    setItems((prev) => prev.filter((s) => s !== slug))
  }, [])

  const toggleWishlist = useCallback(
    (slug: string) => {
      if (!slug) return
      if (items.includes(slug)) {
        setItems((prev) => prev.filter((s) => s !== slug))
        showToast('toast.wishlistRemoved')
      } else {
        setItems((prev) => [slug, ...prev])
        showToast('toast.wishlistAdded')
      }
    },
    [items, showToast]
  )

  const clearWishlist = useCallback(() => {
    setItems([])
  }, [])

  // Load the saved products by slug (new and stale ones only). Entries are never
  // removed here: a product that is not offered now (draft, blocked) is listed as
  // unavailable and returns when it is offered again.
  const [retryNonce, setRetryNonce] = useState(0)
  const itemsKey = items.join('\n')
  const refreshSignal = useProductRefreshSignal()
  useEffect(() => {
    if (itemsKey) void ensureStorefrontProducts(itemsKey.split('\n'))
  }, [itemsKey, retryNonce, refreshSignal])
  const retryLoad = useCallback(() => setRetryNonce((n) => n + 1), [])

  // Hide entries for products the admin has blocked (re-renders on change).
  useSyncExternalStore(subscribeProductAvailability, getProductAvailabilityVersion)
  useSyncExternalStore(subscribeProductLookups, getProductLookupVersion)
  const visibleItems = items.filter((slug) => !isStorefrontProductMissing(slug) && Boolean(findProductBySlug(slug)))
  const unavailableItems = items.filter((slug) => isStorefrontProductMissing(slug))

  // Remember the names while the products are offered (forget removed entries).
  const [savedNames] = useState<SavedNames>(readSavedNames)
  const namesNow: SavedNames = {}
  for (const slug of items) {
    const product = findProductBySlug(slug)
    const name = product ? { en: product.name, ar: product.nameAr || product.name } : savedNames[slug]
    if (name) namesNow[slug] = name
  }
  const namesKey = JSON.stringify(namesNow)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_WISHLIST_NAMES, namesKey)
    } catch {
      // ignore
    }
  }, [namesKey])
  const isLoading = items.some((slug) => isStorefrontProductPending(slug))
  const loadFailed = items.some((slug) => isStorefrontProductLookupFailed(slug))

  return (
    <WishlistContext.Provider
      value={{
        items: visibleItems,
        unavailableItems,
        savedName: (slug: string) => namesNow[slug],
        wishlistCount: visibleItems.length + unavailableItems.length,
        isInWishlist,
        addToWishlist,
        removeFromWishlist,
        toggleWishlist,
        clearWishlist,
        removeEntry,
        isLoading,
        loadFailed,
        retryLoad,
      }}
    >
      {children}
    </WishlistContext.Provider>
  )
}

export const useWishlist = (): WishlistContextType => {
  const context = useContext(WishlistContext)
  if (!context) {
    throw new Error('useWishlist must be used within a WishlistProvider')
  }
  return context
}


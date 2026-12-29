/* oxlint-disable react/only-export-components */
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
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
import { useAuth } from './AuthContext'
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

/*
 * The wishlist is kept in this browser: one list for guests, and one per
 * customer account, so another person signing in here never sees it.
 */
export const STORAGE_KEY_WISHLIST = 's90_wishlist_items'
/** Names of saved products, so an unavailable one can still be recognised. */
const STORAGE_KEY_WISHLIST_NAMES = 's90_wishlist_names'
/**
 * Set at the first sign-in since lists became per account. Until then every
 * visitor saved to the guest key, so that first account takes over that list.
 */
const STORAGE_KEY_WISHLIST_SPLIT = 's90_wishlist_split'
const GUEST = 'guest'

const keyFor = (base: string, owner: string) => (owner === GUEST ? base : `${base}:${owner}`)

type SavedNames = Record<string, { en: string; ar: string }>

interface Saved {
  /** A customer's id, 'guest', or null while the session is being restored. */
  owner: string | null
  items: string[]
  savedNames: SavedNames
}

const NOTHING: Saved = { owner: null, items: [], savedNames: {} }

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    // Storage unavailable (e.g. incognito) or unreadable.
    return null
  }
}

function readSaved(owner: string): Saved {
  let adopting = false
  try {
    adopting = owner !== GUEST && localStorage.getItem(STORAGE_KEY_WISHLIST_SPLIT) === null
  } catch {
    // Storage unavailable: nothing to take over.
  }
  const from = adopting ? GUEST : owner
  const items = readJson(keyFor(STORAGE_KEY_WISHLIST, from))
  const names = readJson(keyFor(STORAGE_KEY_WISHLIST_NAMES, from))
  return {
    owner,
    items: Array.isArray(items)
      ? items
          .map((item: unknown) => {
            if (typeof item === 'string') return item
            if (item && typeof item === 'object' && 'slug' in item) return String((item as { slug: string }).slug)
            return ''
          })
          .filter(Boolean)
      : [],
    savedNames: names && typeof names === 'object' ? (names as SavedNames) : {},
  }
}

export const WishlistProvider = ({ children }: { children: ReactNode }) => {
  const { showToast } = useToast()

  const { user, status } = useAuth()
  const owner = status === 'restoring' ? null : (user?.id ?? GUEST)

  const [saved, setSaved] = useState<Saved>(NOTHING)
  /** Changes made while the session was still being restored. */
  const waiting = useRef<Array<(items: string[]) => string[]>>([])
  // Swapped during render, so one account's list is never shown to another.
  if (saved.owner !== owner) setSaved(owner ? readSaved(owner) : NOTHING)
  const current = saved.owner === owner ? saved : NOTHING
  const { items } = current

  const setItems = useCallback((change: (items: string[]) => string[]) => {
    setSaved((prev) => {
      if (prev.owner === null) {
        waiting.current.push(change)
        return prev
      }
      return { ...prev, items: change(prev.items) }
    })
  }, [])

  useEffect(() => {
    if (saved.owner === null || !waiting.current.length) return
    const changes = waiting.current.splice(0)
    setSaved((prev) => ({ ...prev, items: changes.reduce((list, change) => change(list), prev.items) }))
  }, [saved.owner])

  // Persist items to localStorage whenever they change
  useEffect(() => {
    if (saved.owner === null) return
    try {
      localStorage.setItem(keyFor(STORAGE_KEY_WISHLIST, saved.owner), JSON.stringify(saved.items))
      if (saved.owner !== GUEST && localStorage.getItem(STORAGE_KEY_WISHLIST_SPLIT) === null) {
        // Moved to this account (saved above), not deleted.
        localStorage.setItem(STORAGE_KEY_WISHLIST_SPLIT, '1')
        localStorage.removeItem(STORAGE_KEY_WISHLIST)
        localStorage.removeItem(STORAGE_KEY_WISHLIST_NAMES)
      }
    } catch {
      // ignore
    }
  }, [saved])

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
    [items, setItems, showToast]
  )

  const removeFromWishlist = useCallback(
    (slug: string) => {
      if (!slug) return
      if (!items.includes(slug)) return
      setItems((prev) => prev.filter((s) => s !== slug))
      showToast('toast.wishlistRemoved')
    },
    [items, setItems, showToast]
  )

  const removeEntry = useCallback((slug: string) => {
    setItems((prev) => prev.filter((s) => s !== slug))
  }, [setItems])

  const toggleWishlist = useCallback(
    (slug: string) => {
      if (!slug) return
      if (items.includes(slug)) {
        setItems((prev) => prev.filter((s) => s !== slug))
        showToast('toast.wishlistRemoved')
      } else {
        setItems((prev) => (prev.includes(slug) ? prev : [slug, ...prev]))
        showToast('toast.wishlistAdded')
      }
    },
    [items, setItems, showToast]
  )

  const clearWishlist = useCallback(() => {
    setItems(() => [])
  }, [setItems])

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
  const { savedNames } = current
  const namesNow: SavedNames = {}
  for (const slug of items) {
    const product = findProductBySlug(slug)
    const name = product ? { en: product.name, ar: product.nameAr || product.name } : savedNames[slug]
    if (name) namesNow[slug] = name
  }
  const namesKey = JSON.stringify(namesNow)
  useEffect(() => {
    if (current.owner === null) return
    try {
      localStorage.setItem(keyFor(STORAGE_KEY_WISHLIST_NAMES, current.owner), namesKey)
    } catch {
      // ignore
    }
  }, [namesKey, current.owner])
  const isLoading = owner === null || items.some((slug) => isStorefrontProductPending(slug))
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


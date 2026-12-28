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
import type { Product } from '../../shared/types/product'
import {
  getProductAvailabilityVersion,
  subscribeProductAvailability,
} from '../../shared/services/productAvailability'
import { ensureStorefrontProducts, fetchStorefrontProductBySlug, findProductBySlug, productSlugExists } from '../services/productService'
import { quoteCartLines, type CartSelection } from '../services/cartPricingService'
import { useToast } from './ToastContext'
import { useAuth } from './AuthContext'
import { useProductRefreshSignal } from '../hooks/useProductRefreshSignal'
import { useLocation } from 'react-router-dom'
import {
  addCartLine,
  clearServerCart,
  fetchCart,
  setCartLineQuantity,
  type ServerCartLine,
} from '../services/cartService'

export type { CartSelection }

export interface CartItem {
  productSlug: string
  /** MongoDB product ID (products from the API): used to price the line on the server. */
  productId?: string
  /** Chosen jersey version / add-on / name & number (no prices). */
  selection?: CartSelection
  size?: string | number
  quantity: number
  /** Price of one item with its options; confirmed by the server quote (never sent to the server). */
  price: number
  name?: string
  image?: string
  brandOrTeam?: string
  addedAt?: number
  /** Chosen product options (e.g. shorts, name & number), shown under the name. Part of the line's identity. */
  options?: string[]
}

export interface AddToCartPayload {
  productSlug: string
  productId?: string
  selection?: CartSelection
  size?: string | number
  quantity?: number
  price: number
  name?: string
  image?: string
  brandOrTeam?: string
  addedAt?: number
  options?: string[]
}

/** Same cart line: same product, size and chosen options. */
export function cartLineKey(item: { productSlug: string; size?: string | number; options?: string[] }): string {
  return [item.productSlug, String(item.size ?? ''), (item.options ?? []).join('|')].join('::')
}

export interface CartContextType {
  items: CartItem[]
  cartCount: number
  addToCart: (payload: AddToCartPayload) => void
  removeFromCart: (productSlug: string, size?: string | number, options?: string[]) => void
  updateQuantity: (
    productSlug: string,
    size: string | number | undefined,
    quantity: number,
    options?: string[]
  ) => void
  clearCart: () => void
  isCartBumped: boolean
  // Quick Add Modal state
  quickAddProduct: Product | null
  quickAddLoadingSlug: string | null
  isQuickAddOpen: boolean
  quickAddTriggerElement: HTMLElement | null
  openQuickAdd: (product: Product, triggerElement?: HTMLElement | null) => void
  closeQuickAdd: () => void
  // Toast state
  toastMessage: string | null
  isToastVisible: boolean
  showToast: (message: string) => void
  hideToast: () => void
}

const CartContext = createContext<CartContextType | undefined>(undefined)

/**
 * Whose cart is shown, and where it is kept:
 * - guest (nobody signed in): this browser's own cart, `s90_cart_items:guest`
 *   in localStorage;
 * - signed-in customer: the account's cart on the server (MongoDB, owned by
 *   the account ID), the same on every browser and device.
 * Signing in shows the account's cart and signing out shows this browser's
 * guest cart again; the two are never merged or copied into each other.
 */
const LEGACY_STORAGE_KEY_CART = 's90_cart_items'
const GUEST_CART_KEY = 's90_cart_items:guest'
/** Customer carts that an earlier version kept in the browser (now on the server only). */
const OLD_CUSTOMER_CART_PREFIX = 's90_cart_items:user:'
const GUEST_OWNER = 'guest'
const NO_ITEMS: CartItem[] = []

function isCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<CartItem>
  return typeof item.productSlug === 'string' && typeof item.quantity === 'number' && item.quantity > 0
}

function readStoredCart(key: string): CartItem[] {
  try {
    const saved = localStorage.getItem(key)
    if (!saved) return []
    const parsed: unknown = JSON.parse(saved)
    return Array.isArray(parsed) ? parsed.filter(isCartItem) : []
  } catch {
    // localStorage unavailable (e.g. incognito) or unreadable data
    return []
  }
}

function writeStoredCart(key: string, items: CartItem[]): void {
  try {
    if (items.length === 0) {
      localStorage.removeItem(key)
      return
    }
    const value = JSON.stringify(items)
    // Unchanged: no write, so other tabs get no needless "storage" event.
    if (localStorage.getItem(key) !== value) localStorage.setItem(key, value)
  } catch {
    // ignore
  }
}

/** Adds a line, or adds its quantity to the same line (same product, size and options). */
function withAddedLine(items: CartItem[], payload: AddToCartPayload): CartItem[] {
  const existingIndex = items.findIndex((item) => cartLineKey(item) === cartLineKey(payload))
  if (existingIndex > -1) {
    const updated = [...items]
    const existing = updated[existingIndex]
    updated[existingIndex] = { ...existing, quantity: existing.quantity + (payload.quantity || 1), price: payload.price }
    return updated
  }
  const newItem: CartItem = {
    productSlug: payload.productSlug,
    ...(payload.productId ? { productId: payload.productId } : {}),
    ...(payload.selection ? { selection: payload.selection } : {}),
    size: payload.size,
    quantity: payload.quantity || 1,
    price: payload.price,
    name: payload.name,
    image: payload.image,
    brandOrTeam: payload.brandOrTeam,
    addedAt: payload.addedAt ?? Date.now(),
    ...(payload.options?.length ? { options: payload.options } : {}),
  }
  return [newItem, ...items]
}

/**
 * One-time clean-up of older storage: the shared cart key becomes this
 * browser's guest cart, and customer carts kept in the browser are removed
 * (customer carts live on the server).
 */
function migrateStoredCarts(): void {
  try {
    if (localStorage.getItem(LEGACY_STORAGE_KEY_CART) !== null) {
      let guest = readStoredCart(GUEST_CART_KEY)
      for (const line of readStoredCart(LEGACY_STORAGE_KEY_CART)) guest = withAddedLine(guest, line)
      writeStoredCart(GUEST_CART_KEY, guest)
      localStorage.removeItem(LEGACY_STORAGE_KEY_CART)
    }
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(OLD_CUSTOMER_CART_PREFIX)) localStorage.removeItem(key)
    }
  } catch {
    // localStorage unavailable
  }
}

function fromServer(lines: ServerCartLine[]): CartItem[] {
  return lines.map((line) => ({
    productSlug: line.productSlug,
    ...(line.productId ? { productId: line.productId } : {}),
    ...(line.selection ? { selection: line.selection } : {}),
    size: line.size,
    quantity: line.quantity,
    price: line.price,
    name: line.name,
    image: line.image,
    brandOrTeam: line.brandOrTeam,
    addedAt: line.addedAt,
    ...(line.options?.length ? { options: line.options } : {}),
  }))
}

/**
 * The items shown and whose cart they are (null while the session is being
 * restored). `ready`: a customer's cart has been loaded from the server.
 */
interface CartState {
  owner: string | null
  items: CartItem[]
  ready: boolean
}

/**
 * A cart line is purchasable unless its product exists but is blocked by the
 * admin. Blocked lines stay in storage (hidden) so they return on unblock.
 */
function isLinePurchasable(productSlug: string): boolean {
  return !productSlugExists(productSlug) || Boolean(findProductBySlug(productSlug))
}

export const CartProvider = ({ children }: { children: ReactNode }) => {
  const {
    showToast: showGlobalToast,
    hideToast: hideGlobalToast,
    toast: currentToast,
  } = useToast()

  const { user, status } = useAuth()
  // Whose cart is shown: nobody while the session is being restored, the
  // customer's account ID once signed in, this browser's guest cart otherwise.
  const owner: string | null =
    status === 'restoring' ? null : status === 'signedIn' && user?.id ? `user:${user.id}` : GUEST_OWNER

  const [cart, setCart] = useState<CartState>({ owner: null, items: [], ready: false })
  // Shown only when they belong to the current owner (none during an account switch).
  const items = cart.owner === owner ? cart.items : NO_ITEMS
  const ownerRef = useRef(owner)
  useEffect(() => {
    ownerRef.current = owner
  }, [owner])

  // ── Customer cart on the server ──
  // Changes are sent one after another; the server's answer (the whole cart)
  // is shown once no other change is waiting, so answers never arrive out of
  // order. Changes not yet sent when the account changes are dropped, so they
  // can never reach another account's cart.
  const generationRef = useRef(0)
  const queueRef = useRef<Promise<void>>(Promise.resolve())
  const pendingRef = useRef(0)
  // `onSaved` runs only when the server accepted this change (not on failure or when dropped).
  const runServer = useCallback((cartOwner: string, op: () => Promise<ServerCartLine[]>, onSaved?: () => void) => {
    const generation = generationRef.current
    pendingRef.current += 1
    queueRef.current = queueRef.current.then(async () => {
      let result: ServerCartLine[] | null = null
      if (generation === generationRef.current) {
        try {
          result = await op()
          onSaved?.()
        } catch {
          // Not saved (offline, bag full...): show the cart as the server has it.
          try {
            if (generation === generationRef.current) result = await fetchCart()
          } catch {
            // Server unreachable: keep what is shown.
          }
        }
      }
      pendingRef.current -= 1
      if (!result || generation !== generationRef.current || pendingRef.current > 0) return
      const lines = fromServer(result)
      setCart((prev) => {
        if (prev.owner !== cartOwner) return prev
        // Keep the server-confirmed price already shown for lines that stay.
        const shown = new Map(prev.items.map((item) => [cartLineKey(item), item.price]))
        return { owner: cartOwner, ready: true, items: lines.map((line) => ({ ...line, price: shown.get(cartLineKey(line)) ?? line.price })) }
      })
    })
  }, [])

  /** Adds a line to `cartOwner`'s cart (and to the server cart for a customer). */
  const addLine = useCallback(
    (cartOwner: string, payload: AddToCartPayload) => {
      setCart((prev) => (prev.owner === cartOwner ? { ...prev, items: withAddedLine(prev.items, payload) } : prev))
      if (cartOwner !== GUEST_OWNER) {
        runServer(cartOwner, () =>
          addCartLine({
            productSlug: payload.productSlug,
            productId: payload.productId,
            selection: payload.selection,
            size: payload.size,
            options: payload.options,
            quantity: payload.quantity || 1,
            price: payload.price,
            name: payload.name,
            image: payload.image,
            brandOrTeam: payload.brandOrTeam,
            addedAt: payload.addedAt,
          })
        )
      }
    },
    [runServer]
  )

  // Lines added in the moment before the session is confirmed go to the cart it confirms.
  const earlyAddsRef = useRef<AddToCartPayload[]>([])

  // Show the cart of the current owner whenever it changes (session restored,
  // sign-in, sign-out, another account). Nothing is merged or copied.
  const loadedOwnerRef = useRef<string | null>(null)
  useEffect(() => {
    if (!owner || loadedOwnerRef.current === owner) return
    loadedOwnerRef.current = owner
    generationRef.current += 1
    migrateStoredCarts()
    if (owner === GUEST_OWNER) {
      // The guest cart lives in localStorage (an external store) and is read when the owner changes.
      // oxlint-disable-next-line react/set-state-in-effect
      setCart({ owner, items: readStoredCart(GUEST_CART_KEY), ready: true })
    } else {
      setCart({ owner, items: [], ready: false })
      runServer(owner, fetchCart)
    }
    const early = earlyAddsRef.current
    earlyAddsRef.current = []
    for (const payload of early) addLine(owner, payload)
  }, [owner, runServer, addLine])

  // Guest cart: saved in this browser.
  useEffect(() => {
    if (cart.owner === GUEST_OWNER) writeStoredCart(GUEST_CART_KEY, cart.items)
  }, [cart])

  // Guest cart changed in another tab: show its version.
  useEffect(() => {
    if (cart.owner !== GUEST_OWNER) return
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || event.key !== GUEST_CART_KEY) return
      const latest = readStoredCart(GUEST_CART_KEY)
      setCart((prev) => (prev.owner === GUEST_OWNER ? { ...prev, items: latest } : prev))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [cart.owner])

  // Customer cart: re-read from the server when the page is shown again, so
  // changes made in another tab, browser or device appear.
  useEffect(() => {
    const cartOwner = cart.owner
    if (!cartOwner || cartOwner === GUEST_OWNER) return
    const onVisible = () => {
      if (document.visibilityState === 'visible' && pendingRef.current === 0 && ownerRef.current === cartOwner) {
        runServer(cartOwner, fetchCart)
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [cart.owner, runServer])

  const [isCartBumped, setIsCartBumped] = useState(false)
  const bumpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Quick Add Modal
  const [quickAddProduct, setQuickAddProduct] = useState<Product | null>(null)
  /** Product whose options are being loaded for Quick Add. */
  const [quickAddLoading, setQuickAddLoading] = useState<{ slug: string; pathname: string } | null>(null)
  const quickAddRequest = useRef<{ slug: string } | null>(null)
  const { pathname } = useLocation()
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false)
  const [quickAddTriggerElement, setQuickAddTriggerElement] =
    useState<HTMLElement | null>(null)

  const triggerCartBump = useCallback(() => {
    setIsCartBumped(true)
    if (bumpTimerRef.current) clearTimeout(bumpTimerRef.current)
    bumpTimerRef.current = setTimeout(() => {
      setIsCartBumped(false)
    }, 400)
  }, [])

  const addToCart = useCallback(
    (payload: AddToCartPayload) => {
      // Blocked products can never be added, whatever UI triggered the call.
      if (!isLinePurchasable(payload.productSlug)) return
      const cartOwner = ownerRef.current
      if (cartOwner) addLine(cartOwner, payload)
      else earlyAddsRef.current.push(payload)

      // No toast: adding opens the cart drawer, which shows the new line.
      triggerCartBump()
    },
    [addLine, triggerCartBump]
  )

  const removeFromCart = useCallback(
    (productSlug: string, size?: string | number, options?: string[]) => {
      const key = cartLineKey({ productSlug, size, options })
      const exists = items.some((item) => cartLineKey(item) === key)
      const cartOwner = ownerRef.current
      if (!exists || !cartOwner) return

      setCart((prev) => (prev.owner === cartOwner ? { ...prev, items: prev.items.filter((item) => cartLineKey(item) !== key) } : prev))
      if (cartOwner !== GUEST_OWNER) runServer(cartOwner, () => setCartLineQuantity({ productSlug, size, options }, 0))
      showGlobalToast('toast.cartRemoved')
    },
    [items, runServer, showGlobalToast]
  )

  const updateQuantity = useCallback(
    (
      productSlug: string,
      size: string | number | undefined,
      quantity: number,
      options?: string[]
    ) => {
      if (quantity <= 0) {
        removeFromCart(productSlug, size, options)
        return
      }
      const cartOwner = ownerRef.current
      if (!cartOwner) return
      const key = cartLineKey({ productSlug, size, options })
      if (!items.some((item) => cartLineKey(item) === key)) return
      setCart((prev) =>
        prev.owner === cartOwner
          ? { ...prev, items: prev.items.map((item) => (cartLineKey(item) === key ? { ...item, quantity } : item)) }
          : prev
      )
      // Notice only once the change is saved: at once for this browser's guest
      // cart, after the server accepted it for a customer's cart.
      const notify = () => showGlobalToast('toast.quantityUpdated')
      if (cartOwner === GUEST_OWNER) notify()
      else runServer(cartOwner, () => setCartLineQuantity({ productSlug, size, options }, quantity), notify)
    },
    [items, removeFromCart, runServer, showGlobalToast]
  )

  // Empties the current cart only (this browser's guest cart, or the customer's account cart).
  const clearCart = useCallback(() => {
    const cartOwner = ownerRef.current
    if (!cartOwner) return
    setCart((prev) => (prev.owner === cartOwner ? { ...prev, items: [] } : prev))
    if (cartOwner !== GUEST_OWNER) runServer(cartOwner, clearServerCart)
  }, [runServer])

  const openQuickAdd = useCallback(
    (product: Product, triggerElement?: HTMLElement | null) => {
      const open = (full: Product) => {
        quickAddRequest.current = null
        setQuickAddLoading(null)
        setQuickAddProduct(full)
        setQuickAddTriggerElement(triggerElement ?? null)
        setIsQuickAddOpen(true)
      }
      if (!product.isSummary) {
        open(product)
        return
      }
      // A listing card has no options (Authentic, badges, Shorts…): load the full product first.
      const loaded = findProductBySlug(product.slug)
      if (loaded && !loaded.isSummary) {
        open(loaded)
        return
      }
      if (quickAddRequest.current?.slug === product.slug) return
      // Only the latest request may open the dialog.
      const request = { slug: product.slug }
      quickAddRequest.current = request
      setQuickAddLoading({ slug: product.slug, pathname })
      // Without the full product its options cannot be chosen, so the dialog does not open.
      const fail = (key: string) => {
        if (quickAddRequest.current !== request) return
        quickAddRequest.current = null
        setQuickAddLoading(null)
        showGlobalToast(key, { type: 'error' })
      }
      fetchStorefrontProductBySlug(product.slug)
        .then((full) => {
          if (quickAddRequest.current !== request) return
          if (full) open(full)
          else fail('toast.quickAddUnavailable')
        })
        .catch(() => fail('toast.quickAddFailed'))
    },
    [showGlobalToast, pathname]
  )

  const closeQuickAdd = useCallback(() => {
    setIsQuickAddOpen(false)
  }, [])

  const hideToast = useCallback(() => {
    hideGlobalToast()
  }, [hideGlobalToast])

  const showToast = useCallback(
    (message: string) => {
      showGlobalToast(message)
    },
    [showGlobalToast]
  )

  // Server-side prices: every line of an API product is re-priced from MongoDB
  // (POST /api/checkout/quote) whenever the lines or quantities change. Lines
  // whose options are no longer offered are removed with a notice.
  const itemsRef = useRef(items)
  useEffect(() => {
    itemsRef.current = items
  }, [items])
  const quoteKey = JSON.stringify(
    items.filter((i) => i.productId).map((i) => [cartLineKey(i), i.quantity, i.productId, i.selection ?? null])
  )
  useEffect(() => {
    const lines = itemsRef.current.filter((i) => i.productId)
    const cartOwner = ownerRef.current
    if (lines.length === 0 || !cartOwner) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      quoteCartLines(
        lines.map((i) => ({ productId: i.productId as string, size: String(i.size ?? ''), quantity: i.quantity || 1, selection: i.selection })),
        controller.signal
      )
        .then(({ items: quoted }) => {
          if (controller.signal.aborted || ownerRef.current !== cartOwner) return
          const priceByKey = new Map<string, number>()
          const removed = new Set<string>()
          lines.forEach((line, index) => {
            const q = quoted[index]
            if (!q) return
            if (q.ok) priceByKey.set(cartLineKey(line), q.itemPrice)
            // A product that is not loaded in this browser is not removed on a 404-type answer.
            else if (q.code === 'OPTION_UNAVAILABLE' || q.code === 'SIZE_UNAVAILABLE' || q.code === 'PRODUCT_UNAVAILABLE') removed.add(cartLineKey(line))
          })
          setCart((state) => {
            if (state.owner !== cartOwner) return state
            const prev = state.items
            let changed = false
            const next = prev.flatMap((item) => {
              const key = cartLineKey(item)
              if (removed.has(key)) {
                changed = true
                return []
              }
              const price = priceByKey.get(key)
              if (price !== undefined && price !== item.price) {
                changed = true
                return [{ ...item, price }]
              }
              return [item]
            })
            return changed ? { ...state, items: next } : state
          })
          if (removed.size > 0) {
            // A customer's saved cart drops those lines too.
            if (cartOwner !== GUEST_OWNER) {
              for (const line of lines) {
                if (removed.has(cartLineKey(line))) runServer(cartOwner, () => setCartLineQuantity(line, 0))
              }
            }
            showGlobalToast('toast.cartItemChanged')
          }
        })
        .catch(() => {
          // Offline / server unreachable: keep the prices shown (from the product data); checkout prices again.
        })
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [quoteKey, showGlobalToast, runServer])

  // The products of the cart lines (names in both languages, type, images) are
  // loaded by slug when they are not known yet; nothing else is downloaded.
  const cartSlugsKey = [...new Set(items.map((item) => item.productSlug))].sort().join('\n')
  const refreshSignal = useProductRefreshSignal()
  useEffect(() => {
    if (cartSlugsKey) void ensureStorefrontProducts(cartSlugsKey.split('\n'))
  }, [cartSlugsKey, refreshSignal])

  // Leaving the page drops a Quick Add that is still loading.
  useEffect(() => {
    quickAddRequest.current = null
  }, [pathname])

  // Re-render when the admin blocks/unblocks a product (also across tabs).
  useSyncExternalStore(subscribeProductAvailability, getProductAvailabilityVersion)
  // Everything customers see and check out uses only purchasable lines.
  const visibleItems = items.filter((item) => isLinePurchasable(item.productSlug))
  const cartCount = visibleItems.reduce((sum, item) => sum + (item.quantity || 1), 0)

  return (
    <CartContext.Provider
      value={{
        items: visibleItems,
        cartCount,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        isCartBumped,
        quickAddProduct,
        quickAddLoadingSlug: quickAddLoading?.pathname === pathname ? quickAddLoading.slug : null,
        isQuickAddOpen,
        quickAddTriggerElement,
        openQuickAdd,
        closeQuickAdd,
        toastMessage: currentToast ? currentToast.message : null,
        isToastVisible: Boolean(currentToast),
        showToast,
        hideToast,
      }}
    >
      {children}
    </CartContext.Provider>
  )
}

export const useCart = (): CartContextType => {
  const context = useContext(CartContext)
  if (!context) {
    throw new Error('useCart must be used within a CartProvider')
  }
  return context
}


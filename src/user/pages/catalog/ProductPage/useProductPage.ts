import { useEffect, useMemo, useState } from 'react'
import { useLocale } from '../../../context/LocaleContext'
import { useCart } from '../../../context/CartContext'
import { useCartDrawer } from '../../../context/CartDrawerContext'
import { errorMessage } from '../../../../shared/api/client'
import {
  fetchRelatedStorefrontProducts,
  fetchStorefrontProductBySlug,
  getLocalizedProduct,
} from '../../../services/productService'
import { deliveryWindow, useDeliveryDays } from '../../../../shared/services/shippingService'
import type { Product } from '../../../../shared/types/product'
import { PRODUCT_TYPE_META } from '../../../../shared/data/productTypes'
import { isSizeAvailable } from '../../../../shared/services/productOptions'
import { buildCartPayload, productKindOf } from '../../../components/products/options/productSelection.model'
import { useProductSelection } from '../../../components/products/options/useProductSelection'
import {
  COLLAPSED_SECTIONS,
  catalogPathFor,
  comparisonImagesOf,
  galleryImagesOf,
  productSubtitle,
  relatedKeyFor,
  topBadgeLabel,
  type ProductFetchResult,
  type ProductSectionKey,
  type RelatedProductsState,
} from './productPage.model'
import { useProductViewer } from './useProductViewer'

/** Loads the product by slug (one request); `retry` loads it again. */
function useProductBySlug(slug: string) {
  const [fetchNonce, setFetchNonce] = useState(0)
  const [fetched, setFetched] = useState<ProductFetchResult | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetchStorefrontProductBySlug(slug, controller.signal)
      .then((item) => {
        if (controller.signal.aborted) return
        setFetched({
          slug,
          nonce: fetchNonce,
          status: item ? 'loaded' : 'not-found',
          product: item,
          errorText: null,
        })
      })
      .catch((err) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return
        }
        setFetched({
          slug,
          nonce: fetchNonce,
          status: 'error',
          product: null,
          errorText: errorMessage(err),
        })
      })
    return () => {
      controller.abort()
    }
  }, [slug, fetchNonce])

  const fetchForSlug =
    fetched && fetched.slug === slug && fetched.nonce === fetchNonce ? fetched : null
  return {
    isLoading: !fetchForSlug,
    errorText: fetchForSlug?.status === 'error' ? fetchForSlug.errorText : null,
    rawProduct: fetchForSlug?.status === 'loaded' ? (fetchForSlug.product ?? undefined) : undefined,
    retry: () => setFetchNonce((n) => n + 1),
  }
}

/** Related products from the backend API (empty while loading or on failure). */
function useRelatedProducts(rawProduct: Product | undefined): Product[] {
  const [relatedState, setRelatedState] = useState<RelatedProductsState | null>(null)
  const relatedKey = relatedKeyFor(rawProduct)

  useEffect(() => {
    if (!rawProduct) return
    const controller = new AbortController()
    const key = relatedKeyFor(rawProduct)

    fetchRelatedStorefrontProducts(rawProduct.productType, rawProduct.slug, controller.signal, 6, rawProduct.categorySlug)
      .then((items) => {
        if (controller.signal.aborted) return
        setRelatedState({ productKey: key, items })
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setRelatedState({ productKey: key, items: [] })
      })

    return () => {
      controller.abort()
    }
  }, [rawProduct])

  return useMemo(() => {
    if (!relatedKey || relatedState?.productKey !== relatedKey) return []
    return relatedState.items
  }, [relatedKey, relatedState])
}

/**
 * Product page controller: loading, gallery and dialogs, option selection,
 * price shown, adding to the bag, the information sections and related products.
 */
export function useProductPage(slug: string) {
  const { t, language, country } = useLocale()
  const { addToCart } = useCart()
  const { openCartDrawer } = useCartDrawer()

  const { isLoading, errorText, rawProduct, retry } = useProductBySlug(slug)
  const kind = productKindOf(rawProduct)

  const product = useMemo(() => {
    return rawProduct ? getLocalizedProduct(rawProduct, language) : null
  }, [rawProduct, language])

  const galleryImages = useMemo(() => galleryImagesOf(product), [product])
  const viewer = useProductViewer(galleryImages)

  // Version, badges, name & number and add-on, with the price shown (shared with Quick Add).
  const selection = useProductSelection(rawProduct)

  // Size & form states
  const [selectedSize, setSelectedSize] = useState<string | number | null>(null)
  const [sizeError, setSizeError] = useState(false)
  // Shown when the customer clicks a size the admin marked unavailable.
  const [unavailableSizeClicked, setUnavailableSizeClicked] = useState<string | null>(null)
  const [isAdded, setIsAdded] = useState(false)

  // Expandable sections (each opens on its own; the same rows are used on desktop and mobile)
  const [isMobileProductInfoOpen, setIsMobileProductInfoOpen] = useState(false)
  const [expandedSections, setExpandedSections] = useState<Record<ProductSectionKey, boolean>>(COLLAPSED_SECTIONS)

  const relatedProducts = useRelatedProducts(rawProduct)
  const comparisonImages = useMemo(() => comparisonImagesOf(productKindOf(rawProduct).jerseyProduct), [rawProduct])

  const topBadge = useMemo(() => topBadgeLabel(rawProduct, language, productKindOf(rawProduct)), [rawProduct, language])
  const subtitle = useMemo(() => productSubtitle(product, productKindOf(rawProduct)), [product, rawProduct])

  // Estimated delivery to the customer's selected country: the delivery days
  // saved in Admin › Settings › Shipping & Delivery (none shown when not saved).
  const [today] = useState(() => new Date())
  const deliveryDays = useDeliveryDays(country?.code ?? '')
  const deliveryRange = useMemo(
    () => (deliveryDays ? deliveryWindow(deliveryDays, language, today) : null),
    [deliveryDays, language, today]
  )

  const isSizeUnavailable = (size: string | number) => (rawProduct ? !isSizeAvailable(rawProduct, size) : false)

  const selectSize = (size: string | number) => {
    if (isSizeUnavailable(size)) {
      setUnavailableSizeClicked(String(size))
      setSizeError(false)
      return
    }
    setSelectedSize(size)
    setSizeError(false)
    setUnavailableSizeClicked(null)
  }

  // Add to Bag handler
  const handleAddToBag = () => {
    if (!rawProduct || !product) return
    if (!selectedSize || !isSizeAvailable(rawProduct, selectedSize)) {
      setSelectedSize(null)
      setSizeError(true)
      return
    }
    setSizeError(false)

    if (!selection.checkPersonalisation()) return

    addToCart(
      buildCartPayload({
        rawProduct,
        product,
        kind,
        selection: selection.selectionWithSize(selectedSize),
        price: selection.totalPrice,
        image: viewer.gallery.activeImage,
      })
    )

    setIsAdded(true)
    setTimeout(() => {
      setIsAdded(false)
      openCartDrawer()
    }, 500)
  }

  // Reset interactions and selection states when clicking suggested product
  const handleSuggestedProductNavigate = () => {
    viewer.reset()
    selection.reset()
    setSelectedSize(null)
    setSizeError(false)
    setIsAdded(false)
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }

  return {
    isLoading,
    errorText,
    retry,
    rawProduct,
    product,
    kind,
    catalogPath: catalogPathFor(kind.type),
    catalogName: t(PRODUCT_TYPE_META[kind.type ?? 'jersey'].navKey),
    gallery: viewer.gallery,
    sizeGuide: viewer.sizeGuide,
    info: { topBadge, subtitle, deliveryRange },
    style: selection.style,
    badges: selection.badges,
    personalisation: selection.personalisation,
    size: {
      selected: selectedSize,
      error: sizeError,
      unavailableClicked: unavailableSizeClicked,
      isUnavailable: isSizeUnavailable,
      select: selectSize,
    },
    addOns: selection.addOns,
    actions: {
      formattedTotalPrice: selection.formattedTotalPrice,
      isAdded,
      addToBag: handleAddToBag,
    },
    sections: {
      expanded: expandedSections,
      toggle: (key: ProductSectionKey) => setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] })),
      isMobileOpen: isMobileProductInfoOpen,
      toggleMobile: () => setIsMobileProductInfoOpen((prev) => !prev),
    },
    comparison: { images: comparisonImages, ...viewer.comparisonDialog },
    related: { products: relatedProducts, onNavigate: handleSuggestedProductNavigate },
  }
}

export type ProductPageController = ReturnType<typeof useProductPage>

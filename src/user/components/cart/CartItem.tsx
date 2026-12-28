import React, { useState, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Trash2, X } from 'lucide-react'
import { useLocale } from '../../context/LocaleContext'
import { useCart, type CartItem as CartItemType } from '../../context/CartContext'
import { findProductBySlug, getLocalizedProduct } from '../../services/productService'
import { formatPrice } from '../../../shared/utils/formatters'
import { badgeDisplayName, selectableBadgesFor } from '../../../shared/services/badgeService'
import { ProductImage } from '../../../shared/components/ProductImage/ProductImage'
import './CartItem.css'

interface RemoveItemModalProps {
  isOpen: boolean
  onCancel: () => void
  onConfirm: () => void
  triggerElement?: HTMLElement | null
  item?: {
    name?: string
    image?: string
    size?: string | null
    price?: string
  }
}

const RemoveItemModal: React.FC<RemoveItemModalProps> = ({
  isOpen,
  onCancel,
  onConfirm,
  triggerElement,
  item,
}) => {
  const { t } = useLocale()
  const [isActive, setIsActive] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const shouldRender = isOpen || isClosing

  // Smooth close handler with animation
  const handleClose = useCallback(() => {
    setIsActive(false)
    setIsClosing(true)

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const duration = prefersReduced ? 0 : 200

    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    closeTimerRef.current = setTimeout(() => {
      setIsClosing(false)
      onCancel()

      // Return focus to trigger element if available
      if (triggerElement) {
        try {
          triggerElement.focus()
        } catch {
          // ignore
        }
      }
    }, duration)
  }, [onCancel, triggerElement])

  // Handle confirm
  const handleConfirm = useCallback(() => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    setIsActive(false)
    setIsClosing(false)
    onConfirm()
  }, [onConfirm])

  // Trigger enter animation on open
  useEffect(() => {
    if (isOpen) {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
      const id = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsActive(true)
        })
      })
      return () => cancelAnimationFrame(id)
    }
  }, [isOpen])

  // Body scroll lock
  useEffect(() => {
    if (!isActive) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [isActive])

  // Keyboard navigation: Escape key to close, Tab trap, and initial focus on Cancel
  useEffect(() => {
    if (!isActive) return

    // Focus cancel button on open for safe keyboard UX
    if (cancelBtnRef.current) {
      cancelBtnRef.current.focus()
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        // Escape cancels this confirmation only, not the cart drawer behind it.
        e.stopPropagation()
        handleClose()
        return
      }

      if (e.key === 'Tab') {
        const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
        if (!focusable || focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]

        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault()
            last.focus()
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault()
            first.focus()
          }
        }
      }
    }

    // Capture phase: runs before the cart drawer's own Escape handler.
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [isActive, handleClose])

  if (!shouldRender || typeof document === 'undefined') {
    return null
  }

  return createPortal(
    <div
      className={`remove-item-portal ${isActive ? 'is-active' : ''}`}
      aria-hidden={!isActive}
    >
      {/* Dark overlay backdrop */}
      <div
        className={`remove-item-backdrop ${isActive ? 'is-visible' : ''}`}
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Confirmation Modal Card */}
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="remove-item-title"
        aria-describedby="remove-item-message"
        className={`remove-item-modal ${isActive ? 'is-open' : ''}`}
      >
        <button
          type="button"
          className="remove-item-close-btn"
          onClick={handleClose}
          aria-label={t('quickAdd.close', { defaultValue: 'Close' })}
        >
          <X size={18} strokeWidth={1.5} />
        </button>

        <div className="remove-item-icon-badge" aria-hidden="true">
          <Trash2 size={22} strokeWidth={1.75} />
        </div>

        <h2 id="remove-item-title" className="remove-item-title">
          {t('cart.removeConfirmTitle', { defaultValue: 'Remove Item?' })}
        </h2>

        <p id="remove-item-message" className="remove-item-message">
          {t('cart.removeConfirmMessage', {
            defaultValue:
              'Are you sure you want to remove this item from your cart?',
          })}
        </p>

        {item && item.name && (
          <div className="remove-item-preview">
            <ProductImage
              src={item.image}
              requestWidth={160}
              alt={item.name}
              className="remove-item-thumb"
              iconSize={18}
            />
            <div className="remove-item-preview-details">
              <span className="remove-item-preview-name">{item.name}</span>
              <div className="remove-item-preview-meta">
                {item.size && (
                  <span className="remove-item-preview-size">{item.size}</span>
                )}
                {item.price && (
                  <span className="remove-item-preview-price">{item.price}</span>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="remove-item-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="remove-item-btn remove-item-btn-cancel"
            onClick={handleClose}
          >
            {t('cart.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button
            type="button"
            className="remove-item-btn remove-item-btn-confirm"
            onClick={handleConfirm}
          >
            {t('cart.confirmRemove', { defaultValue: 'Yes, Remove' })}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export interface CartItemProps {
  item: CartItemType
  /** `summary`: checkout Order Summary line (all choices on one line, small quantity stepper). */
  variant?: 'page' | 'compact' | 'summary'
  onNavigate?: () => void
  /** Called after the customer removed the cart's last line (the cart drawer closes). */
  onCartEmptied?: () => void
  /** Cart drawer: size and each chosen option on its own labelled row. */
  detailed?: boolean
}

type DetailKey = 'size' | 'version' | 'nameNumber' | 'badges' | 'shorts' | 'track'

/**
 * The customer's choices for one cart line, read from the line itself: the
 * structured selection (re-priced by the server) and the option notes saved
 * with it when it was added (badges, and lines added before selections existed).
 * Only chosen options are returned.
 */
function cartLineDetails(item: CartItemType, withStadium = false): { key: DetailKey; value: string }[] {
  const notes = item.options ?? []
  const sel = item.selection
  const rows: { key: DetailKey; value: string }[] = []

  if (item.size !== undefined && item.size !== null && item.size !== '') {
    rows.push({ key: 'size', value: String(item.size) })
  }
  if (sel?.version === 'authentic' || (!sel?.version && notes.includes('Authentic Player Fit'))) {
    rows.push({ key: 'version', value: 'authentic' })
  } else if (withStadium && sel?.version === 'stadium') {
    rows.push({ key: 'version', value: 'stadium' })
  }

  let nameNumber = ''
  if (sel?.nameNumber && (sel.nameNumber.name || sel.nameNumber.number)) {
    nameNumber = [sel.nameNumber.name, sel.nameNumber.number ? `#${sel.nameNumber.number}` : ''].filter(Boolean).join(' ')
  } else {
    const m = notes.map((n) => /^Name: (.*), #(.*)$/.exec(n)).find(Boolean)
    if (m) nameNumber = [m[1] !== '—' ? m[1] : '', m[2] !== '—' ? `#${m[2]}` : ''].filter(Boolean).join(' ')
  }
  if (nameNumber) rows.push({ key: 'nameNumber', value: nameNumber })

  const badges = notes.find((n) => n.startsWith('Badges: '))?.slice('Badges: '.length).trim()
  if (badges) rows.push({ key: 'badges', value: badges })

  const addOn = sel?.addOn ?? (notes.includes('Includes Matching Shorts') ? 'shorts' : notes.includes('Includes Matching Track') ? 'track' : undefined)
  if (addOn === 'shorts') rows.push({ key: 'shorts', value: 'shorts' })
  if (addOn === 'track') rows.push({ key: 'track', value: 'track' })
  return rows
}

export const CartItem: React.FC<CartItemProps> = ({
  item,
  variant = 'page',
  onNavigate,
  onCartEmptied,
  detailed = false,
}) => {
  const { t, language, currency } = useLocale()
  const { items: cartLines, updateQuantity, removeFromCart } = useCart()

  const rawProduct = findProductBySlug(item.productSlug)
  const localizedProduct = rawProduct ? getLocalizedProduct(rawProduct, language) : null

  // Explicit per type; a line whose product is not loaded falls back to the
  // old numeric-size hint for shoes only (clothes sizes are letters).
  const lineType: 'jersey' | 'shoe' | 'clothes' =
    rawProduct?.productType ??
    (typeof item.size === 'number' && item.size >= 35 ? 'shoe' : 'jersey')
  const usesBrand = lineType === 'shoe' || lineType === 'clothes'

  // The line's own image, else its product's; none shows the neutral placeholder.
  const displayImage = rawProduct?.images?.[0] || item.image || ''

  const displayName = localizedProduct?.name || item.name || item.productSlug

  const brandLine = (() => {
    if (usesBrand) {
      return localizedProduct?.brand || localizedProduct?.brandOrTeam || item.brandOrTeam || ''
    }
    return (
      (localizedProduct as { team?: string } | null)?.team ||
      localizedProduct?.brandOrTeam ||
      localizedProduct?.brand ||
      item.brandOrTeam ||
      ''
    )
  })()

  const sizeVariant = rawProduct?.variants?.find(
    (v) => String(v.size) === String(item.size)
  )

  const sizeChipLabel = (() => {
    if (item.size === undefined || item.size === null || item.size === '') {
      return null
    }
    // The size exactly as the customer chose it (shoe sizes are entered by the admin,
    // so no UK conversion is guessed from them).
    return t('cart.sizeJersey', { size: item.size, defaultValue: `Size : ${item.size}` })
  })()

  // Chosen badges with their name (shopper's language) and saved price; falls back to the saved note.
  const badgeSummary = (() => {
    const ids = item.selection?.badgeIds ?? []
    if (!ids.length || !rawProduct) return null
    const known = selectableBadgesFor(rawProduct).filter((b) => ids.includes(b.id))
    if (!known.length) return null
    return known.map((b) => badgeDisplayName(b, language) + ' (+ ' + formatPrice(b.price, language, currency) + ')').join(', ')
  })()
  const summary = variant === 'summary'
  const detailRows = (detailed || summary ? cartLineDetails(item, summary) : []).map((row) =>
    row.key === 'badges' && badgeSummary ? { ...row, value: badgeSummary } : row
  )
  const optionNotes = (item.options ?? []).map((note) =>
    note.startsWith('Badges: ') && badgeSummary ? t('cart.detailBadges', { defaultValue: 'Badges' }) + ': ' + badgeSummary : note
  )
  const detailLabel: Record<DetailKey, string> = {
    size: t('cart.detailSize', { defaultValue: 'Size' }),
    version: t('cart.detailVersion', { defaultValue: 'Version' }),
    nameNumber: t('cart.detailNameNumber', { defaultValue: 'Name & Number' }),
    badges: t('cart.detailBadges', { defaultValue: 'Badges' }),
    shorts: t('cart.detailMatchingShorts', { defaultValue: 'Matching Shorts' }),
    track: t('cart.detailMatchingTrack', { defaultValue: 'Matching Track' }),
  }
  const detailValue = (row: { key: DetailKey; value: string }) =>
    row.key === 'version'
      ? row.value === 'stadium'
        ? t('cart.valueStadium', { defaultValue: 'Stadium' })
        : t('cart.valueAuthentic', { defaultValue: 'Authentic' })
      : row.key === 'shorts'
        ? t('cart.valueShorts', { defaultValue: 'Shorts' })
        : row.key === 'track'
          ? t('cart.valueTrack', { defaultValue: 'Track' })
          : row.value

  const stockLimit =
    sizeVariant?.stockQuantity ?? rawProduct?.stockQuantity ?? 10

  const handleDecrease = () => {
    if (item.quantity > 1) {
      updateQuantity(item.productSlug, item.size, item.quantity - 1, item.options)
    }
  }

  const handleIncrease = () => {
    if (item.quantity < stockLimit) {
      updateQuantity(item.productSlug, item.size, item.quantity + 1, item.options)
    }
  }

  const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false)
  const [triggerElement, setTriggerElement] = useState<HTMLElement | null>(null)

  const handleOpenRemoveModal = (e: React.MouseEvent<HTMLButtonElement>) => {
    setTriggerElement(e.currentTarget)
    setIsRemoveModalOpen(true)
  }

  const handleCancelRemove = () => {
    setIsRemoveModalOpen(false)
  }

  const handleConfirmRemove = () => {
    setIsRemoveModalOpen(false)
    const wasLastLine = cartLines.length === 1
    removeFromCart(item.productSlug, item.size, item.options)
    if (wasLastLine) onCartEmptied?.()
  }

  const formattedPrice = formatPrice(
    item.price * (item.quantity || 1),
    language,
    currency
  )

  const removeModal = isRemoveModalOpen && (
    <RemoveItemModal
      isOpen={isRemoveModalOpen}
      onCancel={handleCancelRemove}
      onConfirm={handleConfirmRemove}
      triggerElement={triggerElement}
      item={{ name: displayName, image: displayImage, size: sizeChipLabel, price: formattedPrice }}
    />
  )

  // Checkout Order Summary: thumbnail, name, quantity, every choice on one line, price.
  if (summary) {
    return (
      <div className="cart-summary-line" role="listitem">
        <Link to={`/product/${item.productSlug}`} className="cart-summary-line__thumb" aria-label={displayName}>
          <ProductImage src={displayImage} requestWidth={240} alt="" loading="lazy" iconSize={18} />
        </Link>
        <div className="cart-summary-line__info">
          <div className="cart-summary-line__head">
            <Link to={`/product/${item.productSlug}`} className="cart-summary-line__name" title={displayName}>
              {displayName}
            </Link>
            <button
              type="button"
              className="cart-summary-line__remove"
              onClick={handleOpenRemoveModal}
              aria-label={t('cart.removeItem', { defaultValue: 'Remove item' })}
              title={t('cart.removeItem', { defaultValue: 'Remove item' })}
            >
              <Trash2 size={14} strokeWidth={1.5} />
            </button>
          </div>
          <div className="cart-summary-line__qty" role="group" aria-label={t('cart.quantity', { defaultValue: 'Quantity' })}>
            <span className="cart-summary-line__qty-label">{t('cart.quantityShort', { defaultValue: 'Qty' })}:</span>
            <button
              type="button"
              onClick={handleDecrease}
              disabled={item.quantity <= 1}
              aria-label={t('cart.decreaseQuantity', { defaultValue: 'Decrease quantity' })}
            >
              −
            </button>
            <span className="cart-summary-line__qty-value" aria-live="polite" aria-atomic="true">
              {item.quantity}
            </span>
            <button
              type="button"
              onClick={handleIncrease}
              disabled={item.quantity >= stockLimit}
              aria-label={t('cart.increaseQuantity', { defaultValue: 'Increase quantity' })}
            >
              +
            </button>
          </div>
          {detailRows.length > 0 && (
            <p className="cart-summary-line__details">
              {detailRows.map((row, i) => (
                <span key={row.key} className="cart-summary-line__detail" data-detail={row.key}>
                  {i > 0 && <span className="cart-summary-line__sep" aria-hidden="true"> | </span>}
                  {detailLabel[row.key]}: <strong>{detailValue(row)}</strong>
                </span>
              ))}
            </p>
          )}
          <span className="cart-summary-line__price">{formattedPrice}</span>
        </div>
        {removeModal}
      </div>
    )
  }

  return (
    <div
      className={`cart-item-component ${
        variant === 'compact' ? 'cart-item-component--compact' : ''
      }`}
      role="listitem"
    >
      {/* Left: 100px by 120px Image Box */}
      <Link
        to={`/product/${item.productSlug}`}
        className={`cart-item-thumb-box ${
          `cart-item-thumb-box--${lineType}`
        }`}
        onClick={onNavigate}
        aria-label={displayName}
      >
        <ProductImage
          src={displayImage}
          requestWidth={240}
          alt={displayName}
          className="cart-item-thumb-img"
          loading="lazy"
          iconSize={28}
        />
      </Link>

      {/* Right Column */}
      <div className="cart-item-info-col">
        <div className="cart-item-info-top">
          <div className="cart-item-meta-texts">
            {brandLine ? (
              <span className="cart-item-brand-line">{brandLine}</span>
            ) : null}
            <h3 className="cart-item-title-line">
              <Link
                to={`/product/${item.productSlug}`}
                className="cart-item-title-link"
                onClick={onNavigate}
                title={displayName}
              >
                {displayName}
              </Link>
            </h3>
            {detailed ? (
              detailRows.length > 0 && (
                <dl className="cart-item-details">
                  {detailRows.map((row) => (
                    <div key={row.key} className="cart-item-detail" data-detail={row.key}>
                      <dt>{detailLabel[row.key]}:</dt>
                      <dd>{detailValue(row)}</dd>
                    </div>
                  ))}
                </dl>
              )
            ) : (
              optionNotes.length > 0 && (
                <p className="cart-item-options">{optionNotes.join(' · ')}</p>
              )
            )}
          </div>

          {/* Remove trash icon at top-right */}
          <button
            type="button"
            className="cart-item-trash-btn"
            onClick={handleOpenRemoveModal}
            aria-label={t('cart.removeItem', { defaultValue: 'Remove item' })}
            title={t('cart.removeItem', { defaultValue: 'Remove item' })}
          >
            <Trash2 size={16} strokeWidth={1.5} />
          </button>
        </div>

        {/* Price Line */}
        <div className="cart-item-price-line">{formattedPrice}</div>

        {/* Bottom row: Size Chip on left, Stepper on right */}
        <div className="cart-item-controls-row">
          <div className="cart-item-size-container">
            {sizeChipLabel && !detailed ? (
              <span className="cart-item-size-chip">{sizeChipLabel}</span>
            ) : (
              <span className="cart-item-size-spacer" />
            )}
          </div>

          <div
            className="cart-item-stepper"
            role="group"
            aria-label={t('cart.quantity', { defaultValue: 'Quantity' })}
          >
            <button
              type="button"
              className="cart-item-step-btn"
              onClick={handleDecrease}
              disabled={item.quantity <= 1}
              aria-label={t('cart.decreaseQuantity', {
                defaultValue: 'Decrease quantity',
              })}
            >
              −
            </button>
            <span
              className="cart-item-step-qty"
              aria-live="polite"
              aria-atomic="true"
            >
              {String(item.quantity).padStart(2, '0')}
            </span>
            <button
              type="button"
              className="cart-item-step-btn"
              onClick={handleIncrease}
              disabled={item.quantity >= stockLimit}
              aria-label={t('cart.increaseQuantity', {
                defaultValue: 'Increase quantity',
              })}
            >
              +
            </button>
          </div>
        </div>
      </div>

      {removeModal}
    </div>
  )
}

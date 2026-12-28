import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Award, Check, Plus, X } from 'lucide-react'
import { badgeDisplayName, type SelectableBadge } from '../../../shared/services/badgeService'
import { formatPrice } from '../../../shared/utils/formatters'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import './BadgeSelector.css'

interface BadgeSelectorProps {
  badges: SelectableBadge[]
  selectedIds: string[]
  onToggle: (id: string) => void
  language: string
  currency: string
  t: (key: string, options?: Record<string, unknown>) => string
  /**
   * Clicking the image opens a larger preview (default). Turned off inside another
   * dialog (Quick Add), where a second dialog would open behind it; the image is then shown only.
   */
  allowPreview?: boolean
}

/**
 * Product page › badge selection: the jersey's badges (Admin › Badges, from
 * MongoDB) as compact cards — small image, name and extra price. Clicking the
 * card adds or removes the badge; clicking the image opens a larger preview
 * (where it can also be added or removed). Several badges can be chosen; each
 * adds its saved price (the server re-prices the cart).
 */
export function BadgeSelector({ badges, selectedIds, onToggle, language, currency, t, allowPreview = true }: BadgeSelectorProps) {
  const [previewId, setPreviewId] = useState<string | null>(null)
  const preview = badges.find((b) => b.id === previewId) ?? null
  const price = (amount: number) => `+ ${formatPrice(amount, language, currency)}`
  const selectedTotal = badges.filter((b) => selectedIds.includes(b.id)).reduce((s, b) => s + b.price, 0)

  if (badges.length === 0) return null

  return (
    <div className="option-section badge-picker">
      <div className="option-label-row between">
        <span className="option-label badge-picker__label">
          <Award size={14} strokeWidth={2} aria-hidden="true" />
          {t('productDetail.selectBadges')}
        </span>
        {selectedIds.length > 0 && (
          <span className="badge-picker__summary" aria-live="polite">
            {t('productDetail.badgePicker.selectedSummary', {
              count: selectedIds.length,
              amount: formatPrice(selectedTotal, language, currency),
              defaultValue: `${selectedIds.length} selected · + ${formatPrice(selectedTotal, language, currency)}`,
            })}
          </span>
        )}
      </div>
      <ul className="badge-picker__list">
        {badges.map((badge) => {
          const selected = selectedIds.includes(badge.id)
          const name = badgeDisplayName(badge, language)
          return (
            <li key={badge.id} className={`badge-picker__card ${selected ? 'is-selected' : ''}`}>
              {allowPreview ? (
                <button
                  type="button"
                  className="badge-picker__thumb"
                  onClick={() => setPreviewId(badge.id)}
                  aria-haspopup="dialog"
                  aria-label={t('productDetail.badgePicker.preview', { name, defaultValue: `Preview ${name}` })}
                  title={t('productDetail.badgePicker.preview', { name, defaultValue: `Preview ${name}` })}
                >
                  <img src={badge.image} alt="" loading="lazy" />
                </button>
              ) : (
                <span className="badge-picker__thumb badge-picker__thumb--static" aria-hidden="true">
                  <img src={badge.image} alt="" loading="lazy" />
                </span>
              )}
              <button
                type="button"
                className="badge-picker__select"
                aria-pressed={selected}
                onClick={() => onToggle(badge.id)}
              >
                <span className="badge-picker__name">{name}</span>
                <span className="badge-picker__price">({price(badge.price)})</span>
              </button>
              {/* Over the image corner, so selecting never changes the card's size. */}
              {selected && (
                <span className="badge-picker__check" aria-hidden="true">
                  <Check size={10} strokeWidth={3.5} />
                </span>
              )}
            </li>
          )
        })}
      </ul>

      {allowPreview && preview && (
        <BadgePreviewModal
          badge={preview}
          name={badgeDisplayName(preview, language)}
          priceLabel={price(preview.price)}
          selected={selectedIds.includes(preview.id)}
          onToggle={() => {
            onToggle(preview.id)
            setPreviewId(null)
          }}
          onClose={() => setPreviewId(null)}
          t={t}
        />
      )}
    </div>
  )
}

function BadgePreviewModal({
  badge,
  name,
  priceLabel,
  selected,
  onToggle,
  onClose,
  t,
}: {
  badge: SelectableBadge
  name: string
  priceLabel: string
  selected: boolean
  onToggle: () => void
  onClose: () => void
  t: BadgeSelectorProps['t']
}) {
  const actionRef = useRef<HTMLButtonElement>(null)
  // Tab stays inside the preview (focus in / back is handled below, as before).
  const dialogRef = useDialogFocus<HTMLDivElement>(true, { initialFocus: false, restore: false })

  // Lock page scroll, close on Escape, focus the main action; restore focus on close.
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    actionRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = originalOverflow
      window.removeEventListener('keydown', onKey)
      previousFocus?.focus?.()
    }
  }, [onClose])

  return createPortal(
    <div className="badge-preview-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="badge-preview"
        role="dialog"
        aria-modal="true"
        aria-labelledby="badge-preview-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="badge-preview__close"
          onClick={onClose}
          aria-label={t('productDetail.badgePicker.close', { defaultValue: 'Close' })}
        >
          <X size={18} />
        </button>
        <div className={`badge-preview__image ${selected ? 'is-selected' : ''}`}>
          <img src={badge.image} alt={name} />
          {selected && (
            <span className="badge-preview__selected">
              <Check size={12} strokeWidth={3} aria-hidden="true" />
              {t('productDetail.badgePicker.selected', { defaultValue: 'Selected' })}
            </span>
          )}
        </div>
        <h3 id="badge-preview-title" className="badge-preview__name">
          {name}
        </h3>
        <p className="badge-preview__price">{priceLabel}</p>
        <div className="badge-preview__actions">
          <button
            ref={actionRef}
            type="button"
            className={`badge-preview__action ${selected ? 'is-remove' : ''}`}
            onClick={onToggle}
          >
            {selected ? (
              <>
                <X size={15} aria-hidden="true" />
                {t('productDetail.badgePicker.remove', { defaultValue: 'Remove badge' })}
              </>
            ) : (
              <>
                <Plus size={15} aria-hidden="true" />
                {t('productDetail.badgePicker.add', { defaultValue: 'Add badge' })}
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

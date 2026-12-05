import React, { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Check, ChevronDown, Tag, X } from 'lucide-react'
import { useLocale } from '../../context/LocaleContext'
import { formatPrice } from '../../../shared/utils/formatters'
import { couponMinimumAmount, couponName, couponValueText } from '../../../shared/services/couponService'
import type { CheckoutCouponOption, CheckoutCouponsState } from '../../services/checkoutCouponService'
import './CheckoutCouponPicker.css'

interface CheckoutCouponPickerProps {
  coupons: CheckoutCouponsState
  /** The coupon applied to the order (one per order), with its current discount. */
  applied: CheckoutCouponOption | null
  onSelect: (coupon: CheckoutCouponOption) => void
  onRemove: () => void
  /** Checks a typed code on the server and applies it (replacing the current coupon). */
  onApplyCode?: (code: string) => Promise<{ ok: true } | { ok: false; message: string }>
  /** Message about the coupon (e.g. removed because the cart no longer qualifies). */
  notice?: string | null
}

/**
 * Order Summary coupon dropdown: every active coupon with its discount and
 * minimum, in the site language and the customer's currency. Coupons the cart
 * qualifies for can be selected (choosing another replaces the applied one);
 * the others are shown disabled with the reason, e.g. the amount still needed.
 */
export const CheckoutCouponPicker: React.FC<CheckoutCouponPickerProps> = ({ coupons, applied, onSelect, onRemove, onApplyCode, notice }) => {
  const { t, language, currency } = useLocale()
  const [open, setOpen] = useState(false)
  const [codeInput, setCodeInput] = useState('')
  const [codeBusy, setCodeBusy] = useState(false)
  const [codeFeedback, setCodeFeedback] = useState<{ ok: boolean; message: string } | null>(null)
  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault()
    const code = codeInput.trim()
    if (!code || !onApplyCode || codeBusy) return
    setCodeBusy(true)
    const result = await onApplyCode(code)
    setCodeBusy(false)
    if (result.ok) {
      setCodeInput('')
      setCodeFeedback({ ok: true, message: t('checkout.coupon.appliedSuccess', { defaultValue: 'Coupon applied successfully!' }) })
    } else {
      setCodeFeedback({ ok: false, message: result.message })
    }
  }
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const money = (qar: number) => formatPrice(qar, language, currency)

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const { options, status } = coupons
  const availableCount = options.filter((o) => o.status === 'available').length
  const needsSignIn = options.some((o) => o.status === 'sign_in_required')

  // Nothing in the cart: no coupons. (With no listed coupons the code field is still offered.)
  if (status === 'idle') return null
  const showList = options.length > 0 || status !== 'ready'

  const reasonText = (o: CheckoutCouponOption): string => {
    switch (o.status) {
      case 'available':
        return t('checkout.coupon.youSave', { amount: money(o.discount), defaultValue: `You save ${money(o.discount)}` })
      case 'below_minimum':
        return t('checkout.coupon.addMore', { amount: money(o.shortfall), defaultValue: `Add ${money(o.shortfall)} more of eligible items to use this coupon` })
      case 'no_eligible_items':
        return t('checkout.coupon.notForCart', { defaultValue: 'Not valid for the items in your cart' })
      case 'pending_order':
        return t('checkout.coupon.pendingOrder', { defaultValue: 'Already applied to an order awaiting payment' })
      case 'sign_in_required':
        return t('checkout.coupon.signInToUse', { defaultValue: 'Sign in to use this coupon' })
      default:
        return t('checkout.coupon.unavailable', { defaultValue: 'No longer available' })
    }
  }

  const scopeText = (o: CheckoutCouponOption): string => {
    if (o.category) return t('coupons.onCategory', { category: language === 'ar' ? o.category.name.ar || o.category.name.en : o.category.name.en })
    const both = o.productTypes.includes('jersey') && o.productTypes.includes('shoe')
    return t(both ? 'coupons.onAllJerseysAndShoes' : o.productTypes[0] === 'shoe' ? 'coupons.onAllShoes' : 'coupons.onAllJerseys')
  }

  const triggerText = applied
    ? couponName(applied, language)
    : status === 'loading' && options.length === 0
      ? t('checkout.coupon.loading', { defaultValue: 'Loading coupons…' })
      : availableCount > 0
        ? t('checkout.coupon.select', { count: availableCount, defaultValue: `Select a coupon (${availableCount} available)` })
        : t('checkout.coupon.noneAvailable', { defaultValue: 'View coupons' })

  return (
    <div className="checkout-coupon-section coupon-picker" ref={rootRef}>
      <span className="checkout-coupon-label" id={`${listId}-label`}>
        <Tag size={13} className="checkout-coupon-label-icon" />
        <span>{t('checkout.coupon.label', { defaultValue: 'Coupon' })}</span>
      </span>

      {onApplyCode && (
        <form className="checkout-coupon-form coupon-picker__code" onSubmit={(e) => void submitCode(e)} noValidate>
          <div className="checkout-coupon-input-group">
            <input
              type="text"
              name="couponCode"
              className={`checkout-coupon-input${codeFeedback && !codeFeedback.ok ? ' checkout-coupon-input--error' : ''}`}
              placeholder={t('checkout.coupon.codePlaceholder', { defaultValue: 'Enter coupon code' })}
              aria-label={t('checkout.coupon.codePlaceholder', { defaultValue: 'Enter coupon code' })}
              value={codeInput}
              maxLength={40}
              onChange={(e) => {
                setCodeInput(e.target.value)
                if (codeFeedback) setCodeFeedback(null)
              }}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              disabled={codeBusy}
            />
            <button type="submit" className="checkout-coupon-apply-btn" disabled={!codeInput.trim() || codeBusy} aria-busy={codeBusy}>
              {t('checkout.apply', { defaultValue: 'APPLY' })}
            </button>
          </div>
        </form>
      )}

      {codeFeedback && (codeFeedback.ok ? Boolean(applied) : true) && (
        <div className={`checkout-coupon-message checkout-coupon-message--${codeFeedback.ok ? 'success' : 'error'}`} role={codeFeedback.ok ? 'status' : 'alert'} data-coupon-feedback={codeFeedback.ok ? 'success' : 'error'}>
          {codeFeedback.ok ? <Check size={13} /> : <AlertCircle size={13} />}
          <span>{codeFeedback.message}</span>
        </div>
      )}

      {/* Coupon list directly below the code field (in the flow, so it pushes the rest down instead of covering it). */}
      {showList && (
      <div className="coupon-picker__control">
        <button
          type="button"
          className={`coupon-picker__trigger${applied ? ' is-applied' : ''}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-labelledby={`${listId}-label ${listId}-value`}
          disabled={status === 'error' && options.length === 0}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="coupon-picker__trigger-text" id={`${listId}-value`}>
            {status === 'error' && options.length === 0 ? t('checkout.coupon.loadError', { defaultValue: 'Coupons could not be loaded' }) : triggerText}
          </span>
          <ChevronDown size={16} className="coupon-picker__chevron" aria-hidden="true" />
        </button>

        {open && (
          <ul className="coupon-picker__list" id={listId} role="listbox" aria-labelledby={`${listId}-label`}>
            {needsSignIn && (
              <li className="coupon-picker__signin" role="presentation">
                <Link to="/login" state={{ from: '/checkout' }}>
                  {t('checkout.coupon.signInLink', { defaultValue: 'Sign in to apply a coupon' })}
                </Link>
              </li>
            )}
            {options.map((o) => {
              const selectable = o.status === 'available'
              const selected = applied?.id === o.id
              const minimum = couponMinimumAmount(o, language, currency)
              return (
                <li
                  key={o.id}
                  role="option"
                  aria-selected={selected}
                  aria-disabled={!selectable}
                  tabIndex={selectable ? 0 : -1}
                  data-coupon-id={o.id}
                  data-status={o.status}
                  className={`coupon-picker__option${selectable ? '' : ' is-disabled'}${selected ? ' is-selected' : ''}`}
                  onClick={() => {
                    if (!selectable) return
                    setCodeFeedback(null)
                    onSelect(o)
                    setOpen(false)
                  }}
                  onKeyDown={(e) => {
                    if (!selectable || (e.key !== 'Enter' && e.key !== ' ')) return
                    e.preventDefault()
                    setCodeFeedback(null)
                    onSelect(o)
                    setOpen(false)
                  }}
                >
                  <span className="coupon-picker__value" dir="ltr">
                    {couponValueText(o, language, currency)}
                    <small>{t('coupons.off')}</small>
                  </span>
                  <span className="coupon-picker__info">
                    <span className="coupon-picker__name">{couponName(o, language)}</span>
                    <span className="coupon-picker__meta">
                      {scopeText(o)} · {minimum ? t('coupons.minOrder', { amount: minimum }) : t('coupons.anyOrder')}
                    </span>
                    <span className={`coupon-picker__reason coupon-picker__reason--${selectable ? 'ok' : 'blocked'}`}>{reasonText(o)}</span>
                  </span>
                  {selected && <Check size={16} className="coupon-picker__check" aria-hidden="true" />}
                </li>
              )
            })}
          </ul>
        )}
      </div>
      )}

      {applied && (
        <div className="checkout-coupon-applied-card" data-applied-coupon={applied.id}>
          <div className="checkout-coupon-applied-info">
            <span className="checkout-coupon-badge">{couponName(applied, language)}</span>
            <span className="checkout-coupon-discount-text" dir="ltr">
              -{money(applied.discount)}
            </span>
          </div>
          <button
            type="button"
            className="checkout-coupon-remove-btn"
            onClick={() => {
              setCodeFeedback(null)
              onRemove()
            }} aria-label={t('checkout.coupon.remove', { defaultValue: 'Remove coupon' })}>
            <X size={14} />
            <span>{t('checkout.coupon.remove', { defaultValue: 'Remove coupon' })}</span>
          </button>
        </div>
      )}

      {notice && (
        <div className="checkout-coupon-message checkout-coupon-message--error" role="alert">
          <AlertCircle size={13} />
          <span>{notice}</span>
        </div>
      )}
    </div>
  )
}

import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { useLocale } from '../../context/LocaleContext'
import { couponName, couponValueText, type StorefrontCoupon } from '../../../shared/services/couponService'
import './CouponAnnouncementBar.css'

/** Scrolling speed in pixels per second (the same for any number of coupons). */
const SPEED_PX_PER_SECOND = 60

interface CouponAnnouncementBarProps {
  /** Active promotions from the backend (Admin › Coupons). */
  coupons: StorefrontCoupon[]
}

/**
 * Green coupon announcement bar between the top information bar and the
 * navigation: every active coupon as "NAME — 20% OFF" (name in the site
 * language, flat amounts in the customer's currency), scrolling continuously
 * (right to left; left to right in Arabic) and pausing on hover or focus.
 *
 * The coupons are repeated until one run is at least as wide as the bar, and
 * that run is shown twice; moving by exactly one run makes the loop seamless
 * with no gap. Only the first set is read by screen readers.
 */
export const CouponAnnouncementBar = ({ coupons }: CouponAnnouncementBarProps) => {
  const { t, language, currency } = useLocale()
  const rtl = language === 'ar'
  const viewportRef = useRef<HTMLDivElement>(null)
  const setRef = useRef<HTMLSpanElement>(null)
  const [layout, setLayout] = useState({ repeats: 1, setWidth: 0 })

  // One set of coupons must be measured to know how many copies fill the bar.
  useLayoutEffect(() => {
    const viewport = viewportRef.current
    const set = setRef.current
    if (!viewport || !set) return
    const measure = () => {
      const setWidth = set.getBoundingClientRect().width
      if (!setWidth) return
      const repeats = Math.max(1, Math.ceil(viewport.clientWidth / setWidth))
      setLayout((prev) => (prev.repeats === repeats && Math.abs(prev.setWidth - setWidth) < 0.5 ? prev : { repeats, setWidth }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    observer.observe(set)
    return () => observer.disconnect()
  }, [coupons, language, currency])

  if (!coupons.length) return null

  const items = coupons.map((coupon) => (
    <Fragment key={coupon.id}>
      <span className="coupon-announce__item" data-coupon-id={coupon.id}>
        <span className="coupon-announce__name">{couponName(coupon, language)}</span>
        <span className="coupon-announce__dash" aria-hidden="true">—</span>
        <span className="coupon-announce__value">{t('coupons.announce.off', { value: couponValueText(coupon, language, currency) })}</span>
      </span>
      <span className="coupon-announce__sep" aria-hidden="true">✦</span>
    </Fragment>
  ))

  const runWidth = layout.setWidth * layout.repeats
  const copies = layout.repeats * 2
  const style = {
    '--coupon-announce-duration': `${Math.max(8, runWidth / SPEED_PX_PER_SECOND)}s`,
  } as React.CSSProperties

  return (
    <section className="coupon-announce" dir={rtl ? 'rtl' : 'ltr'} aria-label={t('coupons.sectionLabel')} data-coupon-count={coupons.length}>
      <div className="coupon-announce__viewport" ref={viewportRef}>
        <div className={`coupon-announce__track${layout.setWidth ? ' is-running' : ''}`} style={style}>
          {Array.from({ length: copies }, (_, i) => (
            <span key={i} className="coupon-announce__set" ref={i === 0 ? setRef : undefined} aria-hidden={i === 0 ? undefined : true}>
              {items}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}

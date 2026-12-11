import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useLocale } from '../../../context/LocaleContext'

/** Breadcrumb, page title and the cart's item count. */
export function CheckoutHeader({ cartCount }: { cartCount: number }) {
  const { t, language } = useLocale()
  return (
    <>
      {/* Breadcrumb Navigation */}
      <nav
        className="checkout-breadcrumb"
        aria-label={t('common.breadcrumb', { defaultValue: 'Breadcrumb' })}
      >
        <ol className="checkout-breadcrumb-list">
          <li className="checkout-breadcrumb-sep" aria-hidden="true">
            <ChevronRight size={12} />
          </li>
          <li className="checkout-breadcrumb-item">
            <Link to="/jerseys" className="checkout-breadcrumb-link">
              {language === 'ar' ? 'القمصان' : 'Jerseys'}
            </Link>
          </li>
          <li className="checkout-breadcrumb-sep" aria-hidden="true">
            <ChevronRight size={12} />
          </li>
          <li className="checkout-breadcrumb-item">
            <Link to="/shoes" className="checkout-breadcrumb-link">
              {language === 'ar' ? 'الأحذية' : 'Shoes'}
            </Link>
          </li>
          <li className="checkout-breadcrumb-sep" aria-hidden="true">
            <ChevronRight size={12} />
          </li>
          <li
            className="checkout-breadcrumb-item checkout-breadcrumb-current"
            aria-current="page"
          >
            {t('checkout.title', { defaultValue: 'Checkout' })}
          </li>
        </ol>
      </nav>

      {/* Page Header */}
      <div className="checkout-page-header">
        <h1 className="checkout-page-title">
          {t('checkout.title', { defaultValue: 'Checkout' })}
        </h1>
        {cartCount > 0 && (
          <span className="checkout-order-summary-badge">
            {t(
              cartCount === 1
                ? 'checkout.orderItems_one'
                : 'checkout.orderItems_other',
              {
                count: cartCount,
                defaultValue: `${cartCount} ${cartCount === 1 ? 'item' : 'items'}`,
              }
            )}
          </span>
        )}
      </div>
    </>
  )
}

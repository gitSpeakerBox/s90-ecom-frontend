import { useLocale } from '../../context/LocaleContext'
import { useDeliveryDays } from '../../../shared/services/shippingService'
import { WHATSAPP_CHAT_URL } from '../../constants/contact'
import { WhatsAppIcon } from '../common/WhatsAppIcon'
import { DeliveryEstimateCard } from './CheckoutSummaryExtras'
import './CartDrawerExtras.css'

/**
 * Cart drawer footer, directly above the free-shipping progress: estimated
 * delivery for the customer's selected (or detected) country. The same card and
 * dates as the checkout summary, from the delivery days saved in Admin › Settings ›
 * Shipping & Delivery. Not shown for a country without saved days (as at checkout).
 * Follows the country when the customer changes it.
 */
export function CartDrawerDeliveryEstimate() {
  const { country } = useLocale()
  const deliveryDays = useDeliveryDays(country.code)

  if (!deliveryDays) return null
  return (
    <div className="cart-drawer-delivery">
      <DeliveryEstimateCard days={deliveryDays} />
    </div>
  )
}

/** Cart drawer footer, below the checkout button: "Do you have any question? Contact us" (WhatsApp). */
export function CartDrawerContact() {
  const { t } = useLocale()

  return (
    <p className="cart-drawer-contact">
      <WhatsAppIcon size={16} className="cart-drawer-contact__icon" />
      <span>{t('cart.contactQuestion', { defaultValue: 'Do you have any question?' })}</span>{' '}
      <a
        href={WHATSAPP_CHAT_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="cart-drawer-contact__link"
        aria-label={t('cart.contactWhatsappLabel', { defaultValue: 'Contact us on WhatsApp (opens in a new tab)' })}
      >
        {t('cart.contactLink', { defaultValue: 'Contact us' })}
      </a>
    </p>
  )
}

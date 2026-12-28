import { useLocale } from '../../../context/LocaleContext'
import amex from '../../../assets/payment/amex.svg'
import applePay from '../../../assets/payment/apple-pay.svg'
import mastercard from '../../../assets/payment/mastercard.svg'
import visa from '../../../assets/payment/visa.svg'

/**
 * Only methods Ziina says its payment page takes. mada is not among them: add it
 * (with its official logo file) once Ziina confirms it for this merchant account.
 */
const METHODS = [
  { name: 'Apple Pay', src: applePay, width: 52 },
  { name: 'Visa', src: visa, width: 50 },
  { name: 'Mastercard', src: mastercard, width: 44 },
  { name: 'American Express', src: amex, width: 30 },
]

export function PaymentMethodLogos() {
  const { t } = useLocale()
  return (
    <div className="checkout-accepted-methods">
      <span className="checkout-accepted-title">{t('payment.acceptedMethods')}</span>
      {/* Brand marks keep one order in both languages. */}
      <ul className="checkout-accepted-list" dir="ltr">
        {METHODS.map((method) => (
          <li key={method.name}>
            <img src={method.src} alt={method.name} width={method.width} height={30} />
          </li>
        ))}
      </ul>
    </div>
  )
}

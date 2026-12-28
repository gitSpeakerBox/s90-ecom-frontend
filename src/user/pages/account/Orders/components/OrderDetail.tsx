import React from 'react'
import { Link } from 'react-router-dom'
import { Check, Clock, CreditCard, MapPin, Package } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { useOnlinePayment } from '../../../../services/paymentService'
import type { Order, OrderItem } from '../../../../../shared/types/order'
import { formatPrice } from '../../../../../shared/utils/formatters'
import { ProductImage } from '../../../../../shared/components/ProductImage/ProductImage'
import {
  ORDER_STEPS,
  canPayNow,
  formatOrderDate,
  itemOptionsText,
  orderMoney,
  orderStatusLabel,
  paymentStatusKey,
  stepIndexOf,
} from '../orders.model'
import type { OrderMoney } from '../orders.model'
import type { OrderItemsScroll } from '../useOrderItemsScroll'

type ItemsState = Omit<OrderItemsScroll, 'scrollRef'>
import { OrderStatusBadge } from './OrdersStatus'

/** One order's details: header, timeline, items, shipping address, payment and price summary. */
export const OrderDetail: React.FC<{
  order: Order
  items: ItemsState
  itemsScrollRef: React.Ref<HTMLDivElement>
}> = ({ order, items, itemsScrollRef }) => (
  <>
    <OrderDetailHeader order={order} />
    {!order.cancelled && <OrderTimeline order={order} />}

    {/* Main Grid: Items and Summary */}
    <div className="orders-detail-grid">
      <div className="orders-detail-main">
        <OrderItemsCard order={order} items={items} scrollRef={itemsScrollRef} />
      </div>

      <div className="orders-detail-sidebar">
        <OrderShippingAddress order={order} />
        <OrderPayment order={order} />
        <OrderPriceSummary order={order} />
      </div>
    </div>
  </>
)

const OrderDetailHeader: React.FC<{ order: Order }> = ({ order }) => {
  const { t, language } = useLocale()
  return (
    <div className="orders-detail-header">
      <div>
        <h1 className="orders-detail-title">{t('orders.detailsTitle')}</h1>
        <div className="orders-detail-meta">
          <span className="orders-id-tag">#{order.id}</span>
          <span className="orders-meta-divider">•</span>
          <span className="orders-date-text">
            {t('orders.placedOn')} {formatOrderDate(order.date, language)}
          </span>
        </div>
      </div>
      <OrderStatusBadge status={order.status} cancelled={order.cancelled} />
    </div>
  )
}

const OrderTimeline: React.FC<{ order: Order }> = ({ order }) => {
  const { t } = useLocale()
  const currentStepIdx = stepIndexOf(order.status)
  return (
    <section className="orders-card orders-timeline-card" aria-label={t('orders.timeline.title')}>
      <h2 className="orders-section-heading">
        <Clock size={16} />
        <span>{t('orders.timeline.title')}</span>
      </h2>
      <div className="orders-timeline-flow">
        {ORDER_STEPS.map((step, idx) => {
          const isCompleted = idx <= currentStepIdx
          const isCurrent = idx === currentStepIdx
          const timelineEvent = order.timeline.find((e) => e.status === step)
          return (
            <div
              key={step}
              className={`orders-timeline-node ${isCompleted ? 'completed' : ''} ${isCurrent ? 'current' : ''}`}
              aria-current={isCurrent ? 'step' : undefined}
            >
              <div className="timeline-node-marker">
                {isCompleted ? <Check size={13} strokeWidth={2.5} /> : <span className="marker-dot" />}
              </div>
              <div className="timeline-node-content">
                <span className="timeline-node-title">{orderStatusLabel(step, t)}</span>
                {timelineEvent?.date && (
                  <span className="timeline-node-date">
                    {timelineEvent.date}
                    {timelineEvent.time ? ` • ${timelineEvent.time}` : ''}
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** Items: the first 3 always; the rest collapsible on mobile, scrolling with a fade on desktop. */
const OrderItemsCard: React.FC<{
  order: Order
  items: ItemsState
  scrollRef: React.Ref<HTMLDivElement>
}> = ({ order, items, scrollRef }) => {
  const { t } = useLocale()
  const totalItems = order.items.length
  // Line amounts in the customer's currency at checkout (Qatar: QAR), with the order's own rate.
  const money = orderMoney(order)

  return (
    <section className="orders-card orders-items-card" aria-label={t('orders.itemsTitle')}>
      <h2 className="orders-section-heading orders-items-header">
        <Package size={16} />
        <span>
          {t('orders.itemsCount', {
            count: totalItems,
            defaultValue: `Items (${totalItems})`,
          })}
        </span>
      </h2>

      <div className="orders-items-wrapper">
        <div
          ref={scrollRef}
          className={`orders-items-scroll-container ${totalItems > 4 ? 'has-scroll' : ''}`}
          tabIndex={0}
          role="region"
          aria-label={t('orders.itemsAriaLabel', { defaultValue: 'Order items' })}
          onScroll={items.onScroll}
        >
          <div className="orders-items-table">
            <div className={`orders-items-primary ${totalItems <= 3 ? 'all-items' : ''}`}>
              {order.items.slice(0, 3).map((item, i) => (
                <OrderItemRow key={`${item.productSlug}-${i}`} item={item} money={money} />
              ))}
            </div>

            {totalItems > 3 && (
              <div className={`orders-items-collapsible ${items.expanded ? 'expanded' : ''}`}>
                <div className="orders-items-collapsible-inner">
                  {order.items.slice(3).map((item, i) => (
                    <OrderItemRow key={`${item.productSlug}-${i + 3}`} item={item} money={money} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {totalItems > 4 && items.hasMoreBelow && <div className="orders-items-fade-bottom" aria-hidden="true" />}

        {totalItems > 3 && (
          <button
            type="button"
            className="orders-toggle-items-btn"
            onClick={items.toggleExpanded}
            aria-expanded={items.expanded}
          >
            {items.expanded
              ? t('orders.showLess', { defaultValue: 'Show less' })
              : t('orders.showAllItems', {
                  count: totalItems,
                  defaultValue: `Show all ${totalItems} items`,
                })}
          </button>
        )}
      </div>
    </section>
  )
}

const OrderItemRow: React.FC<{ item: OrderItem; money: OrderMoney }> = ({ item, money }) => {
  const { t, language } = useLocale()
  return (
    <div className="orders-item-row">
      <ProductImage src={item.productImage} alt={item.productName} className="orders-item-img" />
      <div className="orders-item-info">
        <Link to={`/product/${item.productSlug}`} className="orders-item-name">
          {item.productName}
        </Link>
        <div className="orders-item-details">
          <span>
            {t('orders.size')}: <strong>{item.size}</strong>
          </span>
          <span>•</span>
          <span>
            {t('orders.quantity')}: <strong>{item.quantity}</strong>
          </span>
        </div>
        {item.customization && <p className="orders-item-options">{itemOptionsText(item.customization, t)}</p>}
      </div>
      <div className="orders-item-price">{formatPrice(money.amount(item.price * item.quantity), language, money.currency, { alreadyConverted: true })}</div>
    </div>
  )
}

const OrderShippingAddress: React.FC<{ order: Order }> = ({ order }) => {
  const { t } = useLocale()
  const address = order.shippingAddress
  return (
    <section className="orders-card" aria-label={t('orders.shippingAddress')}>
      <h2 className="orders-section-heading">
        <MapPin size={16} />
        <span>{t('orders.shippingAddress')}</span>
      </h2>
      <div className="orders-address-block">
        <p className="address-name">{address.fullName}</p>
        <p className="address-line">{address.street}</p>
        <p className="address-line">
          {address.city}, {address.country}
        </p>
        {address.postalCode && <p className="address-line">{address.postalCode}</p>}
        {address.phone && <p className="address-phone">{address.phone}</p>}
      </div>
    </section>
  )
}

const OrderPayment: React.FC<{ order: Order }> = ({ order }) => {
  const { t } = useLocale()
  const online = useOnlinePayment()
  // An unpaid checkout order can be paid online; a payment-link order is paid on its link page.
  const payOnline =
    online === true && !order.cancelled && !order.paymentLink && order.source !== 'admin-manual' && order.paymentStatus === 'pending' && !/cash on delivery/i.test(order.paymentMethod)
  return (
    <section className="orders-card" aria-label={t('orders.paymentMethod')}>
      <h2 className="orders-section-heading">
        <CreditCard size={16} />
        <span>{t('orders.paymentMethod')}</span>
      </h2>
      <p className="orders-payment-text">{order.paymentMethod}</p>
      {order.paymentStatus && (
        <p className="orders-payment-status">
          {t('orders.paymentStatusLabel')}:{' '}
          <strong className={`orders-payment-status__value is-${order.paymentStatus}`}>
            {t(paymentStatusKey(order))}
          </strong>
        </p>
      )}
      {canPayNow(order) && order.paymentLink && (
        <a className="orders-pay-link" href={order.paymentLink.url}>
          {t('orders.payNow')}
        </a>
      )}
      {payOnline && (
        <Link className="orders-pay-link" to={`/checkout/return?order=${encodeURIComponent(order.id)}`}>
          {t('orders.payNow')}
        </Link>
      )}
    </section>
  )
}

const OrderPriceSummary: React.FC<{ order: Order }> = ({ order }) => {
  const { t, language } = useLocale()
  // In the customer's currency at checkout (Qatar: QAR), with the order's own rate.
  const money = orderMoney(order)
  const show = (stored: number) => formatPrice(money.amount(stored), language, money.currency, { alreadyConverted: true })
  return (
    <section className="orders-card" aria-label={t('orders.priceSummary')}>
      <h2 className="orders-section-heading">
        <span>{t('orders.priceSummary')}</span>
      </h2>
      <div className="orders-price-rows">
        <div className="price-row">
          <span>{t('orders.subtotal')}</span>
          <span>{show(order.subtotal)}</span>
        </div>
        <div className="price-row">
          <span>{t('orders.shipping')}</span>
          <span>
            {order.shippingFee === 0
              ? t('orders.freeShipping')
              : formatPrice(money.shippingFee, language, money.currency, { alreadyConverted: true })}
          </span>
        </div>
        <div className="price-row total-row">
          <span>{t('orders.total')}</span>
          <span className="price-total-val">{formatPrice(money.total, language, money.currency, { alreadyConverted: true })}</span>
        </div>
      </div>
    </section>
  )
}

import React from 'react'
import { useOrders } from './useOrders'
import {
  OrderNotFound,
  OrdersEmpty,
  OrdersLoadError,
  OrdersLoading,
  OrdersTopNav,
} from './components/OrdersStatus'
import { OrdersCategoryTabs, OrdersHeader, OrdersStatusFilter } from './components/OrdersFilters'
import { OrderCard } from './components/OrderCard'
import { OrdersPagination } from './components/OrdersPagination'
import { OrderDetail } from './components/OrderDetail'
import './Orders.css'

/**
 * The signed-in customer's orders (/orders, /track-order) and one order's
 * details (/orders/:orderId, /track-order/:orderId). View only: state, data and
 * actions come from useOrders.
 */
export const Orders: React.FC = () => {
  const page = useOrders()
  const { orderId, list, detail } = page

  /* Detail view (/track-order/:orderId) */
  if (orderId) {
    if (list.loading) {
      return (
        <div className="orders-page-container">
          <OrdersLoading label="Loading order..." />
        </div>
      )
    }

    return (
      <div className="orders-page-container">
        <OrdersTopNav onBack={page.goBack} />
        {detail.order ? (
          <OrderDetail order={detail.order} items={detail.items} itemsScrollRef={detail.items.scrollRef} />
        ) : (
          <OrderNotFound orderId={orderId} listPath={detail.listPath} />
        )}
      </div>
    )
  }

  /* List view (/track-order or /orders) */
  return (
    <div className="orders-page-container">
      <OrdersTopNav onBack={page.goBack} />
      <OrdersHeader search={page.search} />
      <OrdersCategoryTabs tabs={page.tabs} />
      <OrdersStatusFilter status={page.status} rowRef={page.statusRowRef} selectedChipRef={page.selectedChipRef} />

      {list.loading ? (
        <OrdersLoading label="Loading orders..." />
      ) : list.loadError ? (
        <OrdersLoadError message={list.loadError} onRetry={list.retry} />
      ) : !list.hasResults ? (
        <OrdersEmpty onClearFilters={list.isAnyFilterActive ? list.clearAllFilters : undefined} />
      ) : (
        <>
          <div className="orders-list">
            {list.orders.map((order) => (
              <OrderCard key={order.id} order={order} detailPath={list.detailPath(order.id)} />
            ))}
          </div>
          <OrdersPagination pagination={page.pagination} />
        </>
      )}
    </div>
  )
}

export default Orders

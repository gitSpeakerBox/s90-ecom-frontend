import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bell, Eye, Pencil, Plus, ShoppingBag } from 'lucide-react'
import type { Order } from '../../shared/types/order'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { ResultCount, SearchInput, SegmentedControl, SelectFilter } from '../components/Filters'
import { DataTable } from '../components/DataTable'
import { sortRows, stop } from '../utils/table'
import type { Column } from '../utils/table'
import { Pagination } from '../components/Pagination'
import { EmptyState } from '../components/EmptyState'
import { OrderStatusBadge, PaymentMethodBadge } from '../components/StatusBadge'
import { OrderDetailDrawer } from './OrderDetailDrawer'
import { ManualOrderModal } from './ManualOrderModal'
import { useAdminData } from '../context/AdminDataContext'
import { usePagination } from '../hooks/usePagination'
import { useMarkNewOrdersReadOnOpen, useNewOrders } from '../hooks/useNewOrders'
import {
  NEW_ORDER_STATUS,
  earliestOrderDate,
  getPaymentStatus,
  listOrders,
  orderCreatedTime,
  orderUnits,
  sortByDateDesc,
} from '../services/orderAdminService'
import { isInRange, resolvePreset } from '../utils/dateRange'
import { ORDER_STATUSES } from '../utils/status'
import { formatDate, includesText, money, num } from '../utils/format'
import type { DatePreset } from '../types/admin'
import './OrdersPage.css'

type StatusFilter = 'all' | Order['status']

/** Fixed page size for the Orders table (no rows-per-page selector). */

const DATE_OPTIONS = [
  { value: 'all', label: 'Any date' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '12m', label: 'Last 12 months' },
]

export function OrdersPage() {
  useAdminData() // subscribe: re-render after every admin commit
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [payment, setPayment] = useState('all')
  const [date, setDate] = useState('all')
  const [manualOpen, setManualOpen] = useState(false)
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({ key: 'date', dir: 'desc' })

  const all = listOrders()

  const statusOptions = [
      { value: 'all' as StatusFilter, label: `All · ${all.length}` },
      ...ORDER_STATUSES.map((s) => ({
        value: s as StatusFilter,
        label: `${s} · ${all.filter((o) => o.status === s).length}`,
      })),
    ]

  const columns: Column<Order>[] = [
    {
      key: 'id',
      card: 'title',
      header: 'Order ID',
      render: (o) => <span className="adm-cell-primary adm-mono">{o.id}</span>,
      sortValue: (o) => o.id,
      nowrap: true,
      width: 112,
    },
    {
      key: 'customer',
      card: 'full',
      header: 'Customer',
      render: (o) => (
        <div className="adm-order-customer">
          <div className="adm-cell-primary adm-truncate" title={o.shippingAddress.fullName}>
            {o.shippingAddress.fullName}
          </div>
          <div className="adm-cell-secondary adm-truncate" title={o.customerEmail ?? 'No email recorded on this order'}>
            {o.customerEmail ?? 'No email'}
          </div>
          <div className="adm-cell-secondary adm-truncate">{o.shippingAddress.phone ?? '—'}</div>
        </div>
      ),
      sortValue: (o) => o.shippingAddress.fullName,
    },
    { key: 'date', header: 'Date', render: (o) => formatDate(o.date), sortValue: (o) => orderCreatedTime(o), nowrap: true, width: 104 },
    {
      key: 'items',
      header: 'Items',
      render: (o) => <span className="adm-num">{num(orderUnits(o))}</span>,
      sortValue: (o) => orderUnits(o),
      align: 'right',
      width: 72,
    },
    {
      key: 'total',
      header: 'Total',
      render: (o) => <span className="adm-num adm-cell-primary">{money(o.total)}</span>,
      sortValue: (o) => o.total,
      align: 'right',
      nowrap: true,
      width: 112,
    },
    {
      key: 'payment',
      header: 'Payment',
      // Payment method only; the payment status is shown in the order details (and the payment filter still uses it).
      render: (o) => <PaymentMethodBadge method={o.paymentMethod} />,
      sortValue: (o) => o.paymentMethod.toLowerCase(),
      width: 150,
    },
    {
      key: 'status',
      card: 'badge',
      header: 'Status',
      render: (o) => <OrderStatusBadge status={o.status} />,
      sortValue: (o) => ORDER_STATUSES.indexOf(o.status),
      width: 140,
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      align: 'right',
      width: 92,
      render: (o) => (
        <div className="adm-order-actions">
          <button
            type="button"
            className="adm-icon-btn adm-icon-btn--bordered"
            title="Edit Order"
            aria-label={`Edit order ${o.id}`}
            onClick={(e) => {
              stop(e)
              openOrder(o.id, true)
            }}
          >
            <Pencil size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="adm-icon-btn adm-icon-btn--bordered"
            title="View Order"
            aria-label={`View order ${o.id}`}
            onClick={(e) => {
              stop(e)
              openOrder(o.id)
            }}
          >
            <Eye size={15} aria-hidden="true" />
          </button>
        </div>
      ),
    },
  ]

  const filtered = (() => {
    const range = date === 'all' ? null : resolvePreset(date as DatePreset, { earliest: earliestOrderDate() })
    const rows = all.filter((o) => {
      if (status !== 'all' && o.status !== status) return false
      if (payment !== 'all' && getPaymentStatus(o) !== payment) return false
      if (range && !isInRange(o.date, range)) return false
      return includesText(
        [
          o.id,
          o.shippingAddress.fullName,
          o.shippingAddress.phone,
          o.shippingAddress.city,
          o.paymentMethod,
          ...o.items.map((i) => i.productName),
        ],
        query
      )
    })
    // Newest first by creation time (ties: newer ID first); a column sort is applied on top (stable).
    return sortRows(sortByDateDesc(rows), columns, sort)
    // columns are stable in behaviour; sorting depends on `sort` only
  })()

  const pagination = usePagination(filtered, JSON.stringify([query, status, payment, date]))
  const newOrders = useNewOrders()
  useMarkNewOrdersReadOnOpen()
  const selectedId = params.get('order')
  const selected = selectedId ? (all.find((o) => o.id === selectedId) ?? null) : null

  /** View an order; with `edit`, the details open on its editable fields (fulfilment status). */
  function openOrder(id: string, edit = false) {
    const next = new URLSearchParams(params)
    next.set('order', id)
    if (edit) next.set('edit', '1')
    else next.delete('edit')
    setParams(next)
  }

  function closeOrder() {
    const next = new URLSearchParams(params)
    next.delete('order')
    next.delete('edit')
    setParams(next, { replace: true })
  }

  const hasFilters = query || status !== 'all' || payment !== 'all' || date !== 'all'

  return (
    <div className="adm-stack">
      <PageHeader
        title="Orders"
        subtitle="Track and manage customer orders, payment and fulfilment status."
        actions={
          <>
          <button
            type="button"
            className="adm-icon-btn adm-icon-btn--bordered adm-order-bell"
            onClick={() => {
              setStatus(NEW_ORDER_STATUS)
              pagination.setPage(1)
            }}
            aria-label={
              newOrders.length
                ? `${newOrders.length} unread new order${newOrders.length === 1 ? '' : 's'} — show new orders`
                : 'No unread new orders — show new orders'
            }
            title={`Unread new orders (status “${NEW_ORDER_STATUS}”). Opening this page marks them as read.`}
          >
            <Bell size={18} aria-hidden="true" />
            {newOrders.length > 0 && (
              <span className="adm-order-bell__count adm-num" aria-hidden="true">
                {newOrders.length > 99 ? '99+' : newOrders.length}
              </span>
            )}
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => setManualOpen(true)}>
            <Plus size={16} aria-hidden="true" /> Manual Order
          </button>
          </>
        }
      />

      

      <Card flush>
        <div className="adm-toolbar">
          <SegmentedControl label="Filter by status" value={status} onChange={setStatus} options={statusOptions} />
        </div>
        <div className="adm-toolbar">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search order ID, customer, phone, product…"
            label="Search orders"
          />
          <SelectFilter
            label="Payment status"
            value={payment}
            onChange={setPayment}
            options={[
              { value: 'all', label: 'Any payment' },
              { value: 'Paid', label: 'Paid' },
              { value: 'Unpaid (COD)', label: 'Unpaid · COD' },
              { value: 'Awaiting payment', label: 'Awaiting payment' },
            ]}
          />
          <SelectFilter label="Order date" value={date} onChange={setDate} options={DATE_OPTIONS} />
          {hasFilters && (
            <button
              type="button"
              className="adm-btn adm-btn--sm adm-btn--ghost"
              onClick={() => {
                setQuery('')
                setStatus('all')
                setPayment('all')
                setDate('all')
              }}
            >
              Clear filters
            </button>
          )}
          <span className="adm-toolbar__spacer" />
          <ResultCount shown={filtered.length} total={all.length} noun="orders" />
        </div>
        <DataTable
          caption="Orders"
          className="adm-orders-table"
          // Eight columns: cards below 880px of table width (tablets, small laptops with the sidebar).
          cardBelow={880}
          columns={columns}
          rows={pagination.pageItems}
          rowKey={(o) => o.id}
          onRowClick={(o) => openOrder(o.id)}
          sortState={sort}
          onSortChange={setSort}
          empty={
            <EmptyState
              icon={ShoppingBag}
              title="No orders match these filters"
              text="Adjust the search or filters to see more orders."
            />
          }
        />
        <Pagination state={pagination} noun="orders" />
      </Card>

      <ManualOrderModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        onCreated={() => {
          // Show the new order: it is the newest, so it heads page 1 once filters are cleared.
          setManualOpen(false)
          setQuery('')
          setStatus('all')
          setPayment('all')
          setDate('all')
          pagination.setPage(1)
        }}
      />
      <OrderDetailDrawer order={selected} onClose={closeOrder} editing={params.get('edit') === '1'} />
    </div>
  )
}

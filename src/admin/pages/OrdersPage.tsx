import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bell, Eye, Pencil, Plus, ShoppingBag } from 'lucide-react'
import type { Order } from '../../shared/types/order'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { ResultCount, SearchInput, SegmentedControl, SelectFilter } from '../components/Filters'
import { DataTable } from '../components/DataTable'
import { stop } from '../utils/table'
import type { Column } from '../utils/table'
import { Pagination } from '../components/Pagination'
import { EmptyState } from '../components/EmptyState'
import { OrderStatusBadge, PaymentMethodBadge } from '../components/StatusBadge'
import { OrderDetailDrawer } from './OrderDetailDrawer'
import { ManualOrderModal } from './ManualOrderModal'
import { useAdminData } from '../context/AdminDataContext'
import { ADMIN_PAGE_SIZE, type PaginationState } from '../hooks/usePagination'
import { useAdminQuery, type LoadState } from '../hooks/useAdminQuery'
import { useMarkNewOrdersReadOnOpen, useNewOrders } from '../hooks/useNewOrders'
import { NEW_ORDER_STATUS, fetchAdminOrder, fetchPaymentAttention, orderCreatedTime, orderUnits } from '../services/orderAdminService'
import { fetchReportOrderPage, toOrders, type ReportFilters, type ReportSortKey } from '../services/orderReportService'
import { fromApiOrder } from '../../shared/services/orderMapping'
import { OrdersLoadNotice, OrdersUnavailableState } from '../components/OrdersLoadNotice'
import { resolvePreset } from '../utils/dateRange'
import { ORDER_STATUSES } from '../utils/status'
import { formatDate, money, num, todayISO } from '../utils/format'
import type { DatePreset, PaymentStatus } from '../types/admin'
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

/** Orders › Needs attention: what is wrong with a payment, in a few words. */
const ATTENTION_TEXT: Record<string, string> = {
  expired_unconfirmed: 'Payment page expired without a confirmed result',
  cancelled_at_provider: 'Cancelled at Ziina — check before releasing',
  unknown_status: 'Ziina returned an unknown status',
  paid_after_cancellation: 'Paid after the order was cancelled',
  duplicate_payment: 'Possible double payment',
  paid_after_manual_update: 'Paid after being marked failed by hand',
  paid_after_release: 'A released attempt was paid',
  coupon_not_redeemed: 'Paid with a coupon no longer available',
  amount_or_currency_mismatch: 'Amount or currency does not match',
}

export function OrdersPage() {
  // Subscribes: re-renders after every admin commit; notification state for the bell.
  const { ordersError, ordersLoading, ordersLoaded, refreshOrders } = useAdminData()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  // The search is sent to the server once typing pauses.
  const [search, setSearch] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setSearch(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])
  const [status, setStatus] = useState<StatusFilter>('all')
  const [payment, setPayment] = useState<PaymentStatus | 'all'>('all')
  const [date, setDate] = useState('all')
  const [manualOpen, setManualOpen] = useState(false)
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({ key: 'date', dir: 'desc' })
  const [page, setPage] = useState(1)

  // The whole order history, filtered, sorted and paged by the server (GET /api/admin/reports/orders).
  const today = todayISO()
  const filters: ReportFilters = { range: date === 'all' ? null : resolvePreset(date as DatePreset), status, paymentStatus: payment, search }
  const list = useAdminQuery(`${JSON.stringify([search, status, payment, date, today])}|${page}|${sort.key}|${sort.dir}`, () =>
    fetchReportOrderPage(filters, { page, limit: ADMIN_PAGE_SIZE, sort: sort.key as ReportSortKey, dir: sort.dir, counts: true })
  )
  // While another page, sort or filter loads, the previous rows stay on screen (never an empty flash).
  const shown = list.data ?? (list.loading && !list.error ? list.latest : null)
  // Mapped on every render, so product links follow the catalog once it has loaded.
  const rows = shown ? toOrders(shown.apiOrders) : []
  if (list.data && page > list.data.totalPages) setPage(list.data.totalPages)
  const counts = (list.data ?? list.latest)?.statusCounts

  const statusOptions = [
      { value: 'all' as StatusFilter, label: counts ? `All · ${num(counts.total)}` : 'All' },
      ...ORDER_STATUSES.map((s) => ({
        value: s as StatusFilter,
        label: counts ? `${s} · ${num(counts.byStatus[s])}` : s,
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

  const pagination: PaginationState<Order> = {
    page,
    pageSize: ADMIN_PAGE_SIZE,
    totalPages: shown?.totalPages ?? 1,
    total: shown?.total ?? 0,
    pageItems: rows,
    setPage,
  }
  /** Any filter change starts again from page 1. */
  const resetPage = <V,>(setter: (v: V) => void) => (v: V) => {
    setter(v)
    setPage(1)
  }
  const newOrders = useNewOrders()
  useMarkNewOrdersReadOnOpen()
  const selectedId = params.get('order')
  // The open order is loaded by its number, so it opens from any page or a shared link, and it stays open
  // with its latest copy after an update even when it no longer matches the filters. The row's copy shows meanwhile.
  const detail = useAdminQuery(`order:${selectedId ?? ''}`, () => (selectedId ? fetchAdminOrder(selectedId) : Promise.resolve(null)))
  const fetched = detail.data ? fromApiOrder(detail.data) : null
  const selected = selectedId ? ((fetched?.id === selectedId ? fetched : null) ?? rows.find((o) => o.id === selectedId) ?? null) : null
  const notificationState: LoadState = { loading: ordersLoading, error: ordersError, loaded: ordersLoaded, retry: () => void refreshOrders() }
  // Read again when the open order changes or closes, so a resolved item leaves the list.
  const attention = useAdminQuery(`payment-attention:${selectedId ?? ''}`, fetchPaymentAttention)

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
              setPage(1)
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

      <OrdersLoadNotice state={list} unavailable="The order list is unavailable." stale="The list shows the last successful load and may be outdated." />
      {ordersError && !list.error && (
        <OrdersLoadNotice state={notificationState} unavailable="New-order notifications are unavailable." stale="New-order notifications may be outdated." />
      )}

      {(attention.latest?.length ?? 0) > 0 && (
        <Card>
          <h2 className="adm-attention__title">Needs attention ({attention.latest!.length})</h2>
          <ul className="adm-attention">
            {attention.latest!.map((item) => (
              <li key={item.paymentId}>
                <button type="button" className="adm-btn adm-btn--sm" onClick={() => openOrder(item.orderNumber)}>
                  {item.orderNumber}
                </button>
                <span>{ATTENTION_TEXT[item.problem] ?? item.problem.replace(/_/g, ' ')}</span>
                <span className="adm-num">
                  {item.currency} {item.amount.toFixed(2)}
                </span>
                <span className="adm-muted">{formatDate(item.since.slice(0, 10))}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card flush>
        <div className="adm-toolbar">
          <SegmentedControl label="Filter by status" value={status} onChange={resetPage(setStatus)} options={statusOptions} />
        </div>
        <div className="adm-toolbar">
          <SearchInput
            value={query}
            onChange={resetPage(setQuery)}
            placeholder="Search order ID, customer, phone, product…"
            label="Search orders"
          />
          <SelectFilter
            label="Payment status"
            value={payment}
            onChange={resetPage((v: string) => setPayment(v as PaymentStatus | 'all'))}
            options={[
              { value: 'all', label: 'Any payment' },
              { value: 'Paid', label: 'Paid' },
              { value: 'Awaiting payment', label: 'Awaiting payment' },
              { value: 'Unpaid (Cash on Delivery)', label: 'Unpaid (Cash on Delivery)' },
              { value: 'Payment failed', label: 'Payment failed' },
              { value: 'Refunded', label: 'Refunded' },
              { value: 'Payment cancelled', label: 'Payment cancelled' },
            ]}
          />
          <SelectFilter label="Order date" value={date} onChange={resetPage(setDate)} options={DATE_OPTIONS} />
          {hasFilters && (
            <button
              type="button"
              className="adm-btn adm-btn--sm adm-btn--ghost"
              onClick={() => {
                setQuery('')
                setStatus('all')
                setPayment('all')
                setDate('all')
                setPage(1)
              }}
            >
              Clear filters
            </button>
          )}
          <span className="adm-toolbar__spacer" />
          {/* No count until the list has loaded: a failed load is not "0 orders". */}
          {list.data && counts && <ResultCount shown={list.data.total} total={counts.total} noun="orders" />}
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
          onSortChange={(s) => {
            setSort(s)
            setPage(1)
          }}
          empty={
            list.loaded ? (
              <EmptyState
                icon={ShoppingBag}
                title="No orders match these filters"
                text="Adjust the search or filters to see more orders."
              />
            ) : (
              <OrdersUnavailableState state={list} />
            )
          }
        />
        {shown && <Pagination state={pagination} noun="orders" />}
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
          setPage(1)
        }}
      />
      <OrderDetailDrawer order={selected} onClose={closeOrder} editing={params.get('edit') === '1'} />
    </div>
  )
}

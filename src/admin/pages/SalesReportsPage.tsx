import { useEffect, useState } from 'react'
import { Eye, FileDown, ReceiptText } from 'lucide-react'
import type { Order, OrderStatus } from '../../shared/types/order'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { Dialog } from '../components/Dialog'
import { ResultCount, SearchInput, SelectFilter } from '../components/Filters'
import { DataTable } from '../components/DataTable'
import type { Column, SortState } from '../utils/table'
import { Pagination } from '../components/Pagination'
import { EmptyState } from '../components/EmptyState'
import { OrdersLoadNotice, OrdersUnavailableState } from '../components/OrdersLoadNotice'
import { OrderStatusBadge, PaymentStatusBadge } from '../components/StatusBadge'
import { useAdminData } from '../context/AdminDataContext'
import { ADMIN_PAGE_SIZE, type PaginationState } from '../hooks/usePagination'
import { useAdminQuery, type LoadState } from '../hooks/useAdminQuery'
import { errorMessage } from '../../shared/api/client'
import { getPaymentStatus, orderUnits } from '../services/orderAdminService'
import { convertOrderAmount, displayOrderAmount, REPORT_CURRENCY_SYMBOL, orderDiscount } from '../services/salesReportService'
import { fetchAllReportOrders, fetchReportOrders, fetchSalesSummary, paymentMethodTypes, reportFiltersKey } from '../services/orderReportService'
import type { ReportFilters, ReportSortKey } from '../services/orderReportService'
import type { PaymentMethodType } from '../services/salesReportService'
import { buildSalesReportPdf } from '../services/salesReportPdf'
import { downloadPdf } from '../utils/pdf'
import { REPORT_PRESETS, describeRange, resolvePreset } from '../utils/dateRange'
import { ORDER_STATUSES, ORDER_STATUS_META } from '../utils/status'
import { BASE_REVENUE_CURRENCY, REVENUE_CURRENCIES } from '../utils/revenueCurrency'
import type { RevenueCurrency } from '../utils/revenueCurrency'
import { formatDate, num, toISODate, todayISO } from '../utils/format'
import type { DatePreset } from '../types/admin'
import { ProductImage } from '../../shared/components/ProductImage/ProductImage'
import './SalesReportsPage.css'


export function SalesReportsPage() {
  const { notify } = useAdminData()
  const today = todayISO()
  const [query, setQuery] = useState('')
  // The search is sent to the server once typing pauses.
  const [search, setSearch] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setSearch(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])
  const [preset, setPreset] = useState<DatePreset>('all')
  const [custom, setCustom] = useState(() => ({ from: today, to: today }))
  const [payment, setPayment] = useState<PaymentMethodType | 'all'>('all')
  const [status, setStatus] = useState<OrderStatus | 'all'>('all')
  const [currency, setCurrency] = useState<RevenueCurrency>(BASE_REVENUE_CURRENCY)
  const [sort, setSort] = useState<SortState>({ key: 'date', dir: 'desc' })
  const [page, setPage] = useState(1)
  const [viewId, setViewId] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  // Calculated, filtered, sorted and paged by the server over every matching order.
  const filters: ReportFilters = { range: preset === 'all' ? null : resolvePreset(preset, { custom }), status, payment, query: search }
  const filtersKey = `${reportFiltersKey(filters)}|${today}`
  const summary = useAdminQuery(filtersKey, () => fetchSalesSummary(filters, { top: 1 }))
  const list = useAdminQuery(`${filtersKey}|${page}|${sort.key}|${sort.dir}`, () =>
    fetchReportOrders(filters, { page, limit: ADMIN_PAGE_SIZE, sort: sort.key as ReportSortKey, dir: sort.dir })
  )
  const store = (summary.data ?? summary.latest)?.store
  const range = resolvePreset(preset, { earliest: store?.earliestOrderDate ?? undefined, custom })
  const rangeLabel = describeRange(range)
  // While the next page or sort loads, the previous rows stay on screen (never an empty flash).
  const shown = list.data ?? (list.loading && !list.error ? list.latest : null)
  const rows = shown?.orders ?? []
  if (list.data && page > list.data.totalPages) setPage(list.data.totalPages)
  const loaded = list.loaded && summary.loaded
  // One banner for both requests; Retry repeats every request that failed.
  const loadState: LoadState = {
    loading: list.loading || summary.loading,
    error: list.error ?? summary.error,
    loaded,
    retry: () => {
      if (list.error) list.retry()
      if (summary.error) summary.retry()
    },
  }

  const columns: Column<Order>[] = [
    {
      key: 'customer',
      card: 'title',
      header: 'Customer Name',
      render: (o) => <span className="adm-cell-primary">{o.shippingAddress.fullName || '—'}</span>,
      sortValue: (o) => o.shippingAddress.fullName.toLowerCase(),
    },
    { key: 'id', header: 'Order ID', render: (o) => <span className="adm-num">{o.id}</span>, sortValue: (o) => o.id },
    { key: 'date', header: 'Date', render: (o) => formatDate(o.date), sortValue: (o) => o.date },
    {
      key: 'payment',
      card: 'full',
      header: 'Payment Method',
      render: (o) => <span className="adm-sales-payment">{o.paymentMethod || '—'}</span>,
      sortValue: (o) => o.paymentMethod,
    },
    {
      key: 'discount',
      header: 'Discount',
      align: 'right',
      render: (o) => {
        const d = orderDiscount(o)
        return <span className={`adm-num ${d ? '' : 'adm-muted'}`}>{displayOrderAmount(o, d, currency)}</span>
      },
      sortValue: (o) => convertOrderAmount(o, orderDiscount(o), currency),
    },
    {
      key: 'status',
      card: 'badge',
      header: 'Order Status',
      render: (o) => <OrderStatusBadge status={o.status} />,
      sortValue: (o) => ORDER_STATUSES.indexOf(o.status),
    },
    {
      key: 'total',
      header: 'Total Amount',
      align: 'right',
      render: (o) => <span className="adm-num adm-cell-primary">{displayOrderAmount(o, o.total, currency)}</span>,
      sortValue: (o) => convertOrderAmount(o, o.total, currency),
    },
    {
      key: 'view',
      header: 'View',
      align: 'center',
      render: (o) => (
        <button
          type="button"
          className="adm-icon-btn"
          title="View order details"
          aria-label={`View order ${o.id}`}
          onClick={() => setViewId(o.id)}
        >
          <Eye size={16} aria-hidden="true" />
        </button>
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
  const viewing = viewId ? (rows.find((o) => o.id === viewId) ?? null) : null
  const resetPage = <V,>(setter: (v: V) => void) => (v: V) => {
    setter(v)
    setPage(1)
  }
  const hasFilters = Boolean(query.trim()) || preset !== 'all' || payment !== 'all' || status !== 'all'

  const activeFilters = [
    search && `Search: “${search}”`,
    payment !== 'all' && `Payment method: ${payment}`,
    status !== 'all' && `Order status: ${ORDER_STATUS_META[status].label}`,
  ].filter(Boolean) as string[]

  /** Every matching order (fetched only now, page by page) with the server's totals for the same filters. */
  const exportPdf = async () => {
    setExporting(true)
    try {
      const [orders, totals] = await Promise.all([
        fetchAllReportOrders(filters, sort.key as ReportSortKey, sort.dir),
        fetchSalesSummary(filters, { top: 1 }).then((r) => r.totals),
      ])
      const bytes = buildSalesReportPdf({ orders, totals, currency, rangeLabel, filters: activeFilters })
      downloadPdf(`s90-sales-report_${toISODate(range.start)}_to_${toISODate(range.end)}_${currency}.pdf`, bytes)
    } catch (err) {
      notify(`The PDF could not be created: ${errorMessage(err)}`, 'error')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="adm-stack">
      <PageHeader title="Sales Reports" subtitle={`Orders placed ${rangeLabel}`} />

      <OrdersLoadNotice state={loadState} unavailable="The sales report is unavailable." stale="The report shows the orders from the last successful load and may be outdated." />

      <Card flush>
        <div className="adm-toolbar adm-sales-toolbar">
          <SearchInput
            value={query}
            onChange={resetPage(setQuery)}
            placeholder="Search customer name or order ID…"
            label="Search customer name or order ID"
          />
          <SelectFilter
            label="Date range"
            value={preset}
            onChange={resetPage((v: string) => {
              // A new custom range starts at the store's first order.
              if (v === 'custom' && custom.from === today && custom.to === today && store?.earliestOrderDate) setCustom({ from: store.earliestOrderDate, to: today })
              setPreset(v as DatePreset)
            })}
            options={REPORT_PRESETS.map((p) => ({ value: p.value, label: p.value === 'all' ? 'All dates' : p.value === 'custom' ? 'Custom range' : `Last ${p.label}` }))}
          />
          {preset === 'custom' && (
            <div className="adm-date-inputs">
              <label className="adm-sr-only" htmlFor="sales-from">
                From
              </label>
              <input
                id="sales-from"
                type="date"
                className="adm-input"
                value={custom.from}
                max={custom.to}
                onChange={(e) => e.target.value && resetPage(setCustom)({ ...custom, from: e.target.value })}
              />
              <span className="adm-muted">to</span>
              <label className="adm-sr-only" htmlFor="sales-to">
                To
              </label>
              <input
                id="sales-to"
                type="date"
                className="adm-input"
                value={custom.to}
                min={custom.from}
                onChange={(e) => e.target.value && resetPage(setCustom)({ ...custom, to: e.target.value })}
              />
            </div>
          )}
          <SelectFilter
            label="Payment method"
            value={payment}
            onChange={resetPage((v: string) => setPayment(v as PaymentMethodType | 'all'))}
            options={[{ value: 'all', label: 'All payment methods' }, ...paymentMethodTypes(summary.data ?? summary.latest).map((t) => ({ value: t, label: t }))]}
          />
          <SelectFilter
            label="Order status"
            value={status}
            onChange={resetPage((v: string) => setStatus(v as OrderStatus | 'all'))}
            options={[{ value: 'all', label: 'All statuses' }, ...ORDER_STATUSES.map((s) => ({ value: s, label: ORDER_STATUS_META[s].label }))]}
          />
          {hasFilters && (
            <button
              type="button"
              className="adm-btn adm-btn--sm adm-btn--ghost"
              onClick={() => {
                setQuery('')
                setPreset('all')
                setPayment('all')
                setStatus('all')
                setPage(1)
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        <div className="adm-toolbar adm-sales-toolbar adm-sales-toolbar--meta">
          {/* No count until the report has loaded: a failed load is not "0 orders". */}
          {loaded && list.data && store && <ResultCount shown={list.data.total} total={store.orders} noun="orders" />}
          <span className="adm-toolbar__spacer" />
          {currency !== BASE_REVENUE_CURRENCY && <span className="adm-hint">{currency} figures are estimates at current rates.</span>}
          <select
            className="adm-select adm-filter-select adm-sales-currency"
            aria-label="Report currency"
            title="Currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as RevenueCurrency)}
          >
            {REVENUE_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} ({REPORT_CURRENCY_SYMBOL[c.code]})
              </option>
            ))}
          </select>
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => void exportPdf()} disabled={!loaded || !list.data?.total || exporting}>
            <FileDown size={16} aria-hidden="true" /> {exporting ? 'Exporting…' : 'Export PDF'}
          </button>
        </div>
        <div className="adm-sales-table">
          <DataTable
            caption="Sales report"
            cardBelow={820}
            columns={columns}
            rows={pagination.pageItems}
            rowKey={(o) => o.id}
            sortState={sort}
            onSortChange={(s) => {
              setSort(s)
              setPage(1)
            }}
            empty={
              list.loaded ? (
                <EmptyState icon={ReceiptText} title="No orders match" text="Change the search, date range or filters to see orders." />
              ) : (
                <OrdersUnavailableState state={list} />
              )
            }
          />
        </div>
        {pagination.total > 0 && <Pagination state={pagination} noun="orders" showPageCount />}
      </Card>

      <Dialog
        open={Boolean(viewing)}
        onClose={() => setViewId(null)}
        title={viewing ? `Order ${viewing.id}` : ''}
        subtitle={viewing ? `Placed ${formatDate(viewing.date)} · ${num(orderUnits(viewing))} item(s)` : undefined}
      >
        {viewing && <OrderDetails key={viewing.id} order={viewing} currency={currency} />}
      </Dialog>
    </div>
  )
}

/** Read-only order details in the report currency (all amounts from the stored order). */
function OrderDetails({ order, currency }: { order: Order; currency: RevenueCurrency }) {
  const addr = order.shippingAddress
  const amount = (value: number) => displayOrderAmount(order, value, currency)
  const discount = orderDiscount(order)
  return (
    <div className="adm-sales-detail">
      <div className="adm-dialog-section">
        <div className="adm-sales-detail__badges">
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={getPaymentStatus(order)} />
        </div>
      </div>

      <div className="adm-dialog-section adm-sales-detail__grid">
        <div>
          <h3 className="adm-dialog-section__title">Customer</h3>
          <dl className="adm-detail-list">
            <dt>Name</dt>
            <dd>{addr.fullName || '—'}</dd>
            <dt>Email</dt>
            {order.customerEmail ? <dd>{order.customerEmail}</dd> : <dd className="adm-muted">Not provided</dd>}
            <dt>Phone</dt>
            <dd>{addr.phone ?? <span className="adm-muted">Not provided</span>}</dd>
            <dt>Order ID</dt>
            <dd className="adm-num">{order.id}</dd>
            <dt>Order date</dt>
            <dd>{formatDate(order.date)}</dd>
          </dl>
        </div>
        <div>
          <h3 className="adm-dialog-section__title">Payment & delivery</h3>
          <dl className="adm-detail-list">
            <dt>Payment method</dt>
            <dd>{order.paymentMethod || '—'}</dd>
            <dt>Payment status</dt>
            <dd>{getPaymentStatus(order)}</dd>
            <dt>Order status</dt>
            <dd>{ORDER_STATUS_META[order.status]?.label ?? order.status}</dd>
            <dt>Delivery address</dt>
            <dd>
              {addr.street}
              <br />
              {[addr.city, addr.region, addr.country].filter(Boolean).join(', ')}
              {addr.postalCode ? ` · ${addr.postalCode}` : ''}
            </dd>
          </dl>
        </div>
      </div>

      <div className="adm-dialog-section">
        <h3 className="adm-dialog-section__title">Products</h3>
        <ul className="adm-order-items">
          {order.items.map((item, i) => (
            <li key={`${item.productSlug}-${item.size}-${i}`}>
              <ProductImage src={item.productImage} requestWidth={120} alt="" className="adm-thumb" placeholderClassName="adm-thumb adm-thumb--placeholder" iconSize={16} />
              <div style={{ minWidth: 0 }}>
                <div className="adm-cell-primary">{item.productName}</div>
                <div className="adm-cell-secondary">
                  Size {item.size} · Qty {item.quantity} · {amount(item.price)} each
                </div>
              </div>
              <span className="adm-num adm-cell-primary">{amount(item.price * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="adm-order-totals adm-num">
          <div>
            <span>Subtotal</span>
            <span>{amount(order.subtotal)}</span>
          </div>
          <div>
            <span>Discount</span>
            <span>{discount ? `− ${amount(discount)}` : amount(0)}</span>
          </div>
          <div>
            <span>Shipping</span>
            <span>{order.shippingFee === 0 ? `Free (${amount(0)})` : amount(order.shippingFee)}</span>
          </div>
          <div className="is-total">
            <span>Total</span>
            <span>{amount(order.total)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

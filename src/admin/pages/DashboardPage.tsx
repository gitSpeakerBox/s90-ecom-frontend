import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  CircleCheck,
  CircleDollarSign,
  Clock,
  Package,
  ShoppingBag,
  Users,
  ChartColumn,
} from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { MetricCard } from '../components/MetricCard'
import { SegmentedControl } from '../components/Filters'
import { DataTable } from '../components/DataTable'
import type { Column } from '../utils/table'
import { EmptyState } from '../components/EmptyState'
import { OrdersLoadNotice, OrdersUnavailableState } from '../components/OrdersLoadNotice'
import { OrderStatusBadge } from '../components/StatusBadge'
import { RevenueAreaChart } from '../components/charts/RevenueAreaChart'
import { SalesBarChart } from '../components/charts/SalesBarChart'
import { StatusDonut } from '../components/charts/StatusDonut'
import { BarList } from '../components/charts/BarList'
import { useAdminQuery } from '../hooks/useAdminQuery'
import { listProducts } from '../services/productAdminService'
import { useCustomerCount } from '../services/userAdminService'
import { reuse } from '../services/reuse'
import { useAdminAuth } from '../context/AdminAuthContext'
import { toProductRows, toSalesSummary, toStatusBreakdown, toTimeSeries } from '../services/analyticsService'
import { fetchReportOrders, fetchSalesSummary, reportFiltersKey } from '../services/orderReportService'
import { DASHBOARD_PRESETS, describeRange, resolvePreset } from '../utils/dateRange'
import { TYPE_COLORS } from '../utils/status'
import { formatDate, num, todayISO } from '../utils/format'
import {
  BASE_REVENUE_CURRENCY,
  REVENUE_CURRENCIES,
  convertFromBase,
  formatFromBase,
  formatRevenue,
} from '../utils/revenueCurrency'
import type { RevenueCurrency } from '../utils/revenueCurrency'
import type { DatePreset, Granularity } from '../types/admin'
import type { Order } from '../../shared/types/order'
import { adminPath } from '../routes/navConfig'
import { ProductImage } from '../../shared/components/ProductImage/ProductImage'
import './DashboardPage.css'

/** Number of orders shown in the Recent orders table (newest first). */
const RECENT_ORDERS_LIMIT = 5

/** Shape of a report with no orders (used only while no report has loaded; the figures then show '—'). */
const EMPTY_REPORT: Parameters<typeof toSalesSummary>[0] = {
  totals: { orders: 0, paidOrders: 0, revenue: 0, averageOrderValue: 0, units: 0, excludedOrders: 0, excludedAmount: 0 },
  statusCounts: { processing: 0, packed: 0, shipped: 0, out_for_delivery: 0, delivered: 0 },
  categoryRevenue: { jersey: 0, shoe: 0, clothes: 0 },
  series: [],
  topProducts: [],
  productCount: 0,
  byPaymentMethod: [],
  store: { earliestOrderDate: null, latestOrderDate: null, orders: 0, paymentMethods: [] },
}

export function DashboardPage() {
  const [preset, setPreset] = useState<DatePreset>('12m')
  // Local to this page — never touches the storefront's currency preference.
  const [currency, setCurrency] = useState<RevenueCurrency>(BASE_REVENUE_CURRENCY)

  const adminId = useAdminAuth().user?.id ?? ''
  const customerCount = useCustomerCount(adminId)
  const range = resolvePreset(preset)
  const granularity: Granularity = preset === '12m' ? 'month' : 'day'
  // Every figure is calculated by the server over all orders of the period (not only the loaded ones).
  const filters = { range }
  const reportKey = `${reportFiltersKey(filters)}|${granularity}|${todayISO()}`
  const report = useAdminQuery(reportKey, () =>
    // Shared with a visit in the last half minute; order changes and new orders forget it.
    reuse(`dashboard|${adminId}|${reportKey}`, () =>
      Promise.all([
        fetchSalesSummary(filters, { granularity, top: 5 }),
        fetchReportOrders(filters, { page: 1, limit: RECENT_ORDERS_LIMIT, sort: 'date', dir: 'desc' }),
      ])
    )
  )
  // Until the report has loaded, order figures are unknown — never shown as a real 0.
  const ordersPending = !report.loaded
  const ordersError = report.error
  const data = (() => {
    const [r, recent] = report.data ?? []
    const status = r ? toStatusBreakdown(r) : []
    const delivered = status.find((s) => s.status === 'Delivered')?.count ?? 0
    return {
      range,
      summary: r ? toSalesSummary(r) : toSalesSummary(EMPTY_REPORT),
      series: r ? toTimeSeries(r, range, granularity) : [],
      status,
      top: r ? toProductRows(r) : [],
      recent: recent?.orders ?? [],
      orderCount: r?.totals.orders ?? 0,
      pending: (r?.totals.orders ?? 0) - delivered,
      delivered,
      products: listProducts().length,
    }
  })()

  const { summary } = data
  // Display-only conversion: always derived from the original QAR total.
  const revenueDisplay = formatRevenue(summary.revenue, currency)
  // Chart datasets: a fresh converted copy derived from the base (QAR) series on
  // every render — the base series itself is never modified or re-converted.
  const displaySeries = data.series.map((p) => ({
    ...p,
    revenue: convertFromBase(p.revenue, currency),
    jerseys: convertFromBase(p.jerseys, currency),
    shoes: convertFromBase(p.shoes, currency),
    clothes: convertFromBase(p.clothes, currency),
  }))
  const periodHint = preset === 'today' ? 'Today' : `Selected period`

  const recentColumns: Column<Order>[] = [
    {
      key: 'id',
      card: 'title',
      header: 'Order',
      render: (o) => <span className="adm-cell-primary adm-mono">{o.id}</span>,
      nowrap: true,
    },
    {
      key: 'customer',
      card: 'full',
      header: 'Customer',
      render: (o) => (
        <div>
          <div className="adm-cell-primary">{o.shippingAddress.fullName}</div>
          <div className="adm-cell-secondary">{o.shippingAddress.city}</div>
        </div>
      ),
    },
    { key: 'date', header: 'Date', render: (o) => formatDate(o.date), nowrap: true },
    { key: 'items', header: 'Items', render: (o) => num(o.items.length), align: 'right' },
    {
      key: 'total',
      header: 'Total',
      render: (o) => <span className="adm-num adm-cell-primary">{formatFromBase(o.total, currency)}</span>,
      align: 'right',
      nowrap: true,
    },
    { key: 'status', card: 'badge', header: 'Status', render: (o) => <OrderStatusBadge status={o.status} /> },
  ]

  const noOrders = data.orderCount === 0
  /** An order-based figure, or a dash while the orders are loading or could not be loaded. */
  const orderFigure = (value: string) => (ordersPending ? '—' : value)
  const pendingHint = ordersError ? 'Orders could not be loaded' : 'Loading orders…'
  const orderHint = (hint: string) => (ordersPending ? pendingHint : hint)
  /** Empty state of an order-based card while its data is not available. */
  const unavailable = ordersPending ? <OrdersUnavailableState state={report} /> : null

  return (
    <div className="adm-stack">
      <PageHeader
        title="Dashboard"
        subtitle={`Store performance for ${describeRange(data.range)}.`}
        actions={
          <SegmentedControl label="Date range" value={preset} onChange={setPreset} options={DASHBOARD_PRESETS} />
        }
      />

      <OrdersLoadNotice
        state={report}
        unavailable="Revenue and order figures are unavailable."
        stale="The figures below are from the last successful load and may be outdated."
      />

      <div className="adm-grid adm-grid--metrics">
        <MetricCard
          label="Total Revenue"
          value={orderFigure(revenueDisplay.formatted)}
          icon={CircleDollarSign}
          hint={orderHint(`Paid orders only · ${num(summary.paidOrders)} of ${num(summary.orders)}`)}
          action={
            <select
              className="adm-select adm-metric__select"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as RevenueCurrency)}
              aria-label="Dashboard currency"
              title="Currency for all amounts on the dashboard"
            >
              {REVENUE_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code} title={c.name}>
                  {c.code}
                </option>
              ))}
            </select>
          }
        />
        <MetricCard label="Total Orders" value={orderFigure(num(summary.orders))} icon={ShoppingBag} hint={orderHint(periodHint)} />
        <MetricCard label="Total Products" value={num(data.products)} icon={Package} hint="Live catalog · all time" />
        <MetricCard
          label="Total Customers"
          value={customerCount === null ? '—' : num(customerCount)}
          icon={Users}
          hint="Registered customer accounts"
        />
        <MetricCard label="Pending Orders" value={orderFigure(num(data.pending))} icon={Clock} hint={orderHint('Not yet delivered')} />
        <MetricCard label="Delivered Orders" value={orderFigure(num(data.delivered))} icon={CircleCheck} hint={orderHint(periodHint)} />
      </div>

      <div className="adm-grid adm-grid--2-1">
        <Card
          title="Revenue overview"
          subtitle={preset === '12m' ? 'Monthly order revenue' : 'Daily order revenue'}
        >
{unavailable ?? (noOrders ? (
            <EmptyState icon={ChartColumn} title="No orders in this period" text="Try a longer date range." />
          ) : (
            <RevenueAreaChart data={displaySeries} currency={currency} />
          ))}
        </Card>
        <Card title="Orders by status" subtitle="Fulfilment pipeline for the period">
{unavailable ?? (noOrders ? (
            <EmptyState icon={ShoppingBag} title="No orders in this period" />
          ) : (
            <StatusDonut data={data.status} />
          ))}
        </Card>
      </div>

      <div className="adm-grid adm-grid--2-1">
        <Card title="Sales performance" subtitle="Line-item revenue by product line">
{unavailable ?? (noOrders ? (
            <EmptyState icon={ChartColumn} title="No sales in this period" />
          ) : (
            <SalesBarChart data={displaySeries} currency={currency} />
          ))}
        </Card>
        <Card
          title="Top-selling products"
          subtitle="By line-item revenue"
          actions={
            <Link to={adminPath('sales-reports')} className="adm-btn adm-btn--sm adm-btn--ghost">
              Reports <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          }
        >
          {unavailable ?? (data.top.length === 0 ? (
            <EmptyState icon={Package} title="No products sold in this period" />
          ) : (
            <BarList
              ranked
              items={data.top.map((p) => ({
                key: p.slug,
                name: p.name,
                meta: `${num(p.units)} unit${p.units === 1 ? '' : 's'} · ${p.category}`,
                value: p.revenue,
                valueLabel: formatFromBase(p.revenue, currency, { compact: true }),
                color: TYPE_COLORS[p.type],
                leading: <ProductImage src={p.image} requestWidth={100} alt="" className="adm-thumb" placeholderClassName="adm-thumb adm-thumb--placeholder" iconSize={16} style={{ width: 36, height: 36 }} />,
              }))}
            />
          ))}
        </Card>
      </div>

      <Card
          title="Recent orders"
          subtitle={`Latest ${RECENT_ORDERS_LIMIT} orders in the period`}
          className="adm-recent-orders"
          flush
          actions={
            <Link to={adminPath('orders')} className="adm-btn adm-btn--sm adm-btn--ghost">
              All orders <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          }
        >
          <DataTable
            caption="Recent orders"
            columns={recentColumns}
            rows={data.recent}
            rowKey={(o) => o.id}
            empty={unavailable ?? <EmptyState icon={ShoppingBag} title="No orders in this period" />}
          />
        </Card>
    </div>
  )
}

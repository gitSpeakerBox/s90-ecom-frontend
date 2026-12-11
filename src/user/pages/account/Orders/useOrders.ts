import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type React from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getOrderById, getOrders } from '../../../services/orderService'
import { errorMessage } from '../../../../shared/api/client'
import type { Order } from '../../../../shared/types/order'
import {
  ORDERS_PER_PAGE,
  categoryCounts,
  filterByStatus,
  filterByTabAndSearch,
  normalizeStatusParam,
  orderDetailPath,
  ordersListPath,
  pageNumbersFor,
  statusCounts,
  statusToParam,
  type OrderCategoryTab,
  type OrderStatusFilter,
} from './orders.model'
import { useOrderItemsScroll } from './useOrderItemsScroll'

/**
 * Orders page controller. The same page serves the list (/orders, /track-order)
 * and one order's details (/:orderId); it stays mounted between the two, so the
 * list's search, tab and page are kept while a detail is open.
 *
 * - Loads the signed-in customer's orders (retry on failure), and the order in
 *   the URL by number when it is not in the list.
 * - Search, category tab, status chip (in the URL as ?status=) and pagination.
 * - Back navigation and the links between list and details.
 */
export function useOrders() {
  const { orderId } = useParams<{ orderId?: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  /* ── Data ── */
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [fetchedOrder, setFetchedOrder] = useState<Order | null>(null)

  useEffect(() => {
    let mounted = true
    getOrders()
      .then((data) => {
        if (mounted) {
          setOrders(data)
          setLoadError(null)
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (mounted) {
          setOrders([])
          setLoadError(errorMessage(err))
          setLoading(false)
        }
      })
    return () => {
      mounted = false
    }
  }, [reloadKey])

  // If orderId is in the URL, fetch the order by number (used when not in the list).
  useEffect(() => {
    let mounted = true
    if (orderId) {
      getOrderById(orderId)
        .then((found) => {
          if (mounted) setFetchedOrder(found)
        })
        .catch(() => {
          if (mounted) setFetchedOrder(null)
        })
    }
    return () => {
      mounted = false
    }
  }, [orderId])

  const retry = useCallback(() => {
    setLoading(true)
    setReloadKey((k) => k + 1)
  }, [])

  const selectedOrder: Order | null = useMemo(() => {
    if (!orderId) return null
    const match = orders.find((o) => o.id.toLowerCase() === orderId.toLowerCase())
    return match || fetchedOrder
  }, [orderId, orders, fetchedOrder])

  const items = useOrderItemsScroll(selectedOrder)

  /* ── Filters ── */
  const [searchQuery, setSearchQuery] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [activeTab, setActiveTab] = useState<OrderCategoryTab>('all')
  const [currentPage, setCurrentPage] = useState<number>(1)

  // Status chip row: the selected chip is scrolled into view on small screens.
  const statusRowRef = useRef<HTMLDivElement>(null)
  const selectedChipRef = useRef<HTMLButtonElement>(null)

  const selectedStatus: OrderStatusFilter = useMemo(
    () => normalizeStatusParam(searchParams.get('status')),
    [searchParams]
  )

  const selectStatus = (status: OrderStatusFilter) => {
    const nextParams = new URLSearchParams(searchParams)
    const paramVal = statusToParam(status)
    if (paramVal) {
      nextParams.set('status', paramVal)
    } else {
      nextParams.delete('status')
    }
    setSearchParams(nextParams)
    setCurrentPage(1)
  }

  useEffect(() => {
    if (selectedChipRef.current && statusRowRef.current) {
      const row = statusRowRef.current
      const chip = selectedChipRef.current
      const rowRect = row.getBoundingClientRect()
      const chipRect = chip.getBoundingClientRect()
      if (chipRect.left < rowRect.left || chipRect.right > rowRect.right) {
        chip.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'nearest',
        })
      }
    }
  }, [selectedStatus])

  const changeSearch = (value: string) => {
    setSearchQuery(value)
    setCurrentPage(1)
  }

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setAppliedSearch(searchQuery.trim())
    setCurrentPage(1)
  }

  const clearSearch = () => {
    setSearchQuery('')
    setAppliedSearch('')
    setCurrentPage(1)
  }

  const selectTab = (tab: OrderCategoryTab) => {
    setActiveTab(tab)
    setCurrentPage(1)
  }

  const clearAllFilters = () => {
    setSearchQuery('')
    setAppliedSearch('')
    setActiveTab('all')
    selectStatus('all')
    setCurrentPage(1)
  }

  // Combined search term (the applied search, else what is being typed).
  const effectiveSearch = (appliedSearch || searchQuery).trim()

  const tabCounts = useMemo(() => categoryCounts(orders, effectiveSearch), [orders, effectiveSearch])
  const baseOrders = useMemo(
    () => filterByTabAndSearch(orders, activeTab, effectiveSearch),
    [orders, activeTab, effectiveSearch]
  )
  const chipCounts = useMemo(() => statusCounts(baseOrders), [baseOrders])
  const filteredOrders = useMemo(() => filterByStatus(baseOrders, selectedStatus), [baseOrders, selectedStatus])

  const isAnyFilterActive = effectiveSearch !== '' || activeTab !== 'all' || selectedStatus !== 'all'

  /* ── Pagination ── */
  // Back to page 1 when the search or any filter changes.
  const filterKey = `${effectiveSearch}|${activeTab}|${selectedStatus}`
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey)
    setCurrentPage(1)
  }

  const totalPages = Math.ceil(filteredOrders.length / ORDERS_PER_PAGE)

  // Clamp the current page when the number of pages drops below it.
  if (totalPages > 0 && currentPage > totalPages) {
    setCurrentPage(1)
  }

  const paginatedOrders = useMemo(() => {
    const activePage = totalPages > 0 && currentPage > totalPages ? 1 : currentPage
    const startIndex = (activePage - 1) * ORDERS_PER_PAGE
    return filteredOrders.slice(startIndex, startIndex + ORDERS_PER_PAGE)
  }, [filteredOrders, currentPage, totalPages])

  const goToPage = (newPage: number) => {
    if (newPage >= 1 && newPage <= totalPages && newPage !== currentPage) {
      setCurrentPage(newPage)
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }
  }

  const pageNumbers = useMemo(() => pageNumbersFor(currentPage, totalPages), [currentPage, totalPages])

  /* ── Navigation ── */
  // Back: the previous page in this tab, else the homepage.
  const goBack = useCallback(() => {
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1)
    } else {
      navigate('/')
    }
  }, [navigate])

  const query = searchParams.toString()

  return {
    orderId,
    goBack,
    list: {
      loading,
      loadError,
      retry,
      hasResults: filteredOrders.length > 0,
      orders: paginatedOrders,
      isAnyFilterActive,
      clearAllFilters,
      detailPath: (id: string) => orderDetailPath(id, query),
    },
    search: { query: searchQuery, change: changeSearch, submit: submitSearch, clear: clearSearch },
    tabs: { active: activeTab, select: selectTab, counts: tabCounts },
    status: { selected: selectedStatus, select: selectStatus, counts: chipCounts },
    statusRowRef,
    selectedChipRef,
    pagination: { currentPage, totalPages, pageNumbers, goTo: goToPage },
    detail: { order: selectedOrder, items, listPath: ordersListPath(query) },
  }
}

export type OrdersController = ReturnType<typeof useOrders>

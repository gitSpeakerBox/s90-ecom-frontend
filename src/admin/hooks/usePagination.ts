import { useMemo, useState } from 'react'

/** Fixed page size for every Admin listing table. */
export const ADMIN_PAGE_SIZE = 10

export interface PaginationState<T> {
  page: number
  pageSize: number
  totalPages: number
  total: number
  pageItems: T[]
  setPage: (page: number) => void
}

/**
 * Client-side pagination, 10 records per page.
 *
 * `resetKey` describes the page's current search and filters (any string):
 * whenever it changes the list goes back to page 1. The page is also clamped
 * whenever the list shrinks, so it never shows an empty page.
 */
export function usePagination<T>(items: T[], resetKey = ''): PaginationState<T> {
  const [page, setPage] = useState(1)
  const [lastKey, setLastKey] = useState(resetKey)
  if (resetKey !== lastKey) {
    // New search / filters: start from the first page (React's “adjust state on change” pattern).
    setLastKey(resetKey)
    setPage(1)
  }
  const pageSize = ADMIN_PAGE_SIZE
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const current = resetKey !== lastKey ? 1 : Math.min(Math.max(1, page), totalPages)

  const pageItems = useMemo(
    () => items.slice((current - 1) * pageSize, current * pageSize),
    [items, current, pageSize]
  )

  return { page: current, pageSize, totalPages, total, pageItems, setPage }
}

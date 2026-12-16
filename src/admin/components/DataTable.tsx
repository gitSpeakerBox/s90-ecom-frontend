import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import { cardRoleOf, sortRows } from '../utils/table'
import type { Column, SortState } from '../utils/table'
import './DataTable.css'

/** Default width (px) of the table's own box at or below which rows are shown as cards. */
const CARD_BREAKPOINT = 720

interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  rowClassName?: (row: T) => string
  empty?: ReactNode
  caption?: string
  /** Initial sort when sorting is internal. */
  defaultSort?: SortState
  /** Controlled sort: the parent sorts (before paginating) and passes rows in order. */
  sortState?: SortState | null
  onSortChange?: (sort: SortState) => void
  /** Extra class on the wrapper, for page-specific layouts (e.g. compact or stacked rows). */
  className?: string
  /**
   * Width of the table's box (px) at or below which each row is shown as a
   * card (labelled values, see Column.card). Measured on the table itself, so
   * it reacts to the sidebar as well as the screen. Wide tables pass a larger
   * value; 0 always keeps the table.
   */
  cardBelow?: number
}

/** Width of an element, measured before paint and on every resize. */
function useWidth<E extends HTMLElement>() {
  const ref = useRef<E>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.getBoundingClientRect().width)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width
      if (next !== undefined) setWidth(next)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/**
 * Reusable data table. Rows are keyboard-reachable when clickable (Enter/Space
 * opens). Sorting is either internal or controlled via sortState/onSortChange.
 * In a narrow box every row becomes a card with the same cells (same data,
 * same actions), and a "Sort by" menu replaces the column headers.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  rowClassName,
  empty,
  caption,
  defaultSort,
  sortState,
  onSortChange,
  className,
  cardBelow = CARD_BREAKPOINT,
}: DataTableProps<T>) {
  const [internalSort, setInternalSort] = useState<SortState | null>(defaultSort ?? null)
  const controlled = sortState !== undefined
  const sort = controlled ? sortState : internalSort
  const sorted = controlled ? rows : sortRows(rows, columns, sort)
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const cards = cardBelow > 0 && width > 0 && width <= cardBelow

  const applySort = (next: SortState) => {
    if (controlled) onSortChange?.(next)
    else setInternalSort(next)
  }

  const toggleSort = (key: string) => {
    applySort(sort?.key === key ? { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' })
  }

  const sortable = columns.filter((c) => c.sortValue)
  const alignClass = (a?: Column<T>['align']) => (a === 'right' ? 'is-right' : a === 'center' ? 'is-center' : '')

  return (
    <div ref={wrapRef} className={`adm-table-wrap${cards ? ' is-cards' : ''}${className ? ` ${className}` : ''}`}>
      {cards && sortable.length > 0 && (
        <div className="adm-table-sortbar">
          <label className="adm-table-sortbar__label">
            <span>Sort by</span>
            <select
              className="adm-select adm-table-sortbar__select"
              value={sort && sortable.some((c) => c.key === sort.key) ? `${sort.key}:${sort.dir}` : ''}
              onChange={(e) => {
                const [key, dir] = e.target.value.split(':')
                if (key && (dir === 'asc' || dir === 'desc')) applySort({ key, dir })
              }}
            >
              {!sort && (
                <option value="" disabled>
                  Default order
                </option>
              )}
              {sortable.flatMap((c) => [
                <option key={`${c.key}:desc`} value={`${c.key}:desc`}>
                  {`${c.header} ↓`}
                </option>,
                <option key={`${c.key}:asc`} value={`${c.key}:asc`}>
                  {`${c.header} ↑`}
                </option>,
              ])}
            </select>
          </label>
        </div>
      )}
      <table className="adm-table">
        {caption && <caption className="adm-sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((col) => {
              const active = sort?.key === col.key
              const ariaSort = active ? (sort?.dir === 'asc' ? 'ascending' : 'descending') : undefined
              return (
                <th
                  key={col.key}
                  scope="col"
                  className={alignClass(col.align)}
                  data-col={col.key}
                  style={col.width ? { width: col.width } : undefined}
                  aria-sort={ariaSort}
                >
                  {col.hideHeader ? (
                    <span className="adm-sr-only">{col.header}</span>
                  ) : col.sortValue ? (
                    <button type="button" onClick={() => toggleSort(col.key)}>
                      {col.header}
                      {active ? (
                        sort?.dir === 'asc' ? (
                          <ArrowUp size={12} aria-hidden="true" />
                        ) : (
                          <ArrowDown size={12} aria-hidden="true" />
                        )
                      ) : (
                        <ChevronsUpDown size={12} aria-hidden="true" opacity={0.5} />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>{empty}</td>
            </tr>
          ) : (
            sorted.map((row) => (
              <tr
                key={rowKey(row)}
                className={`${onRowClick ? 'is-clickable' : ''} ${rowClassName?.(row) ?? ''}`}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                          e.preventDefault()
                          onRowClick(row)
                        }
                      }
                    : undefined
                }
                tabIndex={onRowClick ? 0 : undefined}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`${alignClass(col.align)} ${col.nowrap ? 'is-nowrap' : ''}`}
                    data-col={col.key}
                    data-card={cardRoleOf(col)}
                    data-label={col.hideHeader ? undefined : col.header}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

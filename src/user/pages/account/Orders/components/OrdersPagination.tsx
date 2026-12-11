import React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { formatPaginationNumber } from '../../../../../shared/utils/formatters'
import type { OrdersController } from '../useOrders'

/** Previous / page numbers / Next; shown only when there is more than one page. */
export const OrdersPagination: React.FC<{ pagination: OrdersController['pagination'] }> = ({ pagination }) => {
  const { t, language } = useLocale()
  const { currentPage, totalPages, pageNumbers, goTo } = pagination
  if (totalPages <= 1) return null

  return (
    <nav
      className="orders-pagination"
      aria-label={t('orders.pagination.ariaLabel', { defaultValue: 'Orders pagination' })}
    >
      <button
        type="button"
        className="orders-pagination-btn orders-pagination-prev"
        onClick={() => goTo(currentPage - 1)}
        disabled={currentPage <= 1}
        aria-label={t('orders.pagination.previous', { defaultValue: 'Previous' })}
        title={t('orders.pagination.previous', { defaultValue: 'Previous' })}
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>

      <div className="orders-pagination-pages">
        {pageNumbers.map((item, index) => {
          if (typeof item === 'string') {
            return (
              <span key={`ellipsis-${index}`} className="orders-pagination-ellipsis" aria-hidden="true">
                …
              </span>
            )
          }
          const displayNum = formatPaginationNumber(item, language)
          return (
            <button
              key={item}
              type="button"
              className={`orders-pagination-page-btn ${item === currentPage ? 'active' : ''}`}
              onClick={() => goTo(item)}
              aria-label={t('orders.pagination.page', {
                page: displayNum,
                defaultValue: `Page ${displayNum}`,
              })}
              aria-current={item === currentPage ? 'page' : undefined}
            >
              {displayNum}
            </button>
          )
        })}
      </div>

      <button
        type="button"
        className="orders-pagination-btn orders-pagination-next"
        onClick={() => goTo(currentPage + 1)}
        disabled={currentPage >= totalPages}
        aria-label={t('orders.pagination.next', { defaultValue: 'Next' })}
        title={t('orders.pagination.next', { defaultValue: 'Next' })}
      >
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  )
}

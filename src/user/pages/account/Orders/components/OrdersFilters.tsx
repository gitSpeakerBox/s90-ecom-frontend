import React from 'react'
import { Search, X } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { CATEGORY_TABS, STATUS_FILTER_CHIPS } from '../orders.model'
import type { OrdersController } from '../useOrders'

/** Page title, subtitle and the search field (order number or product). */
export const OrdersHeader: React.FC<{ search: OrdersController['search'] }> = ({ search }) => {
  const { t } = useLocale()
  return (
    <div className="orders-header-block">
      <div className="orders-title-row">
        <h1 className="orders-main-title">{t('orders.title')}</h1>
        <p className="orders-main-subtitle">{t('orders.subtitle')}</p>
      </div>

      <form className="orders-search-form" onSubmit={search.submit} role="search">
        <div className="orders-search-wrapper">
          <Search size={17} className="orders-search-icon" aria-hidden="true" />
          <input
            type="search"
            className="orders-search-input"
            placeholder={t('orders.searchPlaceholder')}
            aria-label={t('orders.searchPlaceholder')}
            value={search.query}
            onChange={(e) => search.change(e.target.value)}
          />
          {search.query && (
            <button
              type="button"
              className="orders-search-clear"
              onClick={search.clear}
              aria-label={t('orders.empty.clearSearch')}
            >
              <X size={15} />
            </button>
          )}
          <button type="submit" className="orders-track-btn">
            {t('orders.trackButton')}
          </button>
        </div>
      </form>
    </div>
  )
}

/** Category tabs: All / Jerseys / Shoes, with counts. */
export const OrdersCategoryTabs: React.FC<{ tabs: OrdersController['tabs'] }> = ({ tabs }) => {
  const { t } = useLocale()
  return (
    <div className="orders-tabs" role="tablist" aria-label="Filter orders">
      {CATEGORY_TABS.map(({ tab, labelKey }) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={tabs.active === tab}
          className={`orders-tab-btn ${tabs.active === tab ? 'active' : ''}`}
          onClick={() => tabs.select(tab)}
        >
          <span>{t(labelKey)}</span>
          <span className="tab-count">({tabs.counts[tab]})</span>
        </button>
      ))}
    </div>
  )
}

/** Delivery status chips, with counts; the choice is kept in the URL. */
export const OrdersStatusFilter: React.FC<{
  status: OrdersController['status']
  rowRef: React.Ref<HTMLDivElement>
  selectedChipRef: React.Ref<HTMLButtonElement>
}> = ({ status, rowRef, selectedChipRef }) => {
  const { t } = useLocale()
  return (
    <div
      ref={rowRef}
      className="orders-status-filter-row"
      role="toolbar"
      aria-label={t('orders.statusFilterAria', { defaultValue: 'Filter orders by delivery status' })}
    >
      {STATUS_FILTER_CHIPS.map((chip) => {
        const isSelected = status.selected === chip.status
        return (
          <button
            key={chip.status}
            ref={isSelected ? selectedChipRef : null}
            type="button"
            className={`orders-status-chip ${isSelected ? 'selected' : ''}`}
            onClick={() => status.select(chip.status)}
            aria-pressed={isSelected}
          >
            <span className="orders-chip-label">{t(chip.labelKey, { defaultValue: chip.defaultLabel })}</span>
            <span className="orders-chip-count">{status.counts[chip.status]}</span>
          </button>
        )
      })}
    </div>
  )
}

import React, { useState, useEffect, useRef } from 'react'
import { SlidersHorizontal, X, ChevronDown, Check } from 'lucide-react'
import { useLocale } from '../../context/LocaleContext'
import type { Product, ProductType } from '../../../shared/types/product'
import type { ProductFacets, ProductFilterOptions } from '../../services/productService'
import {
  parsePriceFilter,
  FILTER_CONFIG_BY_TYPE,
  catalogFilterSections,
  computeOptionCounts,
  priceBoundsFor,
} from './filterConfig'
import { BASE_CURRENCY } from '../../../shared/constants/currency'
import { canConvertCurrency, getExchangeRate } from '../../../shared/services/currencyService'
import type { FilterSectionConfig } from './filterConfig'
import './FilterDrawer.css'

export interface FilterDrawerProps {
  isOpen: boolean
  onClose: () => void
  pageType: ProductType
  products: Product[]
  /** Server-computed options and counts; without them, the options of `products` are used. */
  facets?: ProductFacets | null
  activeFilters: ProductFilterOptions
  sort: string
  onApply: (filters: ProductFilterOptions, sort: string) => void
  triggerButtonRef?: React.RefObject<HTMLButtonElement | null>
}

export const FilterDrawer: React.FC<FilterDrawerProps> = ({
  isOpen,
  onClose,
  pageType,
  products,
  facets = null,
  activeFilters,
  sort,
  onApply,
  triggerButtonRef,
}) => {
  const { t, currency } = useLocale()
  const sections: FilterSectionConfig[] = catalogFilterSections(
    FILTER_CONFIG_BY_TYPE[pageType],
    products,
    pageType,
    facets
  )

  // Price range bounds based on page type (Clothes: from the products' prices)
  const priceBounds = priceBoundsFor(pageType, products, facets)
  const defaultMinPrice = priceBounds.min
  const defaultMaxPrice = priceBounds.max

  // Temporary filter and sort state
  const [tempFilters, setTempFilters] = useState<ProductFilterOptions>(() => ({
    ...activeFilters,
  }))
  const [tempSort, setTempSort] = useState<string>(sort)
  const initialPrice = parsePriceFilter(activeFilters.price as string | undefined)
  // The chosen limits in QAR (null: that end of the range), and the text being typed.
  const [minPrice, setMinPrice] = useState<number | null>(initialPrice.min ?? null)
  const [maxPrice, setMaxPrice] = useState<number | null>(initialPrice.max ?? null)
  const [minDraft, setMinDraft] = useState<string | null>(null)
  const [maxDraft, setMaxDraft] = useState<string | null>(null)

  // Prices are shown and typed in the visitor's currency and queried in QAR.
  const priceCurrency = canConvertCurrency(currency) ? currency : BASE_CURRENCY
  const rate = getExchangeRate(priceCurrency)
  const boundMin = Math.floor(defaultMinPrice * rate)
  const boundMax = Math.ceil(defaultMaxPrice * rate)
  const shownMin = minPrice === null ? boundMin : Math.round(minPrice * rate)
  const shownMax = maxPrice === null ? boundMax : Math.round(maxPrice * rate)

  // Track previous open state to sync on drawer open without setState in effect
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen)
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen)
    if (isOpen) {
      setTempFilters({ ...activeFilters })
      setTempSort(sort)
      const parsed = parsePriceFilter(activeFilters.price as string | undefined)
      setMinPrice(parsed.min ?? null)
      setMaxPrice(parsed.max ?? null)
      setMinDraft(null)
      setMaxDraft(null)
    }
  }

  // Accordion open/close state: track open section ids
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    sections.forEach((s) => {
      initial[s.id] = true
    })
    return initial
  })

  const drawerRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  // Body scroll lock
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = originalOverflow
      }
    }
  }, [isOpen])

  // Focus trapping and keyboard navigation (Escape, Tab)
  useEffect(() => {
    if (!isOpen) return

    const triggerBtn = triggerButtonRef?.current

    // Focus the close button initially
    const timer = setTimeout(() => {
      closeButtonRef.current?.focus()
    }, 50)

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }

      if (e.key === 'Tab' && drawerRef.current) {
        const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
        if (focusable.length === 0) return

        const first = focusable[0]
        const last = focusable[focusable.length - 1]

        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault()
            last.focus()
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault()
            first.focus()
          }
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', handleKeyDown)
      // Return focus to the trigger button when closing
      triggerBtn?.focus()
    }
  }, [isOpen, onClose, triggerButtonRef])

  // Toggle accordion section
  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [id]: !prev[id],
    }))
  }

  // Helper to get array of selected values for a key
  const getSelectedValues = (key: string): string[] => {
    const val = tempFilters[key]
    if (!val || val === 'all') return []
    if (Array.isArray(val)) return val.map(String)
    return String(val)
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && s !== 'all')
  }

  // Toggle selection for multi-value filters (team, season, size, color, brand, type)
  const toggleFilterValue = (key: string, value: string) => {
    const current = getSelectedValues(key)
    const exists = current.includes(value)
    let next: string[]
    if (exists) {
      next = current.filter((v) => v !== value)
    } else {
      next = [...current, value]
    }

    setTempFilters((prev) => ({
      ...prev,
      [key]: next.length > 0 ? next : 'all',
    }))
  }

  const applyPrice = (min: number | null, max: number | null) => {
    setMinPrice(min)
    setMaxPrice(max)
    const price = min !== null && max !== null ? `${min}-${max}` : min !== null ? `min-${min}` : max !== null ? `max-${max}` : 'all'
    setTempFilters((prev) => ({ ...prev, price }))
  }

  /** A typed or dragged amount (visitor's currency) → QAR, rounded so that the amount itself stays included. */
  const toQar = (amount: number, round: (n: number) => number) => (rate === 1 ? amount : round((amount / rate) * 100) / 100)

  const commitMin = (amount: number) => {
    const value = Math.min(Math.max(amount, boundMin), shownMax)
    applyPrice(value <= boundMin ? null : toQar(value, Math.floor), maxPrice)
  }

  const commitMax = (amount: number) => {
    const value = Math.max(Math.min(amount, boundMax), shownMin)
    applyPrice(minPrice, value >= boundMax ? null : toQar(value, Math.ceil))
  }

  // Typed values are checked when the field is left, so digits can be entered freely.
  const commitMinDraft = () => {
    if (minDraft === null) return
    setMinDraft(null)
    commitMin(minDraft.trim() === '' ? boundMin : Number(minDraft))
  }

  const commitMaxDraft = () => {
    if (maxDraft === null) return
    setMaxDraft(null)
    commitMax(maxDraft.trim() === '' ? boundMax : Number(maxDraft))
  }

  // Clear All button inside drawer
  const handleClearAll = () => {
    const cleared: ProductFilterOptions = {
      team: 'all',
      season: 'all',
      size: 'all',
      color: 'all',
      price: 'all',
      type: 'all',
      brand: 'all',
    }
    // Keep category if currently present
    if (tempFilters.category) {
      cleared.category = tempFilters.category
    }
    setTempFilters(cleared)
    setTempSort('featured')
    setMinPrice(null)
    setMaxPrice(null)
    setMinDraft(null)
    setMaxDraft(null)
  }

  // Apply Filter button inside drawer
  const handleApply = () => {
    onApply(tempFilters, tempSort)
    onClose()
  }

  return (
    <>
      {/* Backdrop overlay */}
      <div
        className={`filter-overlay ${isOpen ? 'is-visible' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <aside
        ref={drawerRef}
        className={`filter-drawer ${isOpen ? 'is-open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="filter-drawer-title"
      >
        {/* Header */}
        <div className="filter-drawer-header">
          <div className="filter-drawer-title-group">
            <SlidersHorizontal size={17} strokeWidth={2} />
            <h2 id="filter-drawer-title" className="filter-drawer-title">
              {t('filters.title')}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="filter-drawer-close-btn"
            onClick={onClose}
            aria-label={t('filters.closeDrawer')}
          >
            <X size={16} strokeWidth={2.5} />
          </button>
        </div>

        {/* Scrollable Body: Accordion Sections */}
        <div className="filter-drawer-body">
          {sections.map((section) => {
            const isExpanded = !!openSections[section.id]
            const sectionControlsId = `filter-section-content-${section.id}`
            const selectedVals = getSelectedValues(section.id)

            return (
              <div key={section.id} className="filter-accordion-section">
                <button
                  type="button"
                  className="filter-accordion-header"
                  onClick={() => toggleSection(section.id)}
                  aria-expanded={isExpanded}
                  aria-controls={sectionControlsId}
                >
                  <span className="filter-accordion-label">
                    {t(`filters.${section.id}`, { defaultValue: section.label })}
                  </span>
                  <ChevronDown
                    size={16}
                    className={`filter-accordion-chevron ${isExpanded ? 'is-open' : ''}`}
                  />
                </button>

                {isExpanded && (
                  <div id={sectionControlsId} className="filter-accordion-content">
                    {/* Checkbox List (Team, Season, Type, Brand) */}
                    {section.type === 'checkbox' && section.options && (
                      <div className="filter-checkbox-list">
                        {section.options.map((opt) => {
                          const isChecked = selectedVals.includes(opt.value)
                          const count = computeOptionCounts(
                            products,
                            pageType,
                            section.id,
                            opt.value,
                            facets
                          )

                          let optionLabel = opt.label
                          if (section.id === 'season' && opt.value === 'retro') {
                            optionLabel = t('filters.retroHeritage')
                          } else if (section.id === 'type') {
                            optionLabel = t(`filters.types.${opt.value}`, { defaultValue: opt.label })
                          } else if (section.id === 'team') {
                            optionLabel = t(`filters.teams.${opt.value}`, { defaultValue: opt.label })
                          }

                          return (
                            <label
                              key={opt.value}
                              className={`filter-checkbox-row ${isChecked ? 'is-checked' : ''}`}
                            >
                              <div className="filter-checkbox-input-wrap">
                                <input
                                  type="checkbox"
                                  className="filter-checkbox-input"
                                  checked={isChecked}
                                  onChange={() => toggleFilterValue(section.id, opt.value)}
                                />
                                <span className="filter-checkbox-custom" aria-hidden="true">
                                  {isChecked && <Check size={11} strokeWidth={3} />}
                                </span>
                              </div>
                              <span className="filter-checkbox-label">{optionLabel}</span>
                              <span className="filter-checkbox-count">({count})</span>
                            </label>
                          )
                        })}
                      </div>
                    )}

                    {/* Size Toggle Buttons */}
                    {section.type === 'size-toggle' && section.options && (
                      <div className="filter-size-grid">
                        {section.options.map((opt) => {
                          const isSelected = selectedVals
                              .map((v) => v.toUpperCase())
                              .includes(opt.value.toUpperCase())

                          return (
                            <button
                              key={opt.value}
                              type="button"
                              className={`filter-size-btn ${isSelected ? 'is-selected' : ''}`}
                              onClick={() => toggleFilterValue(section.id, opt.value)}
                              aria-pressed={isSelected}
                            >
                              {opt.label}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {/* Color Round Swatches */}
                    {section.type === 'color-swatch' && section.options && (
                      <div className="filter-color-grid">
                        {section.options.map((opt) => {
                          const isSelected = selectedVals
                            .map((v) => v.toLowerCase())
                            .includes(opt.value.toLowerCase())
                          const bgHex = opt.hex || '#ffffff'
                          const isLightColor =
                            opt.value.toLowerCase() === 'white' ||
                            opt.value.toLowerCase() === 'beige' ||
                            opt.value.toLowerCase() === 'yellow'
                          const localizedColor = t(`filters.colors.${opt.value.toLowerCase()}`, {
                            defaultValue: opt.label,
                          })

                          return (
                            <button
                              key={opt.value}
                              type="button"
                              className={`filter-color-swatch ${isSelected ? 'is-selected' : ''}`}
                              style={{ backgroundColor: bgHex }}
                              onClick={() => toggleFilterValue(section.id, opt.value)}
                              title={localizedColor}
                              aria-label={localizedColor}
                              aria-pressed={isSelected}
                            >
                              {isSelected && (
                                <Check
                                  size={14}
                                  strokeWidth={3}
                                  className={`filter-color-check ${isLightColor ? 'is-dark' : 'is-light'}`}
                                />
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {/* Price Min/Max number inputs + range slider */}
                    {section.type === 'price-range' && (
                      <div className="filter-price-wrap">
                        <div className="filter-price-inputs">
                          <div className="filter-price-field">
                            <span className="filter-price-label">{t('filters.min')}</span>
                            <div className="filter-price-input-box">
                              <span className="filter-price-curr">{priceCurrency}</span>
                              <input
                                type="number"
                                min={boundMin}
                                max={shownMax}
                                value={minDraft ?? shownMin}
                                onChange={(e) => setMinDraft(e.target.value)}
                                onBlur={commitMinDraft}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitMinDraft()
                                }}
                                className="filter-price-num-input"
                                aria-label={t('filters.minPriceAria')}
                              />
                            </div>
                          </div>

                          <span className="filter-price-separator">&ndash;</span>

                          <div className="filter-price-field">
                            <span className="filter-price-label">{t('filters.max')}</span>
                            <div className="filter-price-input-box">
                              <span className="filter-price-curr">{priceCurrency}</span>
                              <input
                                type="number"
                                min={shownMin}
                                max={boundMax}
                                value={maxDraft ?? shownMax}
                                onChange={(e) => setMaxDraft(e.target.value)}
                                onBlur={commitMaxDraft}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitMaxDraft()
                                }}
                                className="filter-price-num-input"
                                aria-label={t('filters.maxPriceAria')}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Range slider */}
                        <div className="filter-price-slider-wrap">
                          <input
                            type="range"
                            min={boundMin}
                            max={boundMax}
                            step={rate === 1 ? section.step || 5 : 1}
                            value={shownMax}
                            onChange={(e) => {
                              setMaxDraft(null)
                              commitMax(Number(e.target.value))
                            }}
                            className="filter-price-range-slider"
                            aria-label={t('filters.priceCeilingAria')}
                          />
                          <div className="filter-price-slider-ticks">
                            <span>{priceCurrency} {boundMin}</span>
                            <span>{priceCurrency} {boundMax}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Sort By Single Select List */}
                    {section.type === 'sort-radio' && section.options && (
                      <div className="filter-sort-list" role="radiogroup" aria-label={t('filters.sortOptionsAria')}>
                        {section.options.map((opt) => {
                          const isSelected = tempSort === opt.value
                          const sortLabel =
                            opt.value === 'featured'
                              ? t('filters.featured')
                              : opt.value === 'newest'
                              ? t('filters.newest')
                              : opt.value === 'price-asc'
                              ? t('filters.priceLowHigh')
                              : opt.value === 'price-desc'
                              ? t('filters.priceHighLow')
                              : opt.label

                          return (
                            <button
                              key={opt.value}
                              type="button"
                              className={`filter-sort-item ${isSelected ? 'is-selected' : ''}`}
                              onClick={() => setTempSort(opt.value)}
                              role="radio"
                              aria-checked={isSelected}
                            >
                              <span className="filter-sort-label">{sortLabel}</span>
                              {isSelected && (
                                <Check size={14} strokeWidth={2.5} className="filter-sort-check" />
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Sticky Footer */}
        <div className="filter-drawer-footer">
          <button
            type="button"
            className="filter-footer-btn filter-btn-clear"
            onClick={handleClearAll}
          >
            {t('filters.clearAll')}
          </button>
          <button
            type="button"
            className="filter-footer-btn filter-btn-apply"
            onClick={handleApply}
          >
            {t('filters.apply')}
          </button>
        </div>
      </aside>
    </>
  )
}

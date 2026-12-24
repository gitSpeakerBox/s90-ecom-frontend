import { useLocale } from '../../../context/LocaleContext'
import { PRODUCT_TYPE_META } from '../../../../shared/data/productTypes'
import type { JerseySizeType, ProductType } from '../../../../shared/types/product'
import { SEARCH_GENDERS, SEARCH_TYPES, typeHasGender } from './searchCategories'
import './SearchCategoryTabs.css'

interface SearchCategoryTabsProps {
  type: ProductType | null
  gender: JerseySizeType | null
  /** Selecting the selected category again clears it (search everything). */
  onTypeChange: (type: ProductType | null) => void
  /** Selecting the selected gender again clears it (every gender). */
  onGenderChange: (gender: JerseySizeType | null) => void
}

/** Search overlay: JERSEYS | SHOES | CLOTHES, then MEN | WOMEN | KIDS for jerseys and shoes. */
export function SearchCategoryTabs({ type, gender, onTypeChange, onGenderChange }: SearchCategoryTabsProps) {
  const { t } = useLocale()
  const showGenders = typeHasGender(type)

  return (
    <div className="search-cat">
      <div className="search-cat-tabs" role="group" aria-label={t('header.searchCategory', { defaultValue: 'Search category' })}>
        {SEARCH_TYPES.map((value) => (
          <button
            key={value}
            type="button"
            className={`search-cat-tab${type === value ? ' is-active' : ''}`}
            aria-pressed={type === value}
            onClick={() => onTypeChange(type === value ? null : value)}
          >
            {t(PRODUCT_TYPE_META[value].navKey)}
          </button>
        ))}
      </div>
      {showGenders && (
        <div className="search-cat-genders" role="group" aria-label={t('header.searchGender', { defaultValue: 'Gender' })}>
          {SEARCH_GENDERS.map((value) => (
            <button
              key={value}
              type="button"
              className={`search-cat-gender${gender === value ? ' is-active' : ''}`}
              aria-pressed={gender === value}
              onClick={() => onGenderChange(gender === value ? null : value)}
            >
              {t(`header.searchGenders.${value}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

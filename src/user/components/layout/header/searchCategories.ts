import type { JerseySizeType, ProductType } from '../../../../shared/types/product'

/** The search overlay's main categories, in display order. */
export const SEARCH_TYPES: readonly ProductType[] = ['jersey', 'shoe', 'clothes']
export const SEARCH_GENDERS: readonly JerseySizeType[] = ['men', 'women', 'kids']

/**
 * Jerseys and shoes are split by gender (jerseys by their size type, shoes by
 * their gender, both saved in Admin › Products); clothes have no gender.
 * Explicit per type, no fallthrough.
 */
export function typeHasGender(type: ProductType | null): boolean {
  switch (type) {
    case 'jersey':
    case 'shoe':
      return true
    case 'clothes':
    case null:
      return false
  }
}

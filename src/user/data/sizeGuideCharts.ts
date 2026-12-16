/**
 * Size guide reference charts shown in the customer Size Guide modal.
 *
 * These are measurement references only: they never depend on the sizes or the
 * availability configured on a product (that lives on the product in MongoDB
 * and drives the size selector, cart and checkout).
 *
 * - Men's and Kids: the store's existing size charts (S90 Stores size chart:
 *   Label / Length / Width / Weight / Height for men; Label / Size / Age /
 *   Waist / Chest / Length / Height for kids), values unchanged.
 * - Women's: the store's women's size chart (Women's Sizes / Body Length /
 *   Width / Sleeve Length), values exactly as given, no units added or converted.
 * - Shoes: every EU size from 30 to 60, including half sizes.
 */

/** Column heading: a translation key under productDetail.sizeChart. */
export type SizeChartColumn =
  | 'label'
  | 'size'
  | 'age'
  | 'waist'
  | 'chest'
  | 'length'
  | 'width'
  | 'weight'
  | 'height'
  | 'euSize'
  | 'euHalfSize'
  | 'womenSizes'
  | 'bodyLength'
  | 'sleeveLength'

export interface SizeChart {
  columns: SizeChartColumn[]
  /** One row per size; the first value is the size label (shown in bold). */
  rows: string[][]
}

export const MEN_SIZE_CHART: SizeChart = {
  columns: ['label', 'length', 'width', 'weight', 'height'],
  rows: [
    ['S', '67 - 69 cm', '49 - 51 cm', '50 - 62 kg', '162 - 170 cm'],
    ['M', '69 - 71 cm', '51 - 53 cm', '62 - 75 kg', '170 - 175 cm'],
    ['L', '71 - 73 cm', '53 - 55 cm', '75 - 80 kg', '175 - 180 cm'],
    ['XL', '73 - 76 cm', '55 - 57 cm', '80 - 85 kg', '180 - 185 cm'],
    ['XXL', '76 - 78 cm', '57 - 60 cm', '85 - 90 kg', '185 - 190 cm'],
    ['3XL', '80 - 81 cm', '60 - 62 cm', '90 - 100 kg', '190 - 195 cm'],
    ['4XL', '82 - 83 cm', '62 - 64 cm', '100 - 110 kg', '195 - 200 cm'],
  ],
}

export const WOMEN_SIZE_CHART: SizeChart = {
  columns: ['womenSizes', 'bodyLength', 'width', 'sleeveLength'],
  rows: [
    ['S', '25', '18', '6.5'],
    ['M', '26', '19', '6.75'],
    ['L', '27', '21', '7'],
    ['XL', '28', '23', '7.25'],
    ['XXL', '29.5', '25', '7.5'],
  ],
}

export const KIDS_SIZE_CHART: SizeChart = {
  columns: ['label', 'size', 'age', 'waist', 'chest', 'length', 'height'],
  rows: [
    ['16', 'XXS', '2-4', '20-37 cm', '35 cm', '44 cm', '90-105 cm'],
    ['18', 'XS', '4-5', '21-39 cm', '37 cm', '47 cm', '105-115 cm'],
    ['20', 'S', '5-6', '22-41 cm', '39 cm', '50 cm', '115-125 cm'],
    ['22', 'M', '7-8', '23-42 cm', '41 cm', '53 cm', '125-135 cm'],
    ['24', 'L', '8-9', '24-44 cm', '43 cm', '56 cm', '135-145 cm'],
    ['26', 'XL', '10-11', '25-47 cm', '45 cm', '59 cm', '145-155 cm'],
    ['28', 'XXL', '12-13', '26-50 cm', '47 cm', '62 cm', '155-165 cm'],
  ],
}

/** EU shoe sizes 30–60: each row holds a whole size and its half size (30 | 30.5 … 60). */
export const SHOE_SIZE_CHART: SizeChart = {
  columns: ['euSize', 'euHalfSize'],
  rows: Array.from({ length: 31 }, (_, i) => {
    const whole = 30 + i
    return [String(whole), whole < 60 ? `${whole}.5` : '—']
  }),
}

export type JerseyChartKey = 'men' | 'women' | 'kids'

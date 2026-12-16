/** The store's name, as shown everywhere (logo text, titles, PDFs, messages). */
export const BRAND_NAME = 'S90 Stores'

/** Logo text: the bold and light parts of BRAND_NAME. */
export const BRAND_LOGO = { bold: 'S90', light: 'Stores' } as const

/** Browser tab title of the Admin (the storefront's title and metadata are in index.html). */
export const ADMIN_TITLE = `Admin | ${BRAND_NAME}`

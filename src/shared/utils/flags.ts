/**
 * Country flags (flag-icons, 4:3 SVG files).
 *
 * The package's stylesheet declares all 271 flags, and Vite inlined the small
 * ones into the main CSS (about 500 KB downloaded on every page). Here only the
 * file URLs are known up front; a browser downloads a flag's SVG only when that
 * flag is shown. The `.fi` sizing rules are kept in styles/global.css, so
 * `<span className="fi fi-qa" style={flagStyle('qa')} />` looks as before.
 */
import type { CSSProperties } from 'react'

const FLAG_URLS = import.meta.glob('/node_modules/flag-icons/flags/4x3/*.svg', {
  eager: true,
  query: '?no-inline',
  import: 'default',
}) as Record<string, string>

/** URL of a country's flag (ISO 3166-1 alpha-2, any case); undefined when flag-icons has none. */
export function flagUrl(code: string | null | undefined): string | undefined {
  if (!code || !/^[a-z]{2}(-[a-z]+)?$/i.test(code)) return undefined
  return FLAG_URLS[`/node_modules/flag-icons/flags/4x3/${code.toLowerCase()}.svg`]
}

/** Inline style that shows the flag on a `.fi` element (nothing when the code is unknown, as before). */
export function flagStyle(code: string | null | undefined): CSSProperties | undefined {
  const url = flagUrl(code)
  return url ? { backgroundImage: `url("${url}")` } : undefined
}

import { BRAND_NAME } from '../../constants/brand'
import './BrandName.css'

/**
 * Text that may contain the brand name. Each "S90 Stores" in it is kept in its
 * own capitalization, even inside labels styled in capitals (eyebrows, the
 * footer copyright), and is never translated by the browser.
 */
export function BrandText({ text }: { text: string }) {
  const parts = text.split(BRAND_NAME)
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && (
            <span className="brand-name" translate="no">
              {BRAND_NAME}
            </span>
          )}
        </span>
      ))}
    </>
  )
}

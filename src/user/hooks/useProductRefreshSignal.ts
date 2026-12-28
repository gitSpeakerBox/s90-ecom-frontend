import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * Changes on navigation and when the tab becomes visible again: the moments
 * the cart and wishlist ask for products whose answer is older than
 * PRODUCT_FRESH_MS (productService).
 */
export function useProductRefreshSignal(): string {
  const { pathname } = useLocation()
  const [shown, setShown] = useState(0)

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setShown((n) => n + 1)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  return `${pathname}:${shown}`
}

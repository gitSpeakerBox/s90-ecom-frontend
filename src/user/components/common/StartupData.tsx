import { useEffect } from 'react'
import { useToast } from '../../context/ToastContext'
import { loadStorefrontCategories } from '../../../shared/services/categoryService'
import { loadStorefrontBanners } from '../../../shared/services/bannerService'
import { loadShippingSettings } from '../../../shared/services/shippingService'

/** Waits before the second and third attempt. */
const RETRY_DELAYS_MS = [2000, 6000]

/**
 * Loads what every storefront page shows (categories, banners, shipping), with
 * two retries. If the categories still cannot be loaded (empty menus) the
 * visitor is told, and everything missing is tried again when the browser is
 * back online. Banners and shipping are optional here: banner sections are left
 * out, and cart and checkout ask the server for the shipping charge themselves.
 */
export function StartupData() {
  const { showToast } = useToast()

  useEffect(() => {
    let stopped = false
    const timers: number[] = []
    const pending = new Set([loadStorefrontCategories, loadStorefrontBanners, loadShippingSettings])

    const attempt = (load: () => Promise<void>, retry: number) => {
      load().then(
        () => void pending.delete(load),
        () => {
          if (stopped) return
          if (retry < RETRY_DELAYS_MS.length) timers.push(window.setTimeout(() => attempt(load, retry + 1), RETRY_DELAYS_MS[retry]))
          else if (load === loadStorefrontCategories) showToast('toast.storeLoadFailed', { type: 'error' })
        }
      )
    }
    const loadPending = () => pending.forEach((load) => attempt(load, 0))

    loadPending()
    window.addEventListener('online', loadPending)
    return () => {
      stopped = true
      timers.forEach((timer) => window.clearTimeout(timer))
      window.removeEventListener('online', loadPending)
    }
  }, [showToast])

  return null
}

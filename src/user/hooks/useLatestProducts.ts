import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from '../../shared/api/client'
import type { Product, ProductType } from '../../shared/types/product'
import { fetchLatestStorefrontProducts } from '../services/productService'

type LatestResult =
  | { key: string; status: 'ready'; products: Product[] }
  | { key: string; status: 'error'; error: string }

export interface LatestProductsState {
  status: 'loading' | 'ready' | 'error'
  products: Product[]
  error: string | null
  retry: () => void
}

/**
 * The newest `limit` active products of one type, newest first (server-sorted
 * by creation date). Loads once per type; `retry` loads again after an error.
 */
export function useLatestProducts(type: ProductType, limit: number): LatestProductsState {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<LatestResult | null>(null)
  const requestKey = `${type}|${limit}|${attempt}`

  useEffect(() => {
    const controller = new AbortController()
    fetchLatestStorefrontProducts(type, limit, controller.signal)
      .then((products) => {
        if (!controller.signal.aborted) setResult({ key: requestKey, status: 'ready', products })
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return
        setResult({ key: requestKey, status: 'error', error: errorMessage(err) })
      })
    return () => controller.abort()
  }, [type, limit, requestKey])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  // A result for an earlier request (another type, or before a retry) counts as loading.
  if (!result || result.key !== requestKey) return { status: 'loading', products: [], error: null, retry }
  if (result.status === 'error') return { status: 'error', products: [], error: result.error, retry }
  return { status: 'ready', products: result.products, error: null, retry }
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '../../shared/api/client'
import { useAdminData } from '../context/AdminDataContext'

/** Load state of a server request, as the order-load notices show it. */
export interface LoadState {
  /** True while a request is running. */
  loading: boolean
  /** Why the latest request failed (null after a success). */
  error: string | null
  /** True when data for the CURRENT key has loaded (its figures are real). */
  loaded: boolean
  retry: () => void
}

export interface AdminQuery<T> extends LoadState {
  /** Data for the current key; null until it has loaded. */
  data: T | null
  /** The latest data that loaded for any key (e.g. the previous page while the next one loads). */
  latest: T | null
}

interface Result<T> {
  key: string
  data: T
}

/**
 * Loads data from the Admin API for `key` (any string describing the request,
 * e.g. its filters). It loads again when the key changes, on retry(), and
 * after every order change (AdminDataContext ordersRevision: status and
 * payment updates, manual orders, refresh), so figures and lists follow them.
 * Only the latest request updates the state.
 * A failure is reported in `error`; data is never replaced by an empty
 * result, so a failed load is never shown as zero.
 */
export function useAdminQuery<T>(key: string, fetcher: () => Promise<T>): AdminQuery<T> {
  // Subscribing also re-renders after every admin commit (e.g. catalog loads, for product names).
  const { ordersRevision } = useAdminData()
  const [result, setResult] = useState<Result<T> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const seq = useRef(0)
  // The latest fetcher, without making every render a new request.
  const fetcherRef = useRef(fetcher)
  useEffect(() => {
    fetcherRef.current = fetcher
  })

  useEffect(() => {
    const mine = ++seq.current
    Promise.resolve()
      .then(() => {
        if (mine !== seq.current) return undefined
        setLoading(true)
        setError(null)
        return fetcherRef.current()
      })
      .then(
        (data) => {
          if (mine !== seq.current || data === undefined) return
          setResult({ key, data })
        },
        (err: unknown) => {
          if (mine === seq.current) setError(errorMessage(err))
        }
      )
      .finally(() => {
        if (mine === seq.current) setLoading(false)
      })
  }, [key, ordersRevision, attempt])

  const retry = useCallback(() => setAttempt((a) => a + 1), [])
  const current = result?.key === key ? result.data : null
  return { data: current, latest: result?.data ?? null, loading, error, loaded: current !== null, retry }
}

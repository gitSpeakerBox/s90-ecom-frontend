import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, errorMessage } from '../../../shared/api/client'
import { useLocale } from '../../context/LocaleContext'
import { goToPayment, type PaymentStatus, type StartedPayment } from '../../services/paymentService'

const POLL_MS = 3000
const POLL_LIMIT = 10

/**
 * The state of one payment, as the server reports it. After returning from the
 * payment page (`returned`) it is asked a few more times while it is unsettled.
 */
export function usePayment(
  fetchStatus: (() => Promise<PaymentStatus>) | null,
  start: () => Promise<StartedPayment>,
  returned: boolean
) {
  const { t } = useLocale()
  const [status, setStatus] = useState<PaymentStatus | null>(null)
  const [loadError, setLoadError] = useState<'notFound' | 'failed' | null>(null)
  const [payError, setPayError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const [round, setRound] = useState(0)
  const fetcher = useRef(fetchStatus)
  const ready = fetchStatus !== null
  useEffect(() => {
    fetcher.current = fetchStatus
  })

  useEffect(() => {
    if (!ready) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let polls = 0
    const load = () => {
      fetcher
        .current!()
        .then((next) => {
          if (cancelled) return
          setStatus(next)
          setLoadError(null)
          if (returned && ['processing', 'open', 'action_required'].includes(next.state) && ++polls < POLL_LIMIT) timer = setTimeout(load, POLL_MS)
        })
        .catch((err: unknown) => {
          if (!cancelled) setLoadError(err instanceof ApiError && err.status === 404 ? 'notFound' : 'failed')
        })
    }
    load()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [ready, returned, round])

  const refresh = useCallback(() => {
    setLoadError(null)
    setRound((n) => n + 1)
  }, [])

  /** One attempt per click; the button stays busy while the browser leaves for the payment page. */
  const pay = async () => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setPayError(null)
    try {
      const started = await start()
      if (started.redirectUrl) {
        if (!goToPayment(started.redirectUrl)) throw new Error(t('payment.startFailed'))
        // Coming back with the browser's Back button restores this page: allow another click.
        window.addEventListener('pageshow', () => {
          inFlight.current = false
          setBusy(false)
        }, { once: true })
        return
      }
      refresh()
    } catch (err) {
      setPayError(err instanceof ApiError && err.code === 'PAYMENT_COUPON_UNAVAILABLE' ? t('payment.couponUnavailable') : errorMessage(err))
    }
    inFlight.current = false
    setBusy(false)
  }

  return { status, loadError, payError, busy, pay, refresh }
}

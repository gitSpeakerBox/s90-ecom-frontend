import { useEffect, useState } from 'react'
import { apiRequest } from '../../shared/api/client'
import { invalidateRewards } from './rewardsService'

/**
 * Online payment (Ziina's hosted page). The browser never sends an amount or a
 * currency and never decides that something is paid: it asks the server, which
 * reads the payment from the provider.
 */

export type PaymentState = 'none' | 'open' | 'action_required' | 'processing' | 'unconfirmed' | 'paid' | 'failed' | 'cancelled' | 'expired' | 'review' | 'closed'

/** The label of the pay button in a state. */
export const payLabelKey = (state: PaymentState | undefined): string =>
  state === 'none' ? 'payment.payNow' : state === 'open' || state === 'action_required' ? 'payment.continuePayment' : 'payment.tryAgain'

export interface PaymentStatus {
  orderNumber: string
  state: PaymentState
  canPay: boolean
  currency: string | null
  amount: number | null
}

export interface StartedPayment {
  state: PaymentState
  redirectUrl?: string
}

/* A guest's access token for the order just placed: kept for this browser tab only, never put in an address. */
const tokenKey = (orderNumber: string) => `s90_pay_${orderNumber.toUpperCase()}`

export function rememberOrderAccess(orderNumber: string, accessToken: string): void {
  try {
    sessionStorage.setItem(tokenKey(orderNumber), accessToken)
  } catch {
    // Storage blocked: a guest can then only pay from this page.
  }
}

function orderAccess(orderNumber: string): { accessToken?: string } {
  try {
    const accessToken = sessionStorage.getItem(tokenKey(orderNumber))
    return accessToken ? { accessToken } : {}
  } catch {
    return {}
  }
}

async function post<T>(path: string, body: object = {}, headers?: Record<string, string>): Promise<T> {
  // The server may wait for the payment provider.
  const res = await apiRequest<{ data: T }>(`/api/payments${path}`, { method: 'POST', body, headers, timeoutMs: 45_000 })
  return res.data
}

const order = (orderNumber: string) => `/orders/${encodeURIComponent(orderNumber)}`

export const startOrderPayment = (orderNumber: string) => post<StartedPayment>(`${order(orderNumber)}/pay`, orderAccess(orderNumber))
export const orderPaymentStatus = (orderNumber: string) => post<PaymentStatus>(`${order(orderNumber)}/status`, orderAccess(orderNumber)).finally(invalidateRewards)
/* Payment and recovery links: the token travels in a header, never in an API address. */
export const linkHeaders = (token: string): Record<string, string> => ({ 'X-Payment-Token': token })
export const startLinkPayment = (token: string) => post<StartedPayment>('/link/pay', {}, linkHeaders(token))
export const linkPaymentStatus = (token: string) => post<PaymentStatus>('/link/status', {}, linkHeaders(token)).finally(invalidateRewards)

/* The link's token is kept for this browser tab, so the return from the payment page needs none in its address. */
const LINK_KEY = 's90_pay_link'
export function rememberLinkToken(token: string): void {
  try {
    sessionStorage.setItem(LINK_KEY, token)
  } catch {
    // Storage blocked: the customer reopens the link after paying.
  }
}
export function rememberedLinkToken(): string {
  try {
    return sessionStorage.getItem(LINK_KEY) ?? ''
  } catch {
    return ''
  }
}

/**
 * Leaves for the provider's payment page. Only an https address of Ziina is
 * followed; false means the browser stays here and the caller says so.
 */
export function goToPayment(redirectUrl: string): boolean {
  let url: URL
  try {
    url = new URL(redirectUrl)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || !(url.hostname === 'ziina.com' || url.hostname.endsWith('.ziina.com'))) return false
  window.location.assign(url.href)
  return true
}

/** Whether online payment is offered; null while asking (and false when it cannot be asked). */
export function useOnlinePayment(): boolean | null {
  const [online, setOnline] = useState<boolean | null>(null)
  useEffect(() => {
    let cancelled = false
    // A dropped connection must not switch online payment off, so it is asked a few more times.
    apiRequest<{ data: { online: boolean } }>('/api/payments/config', { retries: 3 })
      .then((res) => !cancelled && setOnline(res.data.online === true))
      .catch(() => !cancelled && setOnline(false))
    return () => {
      cancelled = true
    }
  }, [])
  return online
}

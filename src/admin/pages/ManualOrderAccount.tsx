import { useEffect, useState } from 'react'
import { Check, CircleAlert, UserRound } from 'lucide-react'
import { accountCanBeLinked, findCustomerAccounts } from '../services/manualOrderService'
import type { CustomerAccount, OrderContact } from '../services/manualOrderService'

/** Pause after the last keystroke before the server is asked. */
const LOOKUP_DELAY_MS = 400

interface Props {
  contact: OrderContact
  /** The account the order is linked to, or null. */
  linked: CustomerAccount | null
  onLink: (account: CustomerAccount) => void
  onUnlink: () => void
}

/**
 * Whose account the order belongs to (Admin › Manual Order). An account with a
 * verified email gets the order by itself; any other account only when the
 * Admin links it here.
 */
export function ManualOrderAccount({ contact, linked, onLink, onUnlink }: Props) {
  const [answer, setAnswer] = useState<{ key: string; accounts: CustomerAccount[]; failed: boolean } | null>(null)
  const [retry, setRetry] = useState(0)
  const { email, phone } = contact
  const key = email || phone ? `${email}|${phone}|${retry}` : ''

  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      findCustomerAccounts({ email, phone }, controller.signal).then(
        (accounts) => {
          if (!controller.signal.aborted) setAnswer({ key, accounts, failed: false })
        },
        () => {
          if (!controller.signal.aborted) setAnswer({ key, accounts: [], failed: true })
        },
      )
    }, LOOKUP_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [key, email, phone])

  if (!key) return null
  const found = answer?.key === key ? answer : null

  return (
    <div className="adm-field adm-field--full adm-mo-account" aria-live="polite">
      <span className="adm-label">Customer account</span>
      {linked ? (
        <div className="adm-mo-account__row is-linked">
          <Check size={16} aria-hidden="true" />
          <span>
            Linked to <b dir="auto">{linked.name}</b>. The order will appear in this account’s My Orders.
          </span>
          <button type="button" className="adm-btn adm-btn--sm" onClick={onUnlink}>
            Remove link
          </button>
        </div>
      ) : !found ? (
        <span className="adm-hint">Checking for a registered account…</span>
      ) : found.failed ? (
        <div className="adm-mo-account__row">
          <CircleAlert size={16} aria-hidden="true" />
          <span>Could not check for a registered account.</span>
          <button type="button" className="adm-btn adm-btn--sm" onClick={() => setRetry((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : found.accounts.length === 0 ? (
        <span className="adm-hint">No registered account has this email or phone number. The order is saved without a customer account.</span>
      ) : (
        found.accounts.map((account) => {
          const automatic = account.emailVerified && account.email === email && !account.blocked
          const useEmail = account.email && account.email !== email
          return (
            <div key={account.id} className="adm-mo-account__row">
              <UserRound size={16} aria-hidden="true" />
              <span>
                <b dir="auto">{account.name}</b> {account.email ?? account.phone}
                <span className="adm-hint">
                  {account.blocked
                    ? 'This account is blocked, so an order cannot be linked to it.'
                    : automatic
                      ? 'Verified email: the order will appear in this account’s My Orders.'
                      : 'Not linked yet. Link it only if this is your customer’s account: its owner will see the order and the delivery address.'}
                </span>
              </span>
              {!account.blocked && !automatic && (useEmail || accountCanBeLinked(account, contact)) && (
                <button type="button" className="adm-btn adm-btn--sm adm-mo-account__link" onClick={() => onLink(account)}>
                  {useEmail ? 'Link and use account email' : 'Link to this account'}
                </button>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}
